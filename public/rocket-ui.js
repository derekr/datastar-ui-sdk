// A Rocket adapter for ui-sdk primitives. The server renders every part, with the attributes
// ui-sdk core computes for it (see src/ui/ssr.ts); the Rocket element only attaches behavior.
// Parts are marked with data-ui-part="<slot>" and their props with data-ui-<prop>. Parts added
// later, by a server patch or by client-only code like the toast list, bind when they appear.
import { rocket } from "/public/vendor/datastar-rocket.js"
import {
  applyAttrs,
  attrs,
  bind,
  conditional,
  connect,
  present,
  releaseAttrs,
  renderVersion,
  schemaOf,
  subscribe,
} from "/public/vendor/ui-sdk-core.js"

const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const codecs = { string: "string", number: "number", boolean: "bool" }
let channels = 0

function parse(kind, value) {
  if (value === null) return undefined
  if (kind === "boolean") return value !== "false"
  if (kind === "number") return Number(value)
  return value
}

// Callback and action options (onValueChange, onAction…) become cancelable DOM events on the
// host, like ui-sdk's own web components: `valuechange` with { value, reason, event, source }
// in its detail. An action's listener can pass a promise to `detail.waitUntil()`, and the part
// stays pending until it settles; with Datastar, `evt.detail.waitUntil(@post('/…'))`.
function dispatch(target, type, detail, cancel) {
  const waiting = []
  const event = new CustomEvent(type, {
    detail: { ...detail, waitUntil: (promise) => waiting.push(promise) },
    cancelable: typeof cancel === "function",
    bubbles: false,
  })
  if (!target.dispatchEvent(event)) cancel?.()
  if (waiting.length) return Promise.all(waiting).then((values) => values.at(-1))
}

const eventName = (key) => (key.startsWith("on") ? key.slice(2) : key).toLowerCase()

function withEvents(host, options) {
  return new Proxy(options, {
    get(target, key) {
      if (key in target || typeof key !== "string" || !/^on[A-Z]/.test(key)) return target[key]
      return (value, details) => {
        const { cancel, canceled, ...rest } = details ?? {}
        return dispatch(host, eventName(key), { ...rest, value }, cancel)
      }
    },
  })
}

/**
 * @param {string} tag
 * @param {Function} primitive A ui-sdk core primitive, like `tabs` or `dialog`.
 * @param {object} [config]
 * @param {string[]} [config.mirror] State keys copied into Rocket-local `$$` signals.
 * @param {string} [config.hostSlot] The slot the host element fills, when it isn't `root`.
 * @param {(host: HTMLElement) => object} [config.values] Options an attribute can't hold.
 * @param {(el: HTMLElement, slot: string, instance: object) => object} [config.partProps] Part props an
 *   attribute can't hold, like a time input segment's data, read from the instance.
 * @param {(context: object) => void} [config.extend] Component-specific wiring, run after binding.
 */
export function rocketPrimitive(tag, primitive, config = {}) {
  const { mirror = [], hostSlot = "root", values, extend, partProps: extraProps } = config
  const schema = schemaOf(primitive)
  const optionKinds = Object.entries(schema.options).filter(([, kind]) => kind in codecs)

  rocket(tag, {
    mode: "light",
    renderOnPropChange: false,
    props: (registry) =>
      Object.fromEntries(optionKinds.map(([name, kind]) => [name, registry[codecs[kind]]])),

    setup({ host, $$, cleanup, defineHostProp }) {
      // Only options written on the host reach the primitive, so its own defaults apply.
      // "false" is false, so Datastar can switch a controlled option with data-attr.
      const options = () => {
        const read = { id: host.id || undefined }
        for (const [name, kind] of optionKinds) {
          read[name] = parse(kind, host.getAttribute(kebab(name)))
        }
        return withEvents(host, { ...read, ...values?.(host) })
      }
      const instance = primitive(options())
      const channel = `rocket:${++channels}`
      const parts = new Map()
      host.setAttribute("data-ui-host", "")

      const slotOf = (el) => (el === host ? hostSlot : el.dataset.uiPart)
      // Another host can also be its own root part, like an avatar inside the tabs; it isn't ours.
      const owns = (el) =>
        el === host ||
        (el.dataset?.uiPart && !el.hasAttribute("data-ui-host") && el.parentElement?.closest("[data-ui-host]") === host)

      // A prop with `from` inherits from the part around it, like a toast's title from its toast.
      let keys = 0
      const partProps = (el, slot) => {
        const props = {}
        if (el.hasAttribute("data-ui-id")) props.id = el.getAttribute("data-ui-id")
        // ui-sdk caches part records by slot and id, so positional parts without an id prop, like
        // pagination links (page) or OTP slots (index), would all share the last one's props. Other
        // parts that need their own record, like color swatches, get an id from config.partProps.
        // Not every slot: some, like tabs, use the id for the element's own id.
        const specs = Object.values(schema.slots[slot] ?? {})
        const kindOf = (spec) => (typeof spec === "string" ? spec : spec.kind)
        const positional = ["index", "page"].some((name) => name in (schema.slots[slot] ?? {}))
        if (props.id === undefined && positional && !specs.some((spec) => ["id", "key"].includes(kindOf(spec)))) {
          props.id = `${channel}:${slot}:${++keys}`
        }
        if (el.hasAttribute("data-ui-value")) props.value = el.getAttribute("data-ui-value")
        for (const [name, spec] of Object.entries(schema.slots[slot] ?? {})) {
          const kind = typeof spec === "string" ? spec : spec.kind
          // An action prop, like a close part's `action`, is written as a bare data-ui-action
          // attribute; it fires an `action` (or `select`) event on the part's element.
          if (kind === "action") {
            if (el.hasAttribute(`data-ui-${kebab(name)}`)) {
              props[name] = (event, details) => dispatch(el, eventName(name), { ...details, event })
            }
            continue
          }
          let value = parse(kind, el.getAttribute(`data-ui-${kebab(name)}`))
          if (value === undefined && typeof spec === "object" && spec.from) {
            const [fromSlot, fromProp = name] = spec.from.split(".")
            const outer = el.parentElement?.closest(`[data-ui-part="${fromSlot}"]`)
            const owner = outer && parts.get(outer)
            value = owner?.props[fromProp] ?? (outer && parse(kind, outer.getAttribute(`data-ui-${kebab(fromProp)}`)))
          }
          if (value !== undefined) props[name] = value
        }
        return { ...props, ...extraProps?.(el, slot, instance) }
      }

      const sync = (part) => {
        const record = instance.part(part.slot, part.props)
        part.disconnect ??= connect(record, part.el)
        part.version = renderVersion(instance)
        part.shown = present(record)
        const next = attrs(record)
        if (part.shown) {
          if (next.hidden === undefined && (conditional(record) || "hidden" in next)) {
            part.el.removeAttribute("hidden")
          }
          applyAttrs(part.el, next, channel)
          part.unbind ??= bind(record, part.el)
        } else {
          applyAttrs(part.el, next, channel)
          part.unbind?.()
          part.unbind = undefined
          part.el.setAttribute("hidden", "")
        }
      }

      const watch = (part) => {
        const record = instance.part(part.slot, part.props)
        part.unwatch = subscribe(record, (liveOnly) => {
          if (present(record) !== part.shown) return sync(part)
          if (liveOnly) return
          if (renderVersion(instance) !== part.version) sync(part)
        })
        // Binding a later part can change state before this part was watching, like an avatar's
        // image that is already loaded. Catch up on anything missed since this part synced.
        if (present(record) !== part.shown || renderVersion(instance) !== part.version) sync(part)
      }

      const add = (elements) => {
        const added = []
        for (const el of elements) {
          const slot = slotOf(el)
          if (parts.has(el) || !(slot in schema.slots)) continue
          const part = { el, slot, props: partProps(el, slot) }
          parts.set(el, part)
          added.push(part)
        }
        for (const part of added) sync(part)
        for (const part of added) watch(part)
      }

      const remove = (part) => {
        parts.delete(part.el)
        part.unwatch?.()
        part.unbind?.()
        releaseAttrs(part.el, channel, [])
        part.disconnect?.()
      }

      const scan = (root) => {
        const found = root.matches?.("[data-ui-part]") ? [root] : []
        found.push(...(root.querySelectorAll?.("[data-ui-part]") ?? []))
        return found.filter(owns)
      }

      const initial = scan(host)
      if (!initial.some((el) => el.dataset.uiPart === hostSlot)) initial.unshift(host)
      add(initial)

      const children = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.removedNodes) {
            if (node.nodeType !== 1) continue
            for (const part of [...parts.values()]) {
              if (part.el !== host && !host.contains(part.el)) remove(part)
            }
          }
          for (const node of record.addedNodes) {
            if (node.nodeType === 1) add(scan(node))
          }
        }
      })
      children.observe(host, { childList: true, subtree: true })

      const optionAttributes = optionKinds.map(([name]) => kebab(name))
      const options$ = new MutationObserver(() => instance.setOptions(options()))
      if (optionAttributes.length) {
        options$.observe(host, { attributes: true, attributeFilter: optionAttributes })
      }

      // Mirror chosen state into Rocket-local signals, so server markup inside the host can
      // read it, like data-text="$$checked ? 'On' : 'Off'".
      const copy = () => {
        const state = instance.get()
        for (const key of mirror) $$[key] = state[key]
      }
      if (mirror.length) {
        copy()
        cleanup(instance.subscribe(copy))
      }

      defineHostProp("api", { get: () => instance.api })
      extend?.({ host, instance, cleanup })

      cleanup(() => {
        children.disconnect()
        options$.disconnect()
        for (const part of [...parts.values()]) remove(part)
        instance.destroy()
      })
    },
  })
}
