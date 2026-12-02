// The app as a Netlify Server: a long-running Node process that sleeps when idle. `npm run build`
// writes the bundle this re-exports (CSS modules need compiling, which Netlify's bundler can't do).
// Static files in the publish directory are served before the server.
export { default } from "../../dist/server/app.mjs"
