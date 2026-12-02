import { AsyncLocalStorage } from "node:async_hooks"
import { getStore } from "@netlify/blobs"
import type { MiddlewareHandler } from "hono"
import { getCookie, setCookie } from "hono/cookie"
import { initialState, withState, type State } from "./state.ts"

type Photo = { bytes: Uint8Array; type: string }

/** Where each visitor's state and photo are kept, by session id. */
export interface SessionStore {
  getState(id: string): Promise<string | undefined>
  setState(id: string, json: string): Promise<void>
  getPhoto(id: string): Promise<Photo | undefined>
  setPhoto(id: string, photo: Photo): Promise<void>
  deletePhoto(id: string): Promise<void>
}

/** Keeps sessions in this process's memory, for local runs and tests. */
export function memoryStore(): SessionStore & { clear(): void } {
  const states = new Map<string, string>()
  const photos = new Map<string, Photo>()
  return {
    getState: async (id) => states.get(id),
    setState: async (id, json) => void states.set(id, json),
    getPhoto: async (id) => photos.get(id),
    setPhoto: async (id, photo) => void photos.set(id, photo),
    deletePhoto: async (id) => void photos.delete(id),
    clear: () => {
      states.clear()
      photos.clear()
    },
  }
}

/**
 * Keeps sessions in Netlify Blobs. Strong consistency, so the request after a save reads it
 * (the default, eventual, can serve the old value for up to a minute). The store is looked up on
 * each call rather than once: Netlify Server can restore the process from a snapshot, and the
 * Blobs context comes from the environment it runs in.
 */
export function blobStore(): SessionStore {
  const blobs = () => getStore({ name: "sessions", consistency: "strong" })
  return {
    getState: async (id) => (await blobs().get(`state/${id}`, { type: "text" })) ?? undefined,
    setState: async (id, json) => {
      await blobs().set(`state/${id}`, json)
    },
    getPhoto: async (id) => {
      const found = await blobs().getWithMetadata(`photo/${id}`, { type: "arrayBuffer" })
      if (!found || typeof found.metadata.type !== "string") return undefined
      return { bytes: new Uint8Array(found.data), type: found.metadata.type }
    },
    setPhoto: async (id, photo) => {
      await blobs().set(`photo/${id}`, photo.bytes.slice().buffer, { metadata: { type: photo.type } })
    },
    deletePhoto: (id) => blobs().delete(`photo/${id}`),
  }
}

let activeStore: SessionStore = memoryStore()

/** Sets where sessions are kept. The default is in memory. */
export function useSessionStore(next: SessionStore) {
  activeStore = next
}

/** Forgets every session, if they're kept in memory. Only the test server calls it. */
export function resetSessions() {
  if ("clear" in activeStore && typeof activeStore.clear === "function") activeStore.clear()
}

const serialize = (value: State) => JSON.stringify(value)

/** Fills in fields a saved state predates, and turns activity dates back into `Date`s. */
function parse(json: string): State {
  const saved = JSON.parse(json) as Partial<State>
  const fresh = initialState()
  return {
    ...fresh,
    ...saved,
    activity: saved.activity?.map(({ at, text }) => ({ at: new Date(at), text })) ?? fresh.activity,
  }
}

type Session = { id: string; store: SessionStore; state: State }

const sessions = new AsyncLocalStorage<Session>()

function current() {
  const found = sessions.getStore()
  if (!found) throw new Error("No session: this only works while handling a request")
  return found
}

const cookieName = "sid"
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * Gives each visitor their own copy of the demo account, keyed by a cookie. Loads it before the
 * request and saves it, if it changed, once the response has been sent. An SSE response is saved
 * when its stream ends, since its handler keeps changing state while it streams.
 */
export function session(): MiddlewareHandler {
  return async (c, next) => {
    let id = getCookie(c, cookieName)
    if (!id || !idPattern.test(id)) {
      id = crypto.randomUUID()
      setCookie(c, cookieName, id, {
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
        secure: new URL(c.req.url).protocol === "https:",
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    const saved = await activeStore.getState(id)
    const value: Session = { id, store: activeStore, state: saved ? parse(saved) : initialState() }
    // A new visitor's state is saved only once they change something.
    const before = saved ?? serialize(value.state)
    const save = async () => {
      const after = serialize(value.state)
      if (after !== before) await value.store.setState(value.id, after)
    }

    await sessions.run(value, () => withState(value.state, next))

    const body = c.res.body
    if (!body) return save()
    c.res = new Response(body.pipeThrough(new TransformStream({ flush: save })), c.res)
  }
}

/** Saves an uploaded photo and points `state.photo` at a new URL for it. */
export async function savePhoto(photo: Photo) {
  const { id, store, state } = current()
  await store.setPhoto(id, photo)
  state.photo = `/photo/${Date.now()}`
}

/** The uploaded photo, if `version` is the current one. */
export async function loadPhoto(version: string) {
  const { id, store, state } = current()
  return state.photo === `/photo/${version}` ? store.getPhoto(id) : undefined
}

export async function removePhoto() {
  const { id, store, state } = current()
  state.photo = null
  await store.deletePhoto(id)
}
