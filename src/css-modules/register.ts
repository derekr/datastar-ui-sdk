import { readFileSync } from "node:fs"
import { registerHooks } from "node:module"
import { relative } from "node:path"
import { fileURLToPath } from "node:url"
import { transform } from "lightningcss"

const registry = new URL("./registry.ts", import.meta.url).href

function compile(url: string) {
  const filename = fileURLToPath(url)
  // lightningcss types `exports` as `void | CSSModuleExports`; it is undefined without `cssModules`.
  // oxlint-disable-next-line typescript/no-useless-default-assignment
  const { code, exports = {} } = transform({
    filename: relative(process.cwd(), filename),
    code: readFileSync(filename),
    cssModules: { pattern: "[local]_[hash]" },
  })
  const classes: Record<string, string> = {}
  for (const [name, entry] of Object.entries(exports)) {
    const composed = entry.composes.flatMap((c) =>
      c.type === "dependency" ? [] : [c.name],
    )
    classes[name] = [entry.name, ...composed].join(" ")
  }
  const named = Object.entries(classes)
    .filter(([name]) => /^[A-Za-z_$][\w$]*$/.test(name) && name !== "default")
    .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
  return [
    `import { addStylesheet } from ${JSON.stringify(registry)};`,
    `addStylesheet(${JSON.stringify(url)}, ${JSON.stringify(code.toString())});`,
    `export default Object.freeze(${JSON.stringify(classes)});`,
    ...named,
  ].join("\n")
}

registerHooks({
  load(url, context, nextLoad) {
    if (!url.split("?")[0]!.endsWith(".module.css")) return nextLoad(url, context)
    return { format: "module", source: compile(url), shortCircuit: true }
  },
})
