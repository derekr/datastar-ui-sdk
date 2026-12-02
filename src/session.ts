import { AsyncLocalStorage } from "node:async_hooks"
import { getStore } from "@netlify/blobs"
import type { Context, MiddlewareHandler } from "hono"
import { getCookie, setCookie } from "hono/cookie"
import { stateMaxBytes } from "./limits.ts"
import { initialState, withState, type State } from "./state.ts"

type Photo = { bytes: Uint8Array; type: string }

/** Where each visitor's state and photo are kept, by session id. */
export interface SessionStore {
  getState(id: string): Promise<string | undefined>
  setState(id: string, json: string): Promise<void>
  getPhoto(id: string): Promise<Photo | undefined>
  setPhoto(id: string, photo: Photo): Promise<void>
  deletePhoto(id: string): Promise<void>
  /** Deletes sessions whose state last changed more than `maxAgeMs` ago, and their photos. */
  sweep(maxAgeMs: number): Promise<{ deleted: number }>
}

/** Keeps sessions in this process's memory, for local runs and tests. */
export function memoryStore(): SessionStore & { clear(): void } {
  const states = new Map<string, { json: string; updatedAt: number }>()
  const photos = new Map<string, Photo>()
  return {
    getState: async (id) => states.get(id)?.json,
    setState: async (id, json) => void states.set(id, { json, updatedAt: Date.now() }),
    getPhoto: async (id) => photos.get(id),
    setPhoto: async (id, photo) => void photos.set(id, photo),
    deletePhoto: async (id) => void photos.delete(id),
    sweep: async (maxAgeMs) => {
      let deleted = 0
      for (const [id, { updatedAt }] of states) {
        if (Date.now() - updatedAt < maxAgeMs) continue
        states.delete(id)
        photos.delete(id)
        deleted++
      }
      return { deleted }
    },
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
      await blobs().set(`state/${id}`, json, { metadata: { updatedAt: Date.now() } })
    },
    getPhoto: async (id) => {
      const found = await blobs().getWithMetadata(`photo/${id}`, { type: "arrayBuffer" })
      if (!found || typeof found.metadata.type !== "string") return undefined
      return { bytes: new Uint8Array(found.data), type: found.metadata.type }
    },
    setPhoto: async (id, photo) => {
      await blobs().set(`photo/${id}`, photo.bytes.slice().buffer, {
        metadata: { type: photo.type, updatedAt: Date.now() },
      })
    },
    deletePhoto: (id) => blobs().delete(`photo/${id}`),
    sweep: async (maxAgeMs) => {
      const store = blobs()
      const stale = (metadata: Record<string, unknown> | undefined, age: number) =>
        typeof metadata?.updatedAt !== "number" || Date.now() - metadata.updatedAt >= age
      let deleted = 0
      const live = new Set<string>()
      for await (const page of store.list({ prefix: "state/", paginate: true })) {
        for (const { key } of page.blobs) {
          const id = key.slice("state/".length)
          if (!stale((await store.getMetadata(key))?.metadata, maxAgeMs)) {
            live.add(id)
            continue
          }
          await store.delete(key)
          await store.delete(`photo/${id}`)
          deleted++
        }
      }
      // A photo whose session was never saved. Give it a day, in case its save is in flight.
      for await (const page of store.list({ prefix: "photo/", paginate: true })) {
        for (const { key } of page.blobs) {
          if (live.has(key.slice("photo/".length))) continue
          if (stale((await store.getMetadata(key))?.metadata, 24 * 60 * 60 * 1000)) await store.delete(key)
        }
      }
      return { deleted }
    },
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

/** Sweeps the active store. Only the test server calls it; Netlify runs a scheduled function. */
export function sweepSessions(maxAgeMs: number) {
  return activeStore.sweep(maxAgeMs)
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

/** The request's session id, if it sent a well-formed one. */
export function sessionId(c: Context) {
  const id = getCookie(c, cookieName)
  return id && idPattern.test(id) ? id : undefined
}

const writeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"])

/**
 * Gives each visitor their own copy of the demo account, keyed by a cookie. Loads it before the
 * request and saves it, if it changed, once the response has been sent. An SSE response is saved
 * when its stream ends, since its handler keeps changing state while it streams.
 *
 * A request without a session reads nothing from the store. If it would write, `admitNewSession`
 * decides whether a new session may be created; a response from it is sent instead.
 */
export function session({
  admitNewSession,
}: {
  admitNewSession: (c: Context) => Response | Promise<Response> | undefined
}): MiddlewareHandler {
  return async (c, next) => {
    let id = sessionId(c)
    const saved = id ? await activeStore.getState(id) : undefined
    if (saved === undefined && writeMethods.has(c.req.method)) {
      const refused = admitNewSession(c)
      if (refused) return refused
    }
    if (!id) {
      id = crypto.randomUUID()
      setCookie(c, cookieName, id, {
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
        secure: new URL(c.req.url).protocol === "https:",
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    const value: Session = { id, store: activeStore, state: saved ? parse(saved) : initialState() }
    // A new visitor's state is saved only once they change something.
    const before = saved ?? serialize(value.state)
    const save = async () => {
      const after = serialize(value.state)
      if (after === before) return
      if (after.length > stateMaxBytes) {
        console.error(`Session ${value.id}: not saving ${after.length} bytes of state (over ${stateMaxBytes})`)
        return
      }
      await value.store.setState(value.id, after)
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
