import { app } from "./app.ts"
import { blobStore, useSessionStore } from "./session.ts"

useSessionStore(blobStore())

/** Netlify Server calls the exported app's `fetch` for each request. */
export default app
