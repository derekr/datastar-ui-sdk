import { rocketPrimitive } from "/public/rocket-ui.js"
import {
  accordion,
  alertDialog,
  avatar,
  checkbox,
  collapsible,
  combobox,
  command,
  datePicker,
  dialog,
  drawer,
  menu,
  meter,
  monthGrid,
  numberInput,
  otpInput,
  pagination,
  passwordInput,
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
rocketPrimitive("r-avatar", avatar)
rocketPrimitive("r-password-input", passwordInput)
// Slots show the code's characters; ui-sdk's renderers write that text, and attributes can't.
rocketPrimitive("r-otp-input", otpInput, {
  extend({ host, instance, cleanup }) {
    const slots = [...host.querySelectorAll('[data-ui-part="slot"]')]
    const render = () => {
      const value = instance.get().value ?? ""
      for (const slot of slots) slot.textContent = value[Number(slot.dataset.uiIndex)] ?? ""
    }
    render()
    cleanup(instance.subscribe(render))
  },
})
// The value label is a function, which an attribute can't hold.
rocketPrimitive("r-meter", meter, {
  values: (host) => ({ getValueLabel: (value) => `${value} KB of ${host.getAttribute("max")} KB` }),
})

// Page links are server links; keep Previous and Next pointing at the pages around the current one.
rocketPrimitive("r-pagination", pagination, {
  extend({ host, instance, cleanup }) {
    const href = (page) => `?tab=activity&page=${page}`
    const update = () => {
      const { page, pageCount } = instance.get()
      for (const [slot, target] of [["previous", page - 1], ["next", page + 1]]) {
        const el = host.querySelector(`[data-ui-part="${slot}"]`)
        if (target >= 1 && target <= pageCount) el?.setAttribute("href", href(target))
        else el?.removeAttribute("href")
      }
    }
    update()
    cleanup(instance.subscribe(update))
  },
})

// The server renders the first month's weeks. When the month changes, its weeks are rendered again
// from the server's day <template>, and the adapter binds the new days.
// A single date is a string, though the schema calls the value a list.
rocketPrimitive("r-date-picker", datePicker, {
  values: (host) => ({ defaultValue: host.getAttribute("default-value") || null }),
  extend({ host, instance, cleanup }) {
    const weeks = host.querySelector("[data-weeks]")
    const heading = host.querySelector('[data-ui-part="heading"]')
    const day = host.querySelector("template[data-day]")
    const weekStartsOn = Number(host.getAttribute("week-starts-on") ?? 0)
    const monthName = new Intl.DateTimeFormat(document.documentElement.lang || undefined, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    let shown = instance.get().month
    const render = () => {
      const { month } = instance.get()
      if (month === shown) return
      shown = month
      heading.textContent = monthName.format(new Date(`${month}-01T00:00:00Z`))
      weeks.replaceChildren(
        ...monthGrid(`${month}-01`, { weekStartsOn, fixedWeeks: false }).map((dates) => {
          const week = document.createElement("calendar-week")
          week.dataset.uiPart = "week"
          week.append(
            ...dates.map((date) => {
              const el = day.content.firstElementChild.cloneNode(true)
              el.dataset.uiValue = date
              el.textContent = String(Number(date.slice(8)))
              return el
            }),
          )
          return week
        }),
      )
    }
    cleanup(instance.subscribe(render))
  },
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
