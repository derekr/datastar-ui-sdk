// Server rendering for ui-sdk primitives: the server owns the markup, and ui-sdk core computes
// each part's attributes (role, ids, aria-*, data-slot, state), so the first paint is correct
// and web.css styles it before any script runs. public/rocket-ui.js binds behavior to it.
// `attrs` comes from ui-sdk's internal renderer entry, which can change in any release.
import { attrs, schemaOf } from "@ui-sdk/core/renderer"
import { raw } from "hono/html"

type Instance = { part: (slot: any, props?: any) => object }
type Attrs = Record<string, string | undefined>

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

function serialize(record: Attrs) {
  return Object.entries(record)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([name, value]) => (value === "" ? name : `${name}="${escape(value)}"`))
    .join(" ")
}

/** The attributes for a part's element: ui-sdk's, the slot marker, and its props as data-ui-*. */
export function part<I extends Instance>(
  instance: I,
  slot: Parameters<I["part"]>[0] & string,
  props: Record<string, unknown> = {},
  overrides: Attrs = {},
) {
  const markers: Attrs = { "data-ui-part": slot }
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined && value !== false) markers[`data-ui-${kebab(name)}`] = value === true ? "" : String(value)
  }
  return raw(serialize({ ...markers, ...(attrs(instance.part(slot, props) as never) as Attrs), ...overrides }))
}

/** The Rocket host's attributes: a host marker, and the primitive's options, written the way the element reads them. */
export function hostOptions(primitive: Parameters<typeof schemaOf>[0], options: Record<string, unknown>) {
  const kinds = schemaOf(primitive).options as Record<string, unknown>
  // Marks the host, so each part binds to the nearest one above it, whatever order they define in.
  const record: Attrs = { "data-ui-host": "" }
  for (const [name, value] of Object.entries(options)) {
    if ((name !== "id" && !(name in kinds)) || value === undefined || value === false) continue
    record[kebab(name)] = value === true ? "" : String(value)
  }
  return raw(serialize(record))
}
