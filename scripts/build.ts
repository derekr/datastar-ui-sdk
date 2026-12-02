// Builds the site for Netlify: the static files for the CDN, and the app bundled for the Netlify
// Server entry (`netlify/server/index.mjs`). CSS modules are compiled here, since the server can't
// use the runtime loader (`src/css-modules/register.ts`).
import { cp, rm } from "node:fs/promises"
import { dirname, relative, resolve } from "node:path"
import { build } from "esbuild"
import { compileCssModule } from "../src/css-modules/compile.ts"

const registry = resolve("src/css-modules/registry.ts")

await rm("dist", { recursive: true, force: true })
await cp("public", "dist/static/public", { recursive: true })

await build({
  entryPoints: ["src/netlify.ts"],
  outfile: "dist/server/app.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  // Some dependencies are CommonJS and call `require`.
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  logLevel: "info",
  plugins: [
    {
      name: "css-modules",
      setup(plugin) {
        plugin.onLoad({ filter: /\.module\.css$/ }, (args) => ({
          contents: compileCssModule(args.path, relative(process.cwd(), args.path), registry),
          loader: "js",
          resolveDir: dirname(args.path),
        }))
      },
    },
  ],
})
