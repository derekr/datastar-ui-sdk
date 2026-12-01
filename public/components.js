import { rocketPrimitive } from "/public/rocket-ui.js"
import {
  accordion,
  alertDialog,
  checkbox,
  collapsible,
  combobox,
  command,
  dialog,
  drawer,
  menu,
  numberInput,
  popover,
  progress,
  radioGroup,
  segmentedControl,
  select,
  slider,
  switchPrimitive,
  tabs,
  toast,
  toastRegion,
  tooltip,
} from "/public/vendor/ui-sdk-core.js"

rocketPrimitive("r-switch", switchPrimitive, { mirror: ["checked"] })
rocketPrimitive("r-tabs", tabs)
rocketPrimitive("r-dialog", dialog)
rocketPrimitive("r-select", select)
rocketPrimitive("r-alert-dialog", alertDialog)
rocketPrimitive("r-menu", menu)
// Server results arrive already filtered and ordered, so the command keeps them as they are.
rocketPrimitive("r-command", command, {
  values: (host) => (host.getAttribute("filter") === "false" ? { filter: false } : {}),
})
// The value isn't in the slider's option schema; read it from default-value.
rocketPrimitive("r-slider", slider, {
  values: (host) => ({ defaultValue: Number(host.getAttribute("default-value")) }),
})
rocketPrimitive("r-progress", progress)
rocketPrimitive("r-radio-group", radioGroup, { hostSlot: "group" })
rocketPrimitive("r-segmented-control", segmentedControl)
rocketPrimitive("r-popover", popover)
rocketPrimitive("r-drawer", drawer)
rocketPrimitive("r-collapsible", collapsible)
// The open items are a list option, which the attribute codecs don't cover.
rocketPrimitive("r-accordion", accordion, {
  values: (host) => ({ defaultValue: (host.getAttribute("default-value") ?? "").split(",").filter(Boolean) }),
})
// Neither defaultChecked nor defaultValue is in these primitives' option schemas.
rocketPrimitive("r-checkbox", checkbox, {
  values: (host) => ({ defaultChecked: host.hasAttribute("default-checked") }),
})
rocketPrimitive("r-number-input", numberInput, {
  values: (host) => (host.hasAttribute("default-value") ? { defaultValue: Number(host.getAttribute("default-value")) } : {}),
})

// The server writes a title for browsers without JS; once bound, the tooltip replaces it.
rocketPrimitive("r-tooltip", tooltip, {
  extend({ host }) {
    host.querySelector('[data-ui-part="trigger"]')?.removeAttribute("title")
  },
})

// Interests: chips and one hidden value input per chosen value, both copied from server markup
// (a <template> and the first value input) whenever the selection changes.
rocketPrimitive("r-combobox", combobox, {
  values: (host) => ({
    defaultValue: (host.getAttribute("default-value") ?? "").split(",").filter(Boolean),
  }),
  extend({ host, instance, cleanup }) {
    const chips = host.querySelector("[data-chips]")
    const inputs = host.querySelector("[data-value-inputs]")
    const chip = host.querySelector("template[data-chip]")
    const labels = new Map(
      [...host.querySelectorAll('[data-ui-part="item"]')].map((el) => [el.dataset.uiValue, el.dataset.uiLabel]),
    )

    const render = () => {
      const chosen = [instance.get().value ?? []].flat()
      chips.replaceChildren(
        ...chosen.map((value) => {
          const el = chip.content.firstElementChild.cloneNode(true)
          el.querySelector("[data-chip-label]").textContent = labels.get(value) ?? value
          const remove = el.querySelector("[data-chip-remove]")
          remove.setAttribute("aria-label", `Remove ${labels.get(value) ?? value}`)
          remove.addEventListener("click", () =>
            instance.api.setValue(chosen.filter((other) => other !== value)),
          )
          return el
        }),
      )
      const current = [...inputs.children].map((el) => el.dataset.uiValue)
      if (current.join() === chosen.join()) return
      inputs.replaceChildren(
        ...chosen.map((value) => {
          const el = document.createElement("input")
          el.dataset.uiPart = "value-input"
          el.dataset.uiValue = value
          return el
        }),
      )
    }

    render()
    cleanup(instance.subscribe(render))
  },
})

// Toasts are the one client-only piece: nothing exists until one is queued. The server still
// writes the markup, as a <template>; each queued toast is a copy, bound like any other part.
rocketPrimitive("r-toasts", toastRegion, {
  hostSlot: "region",
  values: () => ({ toaster: toast, placed: true }),
  extend({ host, instance, cleanup }) {
    const template = host.querySelector(":scope > template")
    const list = host.querySelector(':scope > [data-slot="toast-list"]')
    const shown = new Map()

    const render = () => {
      const items = instance.get().items
      const ids = new Set(items.map((item) => item.toast.id))
      for (const [id, el] of shown) {
        if (!ids.has(id)) {
          shown.delete(id)
          el.remove()
        }
      }
      let previous = null
      for (const { toast: item } of items) {
        let el = shown.get(item.id)
        if (!el) {
          el = template.content.firstElementChild.cloneNode(true)
          el.dataset.uiId = item.id
          el.querySelector('[data-ui-part="title"]').textContent = item.title ?? ""
          const description = el.querySelector('[data-ui-part="description"]')
          description.textContent = item.description ?? ""
          description.hidden = !item.description
          shown.set(item.id, el)
        }
        const next = previous ? previous.nextElementSibling : list.firstElementChild
        if (next !== el) list.insertBefore(el, next)
        previous = el
      }
    }

    render()
    cleanup(instance.subscribe(render))
  },
})
