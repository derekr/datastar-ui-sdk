import { registerHooks } from "node:module"
import { fileURLToPath } from "node:url"
import { compileCssModule } from "./compile.ts"

const registry = new URL("./registry.ts", import.meta.url).href

registerHooks({
  load(url, context, nextLoad) {
    if (!url.split("?")[0]!.endsWith(".module.css")) return nextLoad(url, context)
    return { format: "module", source: compileCssModule(fileURLToPath(url), url, registry), shortCircuit: true }
  },
})
