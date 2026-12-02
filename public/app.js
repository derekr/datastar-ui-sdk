import { toast } from "/public/vendor/ui-sdk-core.js"

// Native controls stand in for ui-sdk ones until the component upgrades, then step aside
// (disabled, so they no longer submit with the form).
for (const fallback of document.querySelectorAll("[data-fallback-for]")) {
  void customElements.whenDefined(fallback.dataset.fallbackFor).then(() => {
    fallback.hidden = true
    for (const control of [fallback, ...fallback.querySelectorAll("input, select, button")]) {
      if ("disabled" in control) control.disabled = true
    }
  })
}

// The server renders <app-flash> messages; without JS they show inline, with JS they become toasts.
customElements.define(
  "app-flash",
  class extends HTMLElement {
    connectedCallback() {
      const type = this.getAttribute("type")
      const show = type && type in toast ? toast[type] : toast
      show(this.textContent.trim(), { description: this.getAttribute("description") ?? undefined })
      this.remove()
    }
  },
)

// Links inside upgraded triggers (tabs, dialog) are navigation fallbacks: keep plain clicks in the page,
// but let modified clicks open a new tab as usual.
document.addEventListener("click", (event) => {
  const link = event.target instanceof Element ? event.target.closest("a[data-enhance]") : null
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  for (let el = link.parentElement; el; el = el.parentElement) {
    if (el.localName.includes("-") && customElements.get(el.localName)) return event.preventDefault()
  }
})
