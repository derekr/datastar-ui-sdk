import { readFileSync } from "node:fs"
import { relative } from "node:path"
import { transform } from "lightningcss"

/**
 * Compiles a CSS module to a JS module: it adds the scoped CSS to the registry (imported from
 * `registry`) and exports the class names. Used at runtime by `register.ts`, and by the Netlify
 * build (`scripts/build.ts`).
 */
export function compileCssModule(filename: string, id: string, registry: string) {
  // lightningcss types `exports` as `void | CSSModuleExports`; it is undefined without `cssModules`.
  // oxlint-disable-next-line typescript/no-useless-default-assignment
  const { code, exports = {} } = transform({
    filename: relative(process.cwd(), filename),
    code: readFileSync(filename),
    cssModules: { pattern: "[local]_[hash]" },
  })
  const classes: Record<string, string> = {}
  for (const [name, entry] of Object.entries(exports)) {
    const composed = entry.composes.flatMap((c) => (c.type === "dependency" ? [] : [c.name]))
    classes[name] = [entry.name, ...composed].join(" ")
  }
  const named = Object.entries(classes)
    .filter(([name]) => /^[A-Za-z_$][\w$]*$/.test(name) && name !== "default")
    .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
  return [
    `import { addStylesheet } from ${JSON.stringify(registry)};`,
    `addStylesheet(${JSON.stringify(id)}, ${JSON.stringify(code.toString())});`,
    `export default Object.freeze(${JSON.stringify(classes)});`,
    ...named,
  ].join("\n")
}
