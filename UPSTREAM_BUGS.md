# Upstream bugs

Bugs found in the libraries this project depends on, to report later. Each entry has what's needed to file it. Nothing here has been filed yet.

ui-sdk's agent skill asks that an issue is shown to the person before it's filed (`.agents/skills/ui-sdk/references/report-a-bug.md`); do the same for Datastar and Claude Code.

Status: **confirmed** means reproduced outside this app; **suspected** means it may be intended, so check the docs or ask before filing.

## Datastar (Rocket beta.3, Datastar v1.0.5)

### `data-indicator` inside a Rocket host resets mid-request when a patch lands in the host

- **Status:** confirmed. It reproduces with a bare `rocket('probe-host', { mode: 'light' })` element and no ui-sdk code.
- **Where:** [starfederation/datastar](https://github.com/starfederation/datastar), `bundles/datastar-rocket.js` at tag `v1.0.5`.
- **What happens:** an element inside a light-DOM Rocket host has `data-indicator:name__root` and starts a request. The indicator turns `true` on `started`. When the response's first `datastar-patch-elements` event morphs an element inside the same host, the indicator turns `false`, although the request keeps streaming until `finished`. Outside a Rocket host, the same markup stays `true` for the whole request.
- **Likely cause:** the patch inside the host re-applies Datastar to the host's subtree. The indicator plugin's cleanup sets the signal to `false` and resets its counter, so `finished` has nothing left to undo. No attribute on the form changes.
- **Repro:** on a page that loads `datastar-rocket.js`, with an endpoint `/export` that streams a `datastar-patch-elements` for `#export-result` and then several `datastar-patch-signals` events over a couple of seconds:

  ```js
  import { rocket, root } from "/datastar-rocket.js"

  rocket("probe-host", { mode: "light" })
  const host = document.createElement("probe-host")
  host.innerHTML = `
    <form id="probe" data-on:submit__prevent="@post('/export')" data-indicator:probe__root>
      <p id="export-result"></p>
      <button>go</button>
    </form>`
  document.body.append(host)
  // Submit the form and watch root.probe: true at ~180 ms, false at ~195 ms, request ends ~2 s later.
  ```

- **Workaround here:** `POST /export` sends only signal patches until its last event. See "Rocket beta.3 indicator bug" in `AGENTS.md`.

## ui-sdk (`@ui-sdk/core` 0.1.0-beta.23)

### `schemaOf(slider)` leaves out `value` and `defaultValue`

- **Status:** suspected. It may be intentional, since a slider's value can be a number or an array of numbers.
- **What happens:** `schemaOf(slider).options` lists `min`, `max`, `step`, `name` and others, but not `value` or `defaultValue`. Both are accepted at runtime (`slider({ defaultValue: 16 })` works). A renderer that builds its attribute list from the schema, like this project's Rocket adapter, never reads them.
- **Repro:** `import { slider } from "@ui-sdk/core/slider"` and `import { schemaOf } from "@ui-sdk/core/renderer"`, then `Object.keys(schemaOf(slider).options).includes("defaultValue") // false`.
- **Workaround here:** the `values` hook for `r-slider` in `public/components.js`.

### `schemaOf(checkbox)` leaves out `checked` and `defaultChecked`

- **Status:** suspected. `schemaOf(switchPrimitive)` lists both, so this looks like an omission.
- **What happens:** `schemaOf(checkbox).options` has `name`, `value`, `required` and others, but not `checked` or `defaultChecked`. `checkbox({ defaultChecked: true })` works at runtime, but a schema-driven renderer never reads them.
- **Repro:** `Object.keys(schemaOf(checkbox).options).includes("defaultChecked") // false`, while the same check on `switchPrimitive` is `true`.
- **Workaround here:** the `values` hook for `r-checkbox` in `public/components.js` reads `default-checked`.

### `schemaOf(numberInput)` leaves out `value` and `defaultValue`

- **Status:** suspected, like the slider's. The value can be `null`.
- **What happens:** `schemaOf(numberInput).options` lists `min`, `max`, `step` and `name`, but not `value` or `defaultValue`. `numberInput({ defaultValue: 30 })` works at runtime.
- **Workaround here:** the `values` hook for `r-number-input` in `public/components.js` reads `default-value`.

### Part records are cached by slot and `id`, so positional props don't tell parts apart

- **Status:** suspected. ui-sdk's own renderers may always pass an id, which would make this a contract the renderer docs should state.
- **What happens:** `pagination(...).part("link", { page: 1 }) === part("link", { page: 3 })` is `true`, and the shared record takes the last props. Bound to three server links, every click reports page 3. The same holds for OTP `slot` and calendar `weekday` (`index`) and slider `thumb`. With an `id` prop the records differ.
- **Repro:** `const pg = pagination({ id: "pg", pageCount: 3 }); pg.part("link", { page: 1 }) === pg.part("link", { page: 3 }) // true`.
- **Workaround here:** `partProps` in `public/rocket-ui.js` gives positional parts their own id.

### `schemaOf(datePicker)` gives `value` and `defaultValue` the kind `"list"`, but a single date is a string

- **Status:** suspected, like the combobox's `multiple` case: the kind covers range mode's pair.
- **What happens:** the types say `ISODate | [ISODate, ISODate] | null`. A schema-driven renderer that splits the attribute into a list passes `["2026-12-15"]` in single mode.
- **Workaround here:** the `values` hook for `r-date-picker` in `public/components.js` passes the attribute as a string.

### `schemaOf(combobox)` and `schemaOf(select)` give `value`/`defaultValue` the kind `"string"`, even with `multiple`

- **Status:** suspected. The kind describes the attribute, and `@ui-sdk/web` splits comma lists itself.
- **What happens:** with `multiple`, the value is an array, but the schema kind is `"string"`, so a schema-driven renderer passes `"a,b"` as one string.
- **Workaround here:** the `values` hook for `r-combobox` in `public/components.js` splits `default-value` on commas.

### Command's `filter` option isn't in `schemaOf(command).options`

- **Status:** suspected. `@ui-sdk/web` adds it as a property and an attribute, so it may be meant as renderer-level.
- **What happens:** `command({ filter: false })` works, keeping a server's results and order, but the option isn't in the schema. A schema-driven renderer can't discover it.
- **Workaround here:** the `values` hook for `r-command` in `public/components.js`.

## Claude Code cloud sessions

### A session with this repo selected fails after cloning it ("source processing")

- **Status:** confirmed for this repo. The cause is suspected, not proven.
- **What happens:** a new cloud session on the `datastar-ui-sdk` environment with `derekr/datastar-ui-sdk` selected clones the repo (slowly, about 2 minutes), then fails before the setup script runs. The error reads: "An unexpected error occurred while setting up the repository "derekr/datastar-ui-sdk"", with `error_kind: source_processing` and `error_type: unknown`. It happened twice: sessions `session_01FGUzA8pLBkwbUncu5Rq7hX` and `session_01FGUzA7mXE5MPncNWW6TNzE` (2026-12-01).
- **Likely cause:** the repository uses SHA-256 git objects (`git rev-parse --show-object-format` prints `sha256`), because the GitHub repo was created that way and the first clone inherited it. Commit ids are 64 characters, not 40. The only other unusual thing in the repo is the symlink `.claude/skills/ui-sdk`.
- **What works:** start the session without selecting the repo, then attach and clone it inside the session. See "Cloud sessions" in `AGENTS.md`.
- **Report to:** Claude Code support, with the two session ids above.
