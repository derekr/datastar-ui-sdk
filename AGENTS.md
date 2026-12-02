# AGENTS.md

## Stack

- Node + [Hono](https://hono.dev), run with `tsx`. `npm run dev` watches `src/**` (including CSS modules); `npm start` runs once. The routes are in `src/app.ts`; `src/server.ts` serves them locally and `src/netlify.ts` on Netlify.
- TypeScript 7.1 (pinned nightly; 7.1 isn't released yet). `npm run typecheck` runs `tsc --noEmit --runExternalCode`, which `typed-css-modules-mapper` needs.
- [Datastar](https://data-star.dev) v1.0.5 with [Rocket](https://data-star.dev/reference/rocket) (beta.3), loaded as `public/vendor/datastar-rocket.js`. The server streams SSE with `@starfederation/datastar-sdk/web`.
- [ui-sdk](https://ui-sdk.dev) core primitives, rendered on the server and given behavior by Rocket elements. The page loads no ui-sdk web components.

## Vendored browser code

Nothing loads from a CDN; everything is served from `public/vendor/`.

- `public/vendor/ui-sdk.css` is `@ui-sdk/core`'s `web.css`, the default look, keyed by `data-slot`. `npm run vendor` copies it.
- `public/vendor/datastar-rocket.js` (and its `.d.ts`) is `bundles/datastar-rocket.js` from the Datastar v1.0.5 GitHub tag. npm doesn't publish the v1 client.
- `public/vendor/ui-sdk-core.js` is built from `@ui-sdk/core` by `scripts/vendor-ui-core.mjs` (part of `npm run vendor`). It holds the primitives the Rocket components use, plus the renderer functions the adapter needs. Add a primitive's export there before using it.
- Each vendored file's license is in `public/vendor/LICENSES.md`, with the license texts beside it. Update it when you re-vendor or add a file.
- Keep `@ui-sdk/core` and `@ui-sdk/web` pinned to the same exact version. `@ui-sdk/web` is installed only for its per-component docs in `node_modules/@ui-sdk/web/docs/components/`. After a bump, run `npm run vendor`.

## ui-sdk on Rocket

Split the work three ways:

- **The server owns the markup.** Views create the primitive's instance in Node, like `tabs({ id, defaultValue })`. They render each part with `part(instance, slot, props)` from `src/ui/ssr.ts` and the host with `hostOptions(primitive, options)`. ui-sdk core computes the roles, ids, `aria-*`, `data-slot` and state attributes, so the first paint is correct without JS.
- **Undefined custom elements are styling hooks.** Examples: `tabs-list`, `tabs-panel`, `switch-thumb`. They're never defined.
- **Rocket elements add behavior.** `rocketPrimitive(tag, primitive)` in `public/rocket-ui.js` registers them; `public/components.js` lists them. They have no `render`. They read options from the host's attributes, bind ui-sdk behavior to the server's `[data-ui-part]` elements, and fire ui-sdk callbacks as host events (`valuechange`, `checkedchange`), which Datastar handles with `data-on:*`. The `mirror` option copies state into Rocket-local `$$` signals.
- **Host markers.** `hostOptions` writes `data-ui-host` on each host, and a part binds to the nearest marked host above it. That keeps nested components apart (a Combobox inside a Dialog both have `content` parts) whatever order the elements define in.
- **Hosts that are their own root.** When a primitive's `root` slot is the host (Avatar, Meter, Pagination, OTP Input, Password Input, Date Picker), render the host with both `hostOptions(...)` and `part(instance, "root")`, so the first paint has its `data-slot` and ARIA. The adapter never lets an outer host claim an element that is itself a host.
- **Positional parts.** ui-sdk caches part records by slot and `id`, so parts told apart only by `index` or `page` (pagination links, OTP slots, calendar weekdays, slider thumbs) would share one record. The adapter gives each such part its own id, unless the slot has an `id` or `key` prop of its own.
- **Props an attribute can't hold.** A part prop of kind `value`, like a time input segment's data, comes from `config.partProps(el, slot, instance)` in `rocketPrimitive`. The time input reads each segment from `partState(instance.part("root"))` by its `data-ui-key`. The same hook gives color swatches their own ids.
- **Components that join other components.** Toggles join their toggle group, and toggle groups their toolbar, through options holding functions (`group: () => groupApi`, `toolbar: () => scope`). The `values` hook passes functions that look up the enclosing host's `api` when called, so the order elements define in doesn't matter.
- **Text that renderers write.** Attributes don't carry content that ui-sdk's own renderers write, like an OTP slot's character or a calendar's month heading. `public/components.js` writes it with an `extend` hook. The date picker also rebuilds its weeks from a server `<template>` when the month changes, using `monthGrid` from `@ui-sdk/core/date`.
- **Keep ids in sync.** The host `id` and the server instance's `id` must match, so generated ids agree on both sides.
- **Truly client-only UI still gets its markup from the server.** The toast list is the one case on this page. The server sends a `<template>` inside `<r-toasts>`, and `public/components.js` clones it per queued toast. The adapter binds parts that appear later, so the clones work like server markup. Rocket's `render` isn't used: its morph would strip the attributes ui-sdk writes live.
- **Action events.** Action-kind callbacks fire cancelable events on the host (`onAction` → `action`); action-kind part props, written as a bare `data-ui-action` (or `data-ui-on-select`), fire on the part. A listener can hand over a promise with `detail.waitUntil(...)`, and the part stays pending until it settles. With Datastar, `data-on:action="evt.detail.waitUntil(@post('/…'))"`.
- **Renderer-only props.** Some slots take props that ui-sdk's own renderers pass, like Command's `empty` part, which needs `stash: true` to show its message only when nothing matches. Check the slot's schema (`schemaOf`) when a part misbehaves.
- **Options outside the schema.** Slider's and Number Input's `defaultValue`, Checkbox's `defaultChecked` and Command's `filter` aren't in the options schema, and `list` options like Accordion's `defaultValue` have no attribute codec. `public/components.js` passes them with the `values` hook. On the server, write those attributes by hand: `hostOptions` skips options outside the schema.
- **Server results.** The command palette's list is replaced whole by `GET /search` (patch mode `replace`), and the adapter binds the new items. The server decides what a command does by driving component apis (`api.select`, `api.setValue`, `api.open`), so each component's own events and saves run.
- **Inherited props.** A part prop marked `from` in the primitive's schema, like a toast title's `id`, is read from the enclosing part. Otherwise write it as `data-ui-<prop>`.
- **Display defaults.** Give styling elements and hosts their display inside `@layer ui-sdk` with `:where()` (see `public/app.css`). Unlayered rules override web.css's part layouts.
- **Use `__root` on signal attributes inside a Rocket host** (`data-signals__root`, `data-indicator:name__root`) when they should stay page-level. Otherwise Rocket scopes them to the component.
- **Unstable dependency.** The adapter and `src/ui/ssr.ts` use `@ui-sdk/core/renderer`, which ui-sdk documents as internal and liable to change in any release. Keep `@ui-sdk/core` pinned exactly, and re-test both after any bump.

## State and sessions

- Each visitor gets their own copy of the demo account, keyed by an `sid` cookie. `session()` in `src/session.ts` loads it before a request and saves it, if it changed, once the response ends. An SSE response saves when its stream closes.
- Code reads and writes `state` from `src/state.ts` as a plain object. It's a proxy onto the current request's copy (held in `AsyncLocalStorage`), so it only works while handling a request.
- Locally and in tests, sessions are kept in memory, and `POST /__test/reset` forgets them all. On Netlify they're kept in Netlify Blobs (store `sessions`, keys `state/<sid>` and `photo/<sid>`), with strong consistency.
- Uploaded photos are kept apart from the state, so the bytes only load for `GET /photo/:version`. Use `savePhoto`, `loadPhoto` and `removePhoto` from `src/session.ts`.
- A saved state is merged over `initialState()` when loaded, so a new field gets its default for old sessions. Renaming or reshaping a field needs a migration in `parse`.
- A request without a session cookie reads nothing from the store, so visitors who only look cost no storage reads.
- Each saved state and photo carries `updatedAt` metadata. `netlify/functions/sweep-sessions.mts`, a daily scheduled function, deletes sessions 30 days after their last change, with their photos, and photos whose session was never saved after a day.

## Limits

Every limit is in `src/limits.ts`, so one visitor or script can't run up storage, load or cost.

- **Bodies** are refused before they're read (hono's `bodyLimit`): 32 KB, or 528 KB on `/profile/photo`. An oversized photo is read and discarded up to 16 MB, so a browser still uploading gets the "too big" page instead of a reset connection.
- **Photos** are stored up to 512 KB. With JS, the cropper opens files up to 10 MB and uploads a 256 px crop; without JS, the original must fit.
- **Stored text has a maximum length**: name 60, email 254, bio 160, status 80, password 128. The activity log keeps 35 entries. A state over 32 KB isn't saved, as a backstop for future fields.
- **Rate limits** are token buckets: 120 requests a minute per IP, 30 saves a minute per session, and 10 new saved sessions an hour per IP. Each Netlify Server instance counts on its own. A refused request gets 429 with `Retry-After`, or for Datastar an error toast. The control may still show the refused change; a reload shows what's saved.
- **Client IP** comes from the entry point: `getConnInfo` locally, `x-nf-client-connection-ip` on Netlify (`useClientIp`).
- Any new field kept in `state` needs a length check, and any new upload route needs its own body limit.

## Deploying to Netlify

- The app runs as a [Netlify Server](https://docs.netlify.com/build/server/) (Early Access): a long-running Node process that sleeps when idle. The team needs Early Access turned on; without it Netlify ignores `netlify/server/` and deploys only the static files.
- `npm run build` (`scripts/build.ts`) copies `public/` to `dist/static/` for the CDN and bundles `src/netlify.ts` with esbuild to `dist/server/app.mjs`, compiling CSS modules with lightningcss. `netlify/server/index.mjs` re-exports that bundle; Netlify bundles the server from there.
- `netlify.toml` sets the build command, publishes `dist/static`, and pins Node 24, which Netlify Server needs. Static files win over the server, so `/public/*` never reaches it.
- `netlify/functions/` holds ordinary Netlify Functions next to the server, like the session sweep. Netlify bundles them itself, so they can't import CSS modules.
- Netlify Server can run more than one instance and restores processes from snapshots, so keep nothing per visitor in module memory: put it in the session.

## Cloud sessions

- A Claude Code cloud session with this repository selected fails while it sets the repository up (see `UPSTREAM_BUGS.md`, probably because the repo uses SHA-256 git objects). Start the session without selecting it, then attach the repository from inside the session, clone it, and run `npm ci`.

## Tests

- `npm test` runs the Playwright suite in `tests/`: `js.spec.ts` with JavaScript on, `no-js.spec.ts` with it off. It starts its own server on port 3100 (`TEST_PORT` to change it) and runs one test at a time, since the app keeps its state in memory.
- The app starts with twelve activity entries, five to a page, so page 1 begins with "Signed in on Firefox, macOS" and "Account created" is last on page 3.
- Each test starts from fresh state: it gets a new browser context, so a new session, and the fixture in `tests/fixtures.ts` calls `POST /__test/reset`, which exists only when the server runs with `APP_TEST=1`. The reset also clears the rate limits. `POST /__test/sweep?age=0` sweeps sessions now. The fixture also fails a test on any page error or console error; a test that expects one removes it from `errors`.
- The server adds no latency, so a pending state (`aria-busy`, a value shown before the server answers, `data-pending`) lasts about a millisecond. To assert one, hold the request with `holdRequests(page, url)` from `tests/fixtures.ts`, assert, then call the `release()` it returns.
- Every new component gets tests in both files: its behavior with JavaScript, and its fallback without. Assert on the attributes ui-sdk writes (`aria-*`, `data-*`) and on what the server saved (reload the page), not on timing.
- `@playwright/test` is pinned to the Playwright version preinstalled in cloud sessions, so its Chromium needs no download there. Elsewhere, run `npx playwright install chromium` once.

## Lint and format

- [oxlint](https://oxc.rs/docs/guide/usage/linter) and [oxfmt](https://oxc.rs/docs/guide/usage/formatter), configured in `.oxlintrc.json` and `.oxfmtrc.json`. Both skip `public/vendor/` and `.agents/`.
- `npm run check` runs `format:check`, `lint` and `typecheck`; run it before committing. `npm run format` and `npm run lint:fix` fix what they can.
- Lint is type-aware (`oxlint --type-aware`, through `oxlint-tsgolint`). The config explains each rule it turns off.
- `noUncheckedIndexedAccess` is on, so indexing an array or record gives `T | undefined`. Assert with `!` only where the index is known to exist.

## CSS modules

- Put view styles in `src/views/*.module.css` and import them from TypeScript: `import s from "./x.module.css"`.
- Types come from `typed-css-modules-mapper` (the `contentMappers` entry in `tsconfig.json`). No `localsConvention` is set, so write class names in camelCase.
- At runtime, `src/css-modules/register.ts` (loaded with `--import`) compiles them with lightningcss into scoped class names. The CSS is collected in `src/css-modules/registry.ts` and served at `/styles.css`.
- `composes` from another file isn't supported at runtime.

## Conventions

- **Quote interpolated attributes.** hono's `html` doesn't add quotes, so always write `attr="${value}"`. Without quotes, `value=${name}` breaks on spaces.
- **Every feature works without JavaScript.** Write plain forms that POST and redirect back with `?flash=`. Datastar requests (`Datastar-Request: true`) get SSE responses instead.
- **Disclosure without JS.** Accordion and Collapsible panels render `hidden` while closed, and their triggers can't open them without JS. `public/app.css` shows every panel until the Rocket element is defined.
- **Fallbacks for custom controls.** A native control marked `data-fallback-for="r-select"` (or another tag) stands in for that component until it's defined. Then `public/app.js` hides and disables it. The switch, checkbox and segmented control need none: their own `input` parts are native checkboxes and radios, rendered visible (the `visibleInput` overrides in `src/views/settings.ts`) until ui-sdk binds and hides them. The number input's `control` part is rendered as `type="number"` with a `name`; once bound, ui-sdk makes it a text field.
- **Link triggers.** `a[data-enhance]` is a navigation fallback for a tab or dialog trigger. Once the Rocket host around it is defined, `public/app.js` keeps plain clicks on the page.
- **Server messages.** Send `<app-flash>` elements. Without JS they show inline; with JS they become ui-sdk toasts.
- **Plain elements with `data-slot` need no script.** Form fields and buttons are native elements with `data-slot` (`field`, `field-label`, `input`, `button`, …), so web.css styles them.
- **Show it now, dim while saving.** A control that saves on change shows the person's change at once, then dims until the server answers. Its host gets `data-indicator:saving-x__root` and `data-attr:aria-busy="$savingX ? 'true' : false"`, and `public/app.css` dims a busy host. The server confirms with a toast. If it rejects the value, it sets the control back with `api.setValue(saved, { reason: "imperative" })` (`setQuietly` in `src/app.ts`) and sends an error toast. Change listeners skip `imperative` changes, so neither a revert nor a server-driven update is saved again: `data-on:valuechange="evt.detail.reason === 'imperative' || (…, @post('/…'))"`. Form fields that save with a Save button are local edits and need none of this.
- **Null signals.** Patching a signal to `null` removes it in Datastar, so effects that read it don't run again. Use `""` for "none", like `$accent` for the default accent color.
- **Files.** The photo form is `multipart/form-data`, and `@post(..., {contentType: 'form'})` sends it as is. With JS, `public/components.js` crops the picked image with `cropImage` after each crop change and puts the result in the native file input with a `DataTransfer`, so the post sends the cropped file. The server checks the type from the file's first bytes, never from the browser's claimed type, and serves uploads with `nosniff`.
- **Busy attributes.** Datastar's `data-attr` writes `true` as an empty attribute, which ARIA reads as false. Write `data-attr:aria-busy="$saving ? 'true' : false"`.
- **Rocket beta.3 indicator bug.** A server patch that lands inside a Rocket host resets every `data-indicator` in that host while its request is still running. Don't patch DOM inside a host until a request's last event, or drive the busy state from a signal the server clears. The export stream (`POST /export`) patches only signals until it finishes.
- **Upstream bugs.** Record bugs found in Datastar, Rocket or ui-sdk in `UPSTREAM_BUGS.md`, with a repro and the workaround used here, so they can be filed later. Don't file them without asking.
- **Leave component parts alone in SSE patches.** Patch your own elements (`#profile-card`, `#activity-list`, `#flashes`). When a server change has to rebuild a component, replace the element around its whole host with patch mode `replace` (`#two-factor`, `#activity-page`): the old host cleans up and the new one binds. A morph would strip the attributes ui-sdk writes. Drive component state through signals and the host's `api`, like `data-effect="$editOpen || el.api?.close()"` on `<r-dialog>`.

## ui-sdk

Before using ui-sdk, follow the ui-sdk skill if it's installed (`.agents/skills/ui-sdk`), and read https://ui-sdk.dev/web.md. The docs for the installed version are in `node_modules/@ui-sdk/web/docs/` and `node_modules/@ui-sdk/core/docs/`. The component pages describe each primitive's slots, options and data attributes, which carry over to the Rocket elements.
