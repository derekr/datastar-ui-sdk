import { createHash } from "node:crypto"

const sheets = new Map<string, string>()

export function addStylesheet(id: string, css: string) {
  sheets.set(id, css)
}

export function stylesheet() {
  const css = [...sheets.values()].join("\n")
  const version = createHash("sha256").update(css).digest("hex").slice(0, 10)
  return { css, version }
}
