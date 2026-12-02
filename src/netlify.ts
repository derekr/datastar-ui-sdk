import { app } from "./app.ts"
import { useClientIp } from "./limits.ts"
import { blobStore, useSessionStore } from "./session.ts"

useSessionStore(blobStore())

// Netlify's edge sets this header (clients can't), and the runtime also passes it as `context.ip`.
useClientIp((c) => c.req.header("x-nf-client-connection-ip") ?? (c.env as { ip?: string } | undefined)?.ip)

/** Netlify Server calls the exported app's `fetch` for each request. */
export default app
