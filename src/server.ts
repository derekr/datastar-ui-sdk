import { serve } from "@hono/node-server"
import { getConnInfo } from "@hono/node-server/conninfo"
import { serveStatic } from "@hono/node-server/serve-static"
import { app } from "./app.ts"
import { useClientIp } from "./limits.ts"

useClientIp((c) => getConnInfo(c).remote.address)

// On Netlify the CDN serves these (see netlify.toml).
app.use("/public/*", serveStatic({ root: "./" }))

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`http://localhost:${info.port}`)
})
