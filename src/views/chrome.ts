import { command } from "@ui-sdk/core/command"
import { dialog } from "@ui-sdk/core/dialog"
import { menu } from "@ui-sdk/core/menu"
import { html } from "hono/html"
import { state } from "../state.ts"
import { hostOptions, part } from "../ui/ssr.ts"
import { helpDrawer } from "./help.ts"
import s from "./chrome.module.css"

type Command = { value: string; label: string; group: string; keywords: string; href: string }

export const commands: Command[] = [
  { value: "go:profile", label: "Profile", group: "Go to", keywords: "account name email bio", href: "/?tab=profile" },
  { value: "go:preferences", label: "Preferences", group: "Go to", keywords: "appearance theme text size font", href: "/?tab=preferences" },
  { value: "go:notifications", label: "Notifications", group: "Go to", keywords: "email alerts digest", href: "/?tab=notifications" },
  { value: "go:activity", label: "Activity", group: "Go to", keywords: "history log", href: "/?tab=activity" },
  { value: "edit-profile", label: "Edit profile", group: "Actions", keywords: "name email bio rename", href: "/profile/edit" },
  { value: "theme:light", label: "Use light theme", group: "Actions", keywords: "appearance color mode", href: "/?tab=preferences" },
  { value: "theme:dark", label: "Use dark theme", group: "Actions", keywords: "appearance color mode night", href: "/?tab=preferences" },
  { value: "theme:system", label: "Use system theme", group: "Actions", keywords: "appearance color mode auto", href: "/?tab=preferences" },
  { value: "clear-activity", label: "Clear activity history", group: "Actions", keywords: "delete remove history log", href: "/activity/clear" },
]

export function searchCommands(query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return commands
  return commands.filter((c) => `${c.label} ${c.keywords} ${c.group}`.toLowerCase().includes(needle))
}

const paletteCommand = { id: "palette-command" }

/** The results list. The server renders it on the page and again for each search, as a whole. */
export function commandList(results: Command[]) {
  const c = command(paletteCommand)
  return html`<command-list ${part(c, "list")}>
    ${results.map(
      (item) => html`<command-item ${part(c, "item", { value: item.value, label: item.label })}>
        <span>${item.label}</span><span class="${s.group}">${item.group}</span>
      </command-item>`,
    )}
  </command-list>`
}

/** ⌘K palette: a Command inside a Dialog. Typing asks the server for results; running a command
 * asks the server what to do. Without JS, the trigger is a link to the /search page. */
function commandPalette() {
  const options = { id: "palette" }
  const d = dialog(options)
  const c = command(paletteCommand)
  return html`<r-dialog
    ${hostOptions(dialog, options)}
    data-on:openchange="$paletteOpen = evt.detail.value; evt.detail.value && document.getElementById('palette-command').api.setQuery('')"
    data-effect="$paletteOpen || el.api?.close()"
  >
    <a href="/search" data-enhance class="${s.search}" ${part(d, "trigger", { shortcut: "mod+k" })}>
      Search settings<kbd class="${s.kbd}" ${part(d, "shortcut", { shortcut: "mod+k" })}></kbd>
    </a>
    <dialog-backdrop ${part(d, "backdrop")}></dialog-backdrop>
    <dialog-content ${part(d, "content")} class="${s.palette}">
      <h2 ${part(d, "title")} class="${s.visuallyHidden}">Command palette</h2>
      <r-command
        ${hostOptions(command, paletteCommand)}
        filter="false"
        data-attr:status="$searching ? 'loading' : 'idle'"
        data-indicator:searching__root
        data-on:querychange__debounce.150ms="$query = evt.detail.value; @get('/search')"
        data-on:action="$command = evt.detail.value; evt.detail.waitUntil(@post('/command'))"
      >
        <input ${part(c, "input")} aria-label="Search settings" placeholder="Search settings or run a command…" />
        <command-empty ${part(c, "empty", { stash: true })}>No matching settings.</command-empty>
        ${commandList(commands)}
      </r-command>
    </dialog-content>
  </r-dialog>`
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("")
}

/** Account menu. Items are links and a form; with JS, the tab links switch tabs in place. */
function accountMenu() {
  const options = { id: "account-menu" }
  const m = menu(options)
  const tab = (value: string, label: string) =>
    html`<a href="/?tab=${value}" data-enhance ${part(m, "item", { value, label })}>${label}</a>`
  return html`<r-menu
    ${hostOptions(menu, options)}
    data-on:action="document.getElementById('settings-tabs') ? document.getElementById('settings-tabs').api.select(evt.detail.value) : location.assign('/?tab=' + evt.detail.value)"
  >
    <a href="/?tab=profile" data-enhance class="${s.account}" ${part(m, "trigger")}>
      <span class="${s.avatar}" aria-hidden="true">${initials(state.profile.name)}</span>
      <span id="account-name">${state.profile.name}</span>
    </a>
    <menu-content ${part(m, "content", { align: "end", sideOffset: 6 })}>
      ${tab("profile", "Profile")}
      ${tab("preferences", "Preferences")}
      ${tab("notifications", "Notifications")}
      <menu-separator ${part(m, "separator")}></menu-separator>
      <form method="post" action="/logout" data-on:submit__prevent="@post('/logout')">
        <button type="submit" ${part(m, "item", { value: "logout", label: "Sign out", destructive: true })}>Sign out</button>
      </form>
    </menu-content>
  </r-menu>`
}

export function header() {
  return html`<header class="${s.header}">
    <a href="/" class="${s.brand}">Acme</a>
    <div class="${s.tools}">${commandPalette()} ${helpDrawer()} ${accountMenu()}</div>
  </header>`
}

/** The no-JS palette: a GET form and result links. */
export function searchPage(query: string) {
  const results = searchCommands(query)
  return html`<div class="${s.searchPage}">
    <h1>Search settings</h1>
    <form method="get" action="/search" class="${s.searchForm}">
      <label data-slot="field-label" for="search-query">Search</label>
      <input data-slot="input" id="search-query" name="q" value="${query}" />
      <button type="submit" data-slot="button" data-variant="solid">Search</button>
    </form>
    ${results.length
      ? html`<ul class="${s.results}">
          ${results.map((item) => html`<li><a href="${item.href}">${item.label}</a> <span class="${s.group}">${item.group}</span></li>`)}
        </ul>`
      : html`<p>No matching settings.</p>`}
  </div>`
}
