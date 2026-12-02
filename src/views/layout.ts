import { html } from "hono/html"
import type { HtmlEscapedString } from "hono/utils/html"
import { stylesheet } from "../css-modules/registry.ts"
import { state, storageUsedKb, type Theme } from "../state.ts"
import { header } from "./chrome.ts"
import s from "./layout.module.css"

type Content = HtmlEscapedString | Promise<HtmlEscapedString>

export function colorScheme(theme: Theme) {
  return theme === "system" ? "light dark" : theme
}

export function flash(message: string, type: "success" | "error" | "info" = "success") {
  return html`<app-flash type="${type}" role="status">${message}</app-flash>`
}

type LayoutOptions = {
  title: string
  theme: Theme
  signals?: Record<string, unknown>
  flash?: Content | ""
}

export function layout(options: LayoutOptions, body: Content) {
  const signals = {
    theme: options.theme,
    fontSize: state.fontSize,
    density: state.density,
    signOutAfter: state.signOutAfter,
    storageKb: storageUsedKb(),
    accent: state.accent ?? "",
    paletteOpen: false,
    query: "",
    command: "",
    exportProgress: 0,
    ...options.signals,
  }
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${options.title}</title>
        <link rel="stylesheet" href="/public/vendor/ui-sdk.css" />
        <link rel="stylesheet" href="/public/app.css" />
        <link rel="stylesheet" href="/styles.css?v=${stylesheet().version}" />
        <script type="module" src="/public/vendor/datastar-rocket.js"></script>
        <script type="module" src="/public/components.js"></script>
        <script type="module" src="/public/app.js"></script>
      </head>
      <body
        data-density="${state.density}"
        data-attr:data-density="$density"
        style="color-scheme: ${colorScheme(options.theme)}; --app-font-size: ${state.fontSize}px${state.accent ? `; --ui-primary: ${state.accent}; --ui-primary-foreground: #fff` : ""}"
        data-signals="${JSON.stringify(signals)}"
        data-style:color-scheme="$theme === 'system' ? 'light dark' : $theme"
        data-effect="el.style.setProperty('--app-font-size', $fontSize + 'px'); el.style.setProperty('--ui-primary', $accent || ''); el.style.setProperty('--ui-primary-foreground', $accent ? '#fff' : '')"
      >
        <div class="${s.shell}">
          ${header()}
          <main class="${s.main}">${body}</main>
        </div>
        <div id="flashes" class="${s.flashes}">${options.flash ?? ""}</div>
        <r-toasts id="toasts" side="bottom" align="end">
          <ol data-slot="toast-list"></ol>
          <template>
            <toast-item data-ui-part="root" role="listitem">
              <div>
                <toast-title data-ui-part="title"></toast-title>
                <toast-description data-ui-part="description"></toast-description>
              </div>
              <button data-ui-part="close" type="button" aria-label="Dismiss"></button>
            </toast-item>
          </template>
        </r-toasts>
      </body>
    </html>`
}
