import type { Context } from "hono"

// Every limit that keeps one visitor (or one script) from running up storage or load, in one place.

const kb = 1024

/** The largest photo the server stores. With JS the browser uploads a 256 px crop, far smaller. */
export const photoMaxBytes = 512 * kb
/** The largest photo the cropper opens. It never leaves the browser; only the crop is uploaded. */
export const photoPickMaxBytes = 10 * kb * kb
/** Request bodies, checked before they're read. The photo form gets room for the photo. */
export const bodyMaxBytes = 32 * kb
export const photoBodyMaxBytes = photoMaxBytes + 16 * kb
/**
 * An oversized photo upload is read and thrown away up to this much, so the browser, still sending
 * it, gets the "too big" page instead of a reset connection. Past it, the request is just refused.
 */
export const photoDrainMaxBytes = 16 * kb * kb
/** A saved state over this isn't saved. Validation keeps real ones near 5 KB; this is a backstop. */
export const stateMaxBytes = 32 * kb
/** Sessions are deleted this long after their last change (`netlify/functions/sweep-sessions.mts`). */
export const sessionMaxAgeMs = 30 * 24 * 60 * 60 * 1000

export const emailMaxLength = 254
export const passwordMaxLength = 128
export const searchMaxLength = 100

/**
 * A token bucket per key: `capacity` requests at once, refilled at `perSecond`. Kept in memory,
 * so each Netlify Server instance counts on its own. Holds at most `maxKeys` keys, dropping the
 * least recently used.
 */
export class RateLimiter {
  readonly #buckets = new Map<string, { tokens: number; at: number }>()

  constructor(
    readonly capacity: number,
    readonly perSecond: number,
    readonly maxKeys = 10_000,
  ) {}

  /** Takes a token for `key`. Returns 0 if allowed, or the seconds to wait for the next token. */
  take(key: string, now = Date.now()) {
    const bucket = this.#buckets.get(key)
    let tokens = this.capacity
    if (bucket) {
      tokens = Math.min(this.capacity, bucket.tokens + ((now - bucket.at) / 1000) * this.perSecond)
      // Re-inserting keeps the map in least-recently-used order.
      this.#buckets.delete(key)
    }
    const allowed = tokens >= 1
    this.#buckets.set(key, { tokens: allowed ? tokens - 1 : tokens, at: now })
    if (this.#buckets.size > this.maxKeys) this.#buckets.delete(this.#buckets.keys().next().value!)
    return allowed ? 0 : Math.ceil((1 - tokens) / this.perSecond)
  }

  clear() {
    this.#buckets.clear()
  }
}

export const rateLimits = {
  /** Every request from an IP, except static files: 120 a minute. */
  requestsPerIp: new RateLimiter(120, 2),
  /** Saves from one session: 30 a minute. A person changing settings by hand stays well under. */
  writesPerSession: new RateLimiter(30, 0.5),
  /** New sessions an IP can save: 10 an hour. Each is a blob, so this bounds storage growth. */
  newSessionsPerIp: new RateLimiter(10, 10 / 3600),
}

export function resetRateLimits() {
  for (const limiter of Object.values(rateLimits)) limiter.clear()
}

let resolveClientIp: (c: Context) => string | undefined = () => undefined

/** Sets how to find a request's client IP; each entry point knows where it runs. */
export function useClientIp(resolve: (c: Context) => string | undefined) {
  resolveClientIp = resolve
}

/** The client's IP, or "unknown", which then shares one bucket. */
export function clientIp(c: Context) {
  return resolveClientIp(c) ?? "unknown"
}
