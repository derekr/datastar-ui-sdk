import { rocketPrimitive } from "/public/rocket-ui.js"
import { accordion } from "@ui-sdk/core/accordion"
import { alertDialog } from "@ui-sdk/core/alert-dialog"
import { avatar } from "@ui-sdk/core/avatar"
import { checkbox } from "@ui-sdk/core/checkbox"
import { collapsible } from "@ui-sdk/core/collapsible"
import { colorPicker } from "@ui-sdk/core/color-picker"
import { combobox } from "@ui-sdk/core/combobox"
import { command } from "@ui-sdk/core/command"
import { monthGrid } from "@ui-sdk/core/date"
import { datePicker } from "@ui-sdk/core/date-picker"
import { dialog } from "@ui-sdk/core/dialog"
import { drawer } from "@ui-sdk/core/drawer"
import { fileInput } from "@ui-sdk/core/file-input"
import { hoverCard } from "@ui-sdk/core/hover-card"
import { cropImage } from "@ui-sdk/core/image"
import { imageCropper } from "@ui-sdk/core/image-cropper"
import { menu } from "@ui-sdk/core/menu"
import { meter } from "@ui-sdk/core/meter"
import { numberInput } from "@ui-sdk/core/number-input"
import { otpInput } from "@ui-sdk/core/otp-input"
import { pagination } from "@ui-sdk/core/pagination"
import { passwordInput } from "@ui-sdk/core/password-input"
import { popover } from "@ui-sdk/core/popover"
import { progress } from "@ui-sdk/core/progress"
import { radioGroup } from "@ui-sdk/core/radio"
import { partState } from "@ui-sdk/core/renderer"
import { segmentedControl } from "@ui-sdk/core/segmented-control"
import { select } from "@ui-sdk/core/select"
import { slider } from "@ui-sdk/core/slider"
import { switchPrimitive } from "@ui-sdk/core/switch"
import { tabs } from "@ui-sdk/core/tabs"
import { timeInput } from "@ui-sdk/core/time-input"
import { toast, toastRegion } from "@ui-sdk/core/toast"
import { toggle, toggleGroup } from "@ui-sdk/core/toggle"
import { toolbar } from "@ui-sdk/core/toolbar"
import { tooltip } from "@ui-sdk/core/tooltip"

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
// Presets share a slot, so each needs its own id to get its own record.
rocketPrimitive("r-color-picker", colorPicker, {
  partProps: (el, slot) => (slot === "swatch-item" ? { id: `swatch-${el.dataset.uiValue}` } : {}),
})

// A segment's prop is the segment's data, from the root's state; match it by key. The key is also
// its id, so each segment gets its own record.
rocketPrimitive("r-time-input", timeInput, {
  partProps: (el, slot, instance) => {
    if (slot !== "segment") return {}
    const key = el.dataset.uiKey
    const segment = partState(instance.part("root")).segments.find((item) => item.key === key)
    return { id: key, segment }
  },
})

// Toggles and toggle groups find their group and toolbar from the hosts around them. The options
// are functions, read when needed, so it doesn't matter which element is defined first.
const toolbarScope = (host) => () => host.parentElement?.closest("r-toolbar")?.api?.internal.scope
rocketPrimitive("r-toolbar", toolbar)
rocketPrimitive("r-toggle-group", toggleGroup, {
  hostSlot: "group",
  values: (host) => ({
    defaultValue: (host.getAttribute("default-value") ?? "").split(",").filter(Boolean),
    toolbar: toolbarScope(host),
  }),
})
rocketPrimitive("r-toggle", toggle, {
  values: (host) => ({
    group: () => host.parentElement?.closest("r-toggle-group")?.api,
    toolbar: toolbarScope(host),
  }),
})

// A picked photo opens in the cropper named by data-cropper.
rocketPrimitive("r-file-input", fileInput, {
  extend({ host, instance, cleanup }) {
    let shown = null
    const update = () => {
      const [file = null] = instance.get().value ?? []
      if (file === shown) return
      shown = file
      document.getElementById(host.dataset.cropper)?.showFile?.(file)
    }
    cleanup(instance.subscribe(update))
  },
})

// After each crop change settles, crop to a 256 px PNG and put it in the native file input named by
// data-file-input, so the form's own post sends the cropped photo.
rocketPrimitive("r-image-cropper", imageCropper, {
  extend({ host, instance, cleanup }) {
    const input = document.getElementById(host.dataset.fileInput)
    let source = null
    let url = null
    let pending = Promise.resolve()
    const crop = () => {
      const area = instance.get().crop
      if (!source || !area) return
      const from = source
      pending = cropImage(from, area, { width: 256, type: "image/png" }).then((cropped) => {
        if (from !== source) return
        const transfer = new DataTransfer()
        transfer.items.add(new File([cropped], "photo.png", { type: cropped.type }))
        input.files = transfer.files
      })
    }
    host.showFile = (file) => {
      if (url) URL.revokeObjectURL(url)
      source = file
      url = file ? URL.createObjectURL(file) : null
      if (url) host.setAttribute("src", url)
      else host.removeAttribute("src")
    }
    host.cropped = () => pending
    host.addEventListener("cropchange", (event) => event.detail.reason === "image-load" && crop())
    host.addEventListener("cropcommit", crop)
    cleanup(() => url && URL.revokeObjectURL(url))
  },
})

rocketPrimitive("r-hover-card", hoverCard)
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
    const filter = host.dataset.filter
    const href = (page) => `?tab=activity${filter && filter !== "all" ? `&filter=${filter}` : ""}&page=${page}`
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
