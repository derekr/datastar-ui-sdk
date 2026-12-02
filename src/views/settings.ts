import { html } from "hono/html"
import {
  activityFilters,
  type ActivityFilter,
  accentPresets,
  defaultAccent,
  activityPage,
  activityPageCount,
  densities,
  digestFrequencies,
  fontSizes,
  signOutMinutes,
  statusMaxLength,
  storageQuotaKb,
  storageUsedKb,
  interests,
  notificationLabels,
  state,
  themes,
  type NotificationKey,
  type Density,
  type Profile,
  type Theme,
} from "../state.ts"
import { alertDialog } from "@ui-sdk/core/alert-dialog"
import { checkbox } from "@ui-sdk/core/checkbox"
import { collapsible } from "@ui-sdk/core/collapsible"
import { colorPicker } from "@ui-sdk/core/color-picker"
import { combobox } from "@ui-sdk/core/combobox"
import { dialog } from "@ui-sdk/core/dialog"
import { meter } from "@ui-sdk/core/meter"
import { numberInput } from "@ui-sdk/core/number-input"
import { pagination, paginationRange } from "@ui-sdk/core/pagination"
import { toggle, toggleGroup } from "@ui-sdk/core/toggle"
import { toolbar } from "@ui-sdk/core/toolbar"
import { popover } from "@ui-sdk/core/popover"
import { progress } from "@ui-sdk/core/progress"
import { radioGroup } from "@ui-sdk/core/radio"
import { segmentedControl } from "@ui-sdk/core/segmented-control"
import { select } from "@ui-sdk/core/select"
import { slider } from "@ui-sdk/core/slider"
import { switchPrimitive } from "@ui-sdk/core/switch"
import { tabs as tabsPrimitive } from "@ui-sdk/core/tabs"
import { tooltip } from "@ui-sdk/core/tooltip"
import { hostOptions, part } from "../ui/ssr.ts"
import { userAvatar } from "./avatar.ts"
import { pauseControl } from "./pause.ts"
import { photoCard } from "./photo.ts"
import { quietHours } from "./quiet.ts"
import { securityCard } from "./security.ts"
import s from "./settings.module.css"

export const tabs = {
  profile: "Profile",
  preferences: "Preferences",
  notifications: "Notifications",
  activity: "Activity",
} as const
export type Tab = keyof typeof tabs

export function isTab(value: unknown): value is Tab {
  return typeof value === "string" && value in tabs
}

export function profileCard(profile: Profile, status = state.status) {
  return html`<div id="profile-card">
    <p class="${s.name}">${profile.name}</p>
    ${status ? html`<p class="${s.status}" data-profile-status>${status}</p>` : ""}
    <p class="${s.muted}">
      ${profile.email}${profile.showEmail ? "" : html` · <span data-email-hidden>hidden from others</span>`}
    </p>
    <p>${profile.bio}</p>
    ${
      profile.interests.length
        ? html`<ul class="${s.tags}" aria-label="Interests">
            ${profile.interests.map((key) => html`<li class="${s.tag}">${interests[key]}</li>`)}
          </ul>`
        : ""
    }
  </div>`
}

/** An info button whose hint is a tooltip. Without JS, `title` shows the same hint. */
export function infoTip(id: string, label: string, hint: string) {
  const t = tooltip({ id })
  return html`<r-tooltip ${hostOptions(tooltip, { id })}>
    <button ${part(t, "trigger")} aria-label="${label}" title="${hint}" class="${s.info}">
      <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10"></circle>
        <path d="M12 16v-4M12 8h.01"></path>
      </svg>
    </button>
    <tooltip-content ${part(t, "content", { sideOffset: 6 })}>${hint}</tooltip-content>
  </r-tooltip>`
}

/** Interests: a multiple Combobox with chips. Editing is local; the form's Save submits it,
 * through one hidden value input per chosen interest. Without JS, a list of checkboxes. */
function interestsField(chosen: string[]) {
  const options = { id: "interests", name: "interests", multiple: true }
  const c = combobox({ ...options, defaultValue: chosen })
  return html`<div data-slot="field">
    <r-combobox ${hostOptions(combobox, options)} default-value="${chosen.join(",")}" class="${s.combobox}">
      <label ${part(c, "label")} data-slot="field-label">Interests</label>
      <div class="${s.chipsInput}">
        <ul class="${s.chips}" data-chips></ul>
        <input ${part(c, "input")} placeholder="Add an interest…" />
        <button ${part(c, "trigger")} aria-label="Show interests"></button>
      </div>
      <combobox-content ${part(c, "content")}>
        <combobox-list ${part(c, "list")}>
          ${Object.entries(interests).map(
            ([value, label]) =>
              html`<combobox-item ${part(c, "item", { value, label })}>
                ${label}<combobox-item-indicator
                  ${part(c, "item-indicator", { item: value })}
                ></combobox-item-indicator>
              </combobox-item>`,
          )}
        </combobox-list>
        <combobox-empty ${part(c, "empty", { stash: true })}>No matching interests.</combobox-empty>
      </combobox-content>
      <div data-value-inputs>${chosen.map((value) => html`<input ${part(c, "value-input", { value })} />`)}</div>
      <template data-chip>
        <li class="${s.chip}">
          <span data-chip-label></span><button type="button" data-chip-remove aria-label="Remove"></button>
        </li>
      </template>
    </r-combobox>
    <fieldset data-fallback-for="r-combobox" class="${s.fallbackChoices}">
      <legend data-slot="field-label">Interests</legend>
      ${Object.entries(interests).map(
        ([value, label]) =>
          html`<label
            ><input type="checkbox" name="interests" value="${value}" ${chosen.includes(value) ? "checked" : ""} />
            ${label}</label
          >`,
      )}
    </fieldset>
    <p data-slot="field-description">Up to 5.</p>
  </div>`
}

/** A checkbox whose own native input is the no-JS control; it saves with the form. */
function showEmailField(checked: boolean) {
  const options = { id: "show-email", name: "showEmail" }
  const c = checkbox({ ...options, defaultChecked: checked })
  const visibleInput = { style: undefined, "aria-hidden": undefined, tabindex: undefined }
  return html`<label class="${s.checkRow}">
    <r-checkbox ${hostOptions(checkbox, options)} ${checked ? "default-checked" : ""}>
      <button ${part(c, "root")}><checkbox-indicator ${part(c, "indicator")}></checkbox-indicator></button>
      <input ${part(c, "input", {}, visibleInput)} />
    </r-checkbox>
    <span class="${s.settingText}">
      <span>Show my email on my profile</span>
      <span class="${s.muted}">Others see it next to your name.</span>
    </span>
  </label>`
}

type FormErrors = Partial<Record<keyof Profile, string>>

export function editProfilePage(profile: Profile, errors: FormErrors = {}) {
  return html`<div class="${s.page}">
    <div class="${s.heading}">
      <h1>Edit profile</h1>
      <p>Changes show on your profile as soon as you save.</p>
    </div>
    <div class="${s.card}">${profileForm(profile, null, errors)}</div>
  </div>`
}

type DialogInstance = ReturnType<typeof dialog>

/** Plain fields styled by web.css through data-slot; no script needed. In a dialog, Cancel is its close part. */
export function profileForm(profile: Profile, inDialog: DialogInstance | null, errors: FormErrors = {}) {
  const error = (key: keyof Profile) =>
    errors[key] ? html`<p class="${s.error}" data-slot="field-error">${errors[key]}</p>` : ""
  return html`<form
    method="post"
    action="/profile"
    class="${s.form}"
    data-on:submit__prevent="@post('/profile', {contentType: 'form'})"
    data-indicator:saving-profile__root
  >
    <div data-slot="field">
      <label data-slot="field-label" for="profile-name">Name</label>
      <input
        data-slot="input"
        id="profile-name"
        name="name"
        value="${profile.name}"
        required
        maxlength="60"
        autocomplete="name"
      />
      ${error("name")}
    </div>
    <div data-slot="field">
      <label data-slot="field-label" for="profile-email">Email</label>
      <input
        data-slot="input"
        id="profile-email"
        name="email"
        type="email"
        value="${profile.email}"
        required
        autocomplete="email"
      />
      ${error("email")}
    </div>
    <div data-slot="field">
      <label data-slot="field-label" for="profile-bio">Bio</label>
      <textarea
        data-slot="textarea"
        id="profile-bio"
        name="bio"
        maxlength="160"
        rows="3"
        aria-describedby="profile-bio-hint"
      >
${profile.bio}</textarea>
      <p data-slot="field-description" id="profile-bio-hint">Up to 160 characters.</p>
      ${error("bio")}
    </div>
    ${interestsField(profile.interests)} ${error("interests")} ${showEmailField(profile.showEmail)}
    <div class="${s.actions}">
      ${
        inDialog
          ? html`<button ${part(inDialog, "close")}>Cancel</button>`
          : html`<a href="/?tab=profile" data-slot="button">Cancel</a>`
      }
      <button
        type="submit"
        data-slot="button"
        data-variant="solid"
        data-attr:aria-busy="$savingProfile ? 'true' : false"
      >
        Save
      </button>
    </div>
  </form>`
}

function profilePanel() {
  const options = { id: "edit-profile" }
  const d = dialog(options)
  // The trigger is a link to the full edit page; with the dialog bound, it opens in place.
  // The server closes it after a save by patching $editOpen to false.
  return html`<div class="${s.stack}">
    <div class="${s.card}">
      <div class="${s.cardHeader}">
        <h2>Profile</h2>
        <div class="${s.headerActions}">
          ${statusPopover(state.status)}
          <r-dialog
            ${hostOptions(dialog, options)}
            data-on:openchange="$editOpen = evt.detail.value"
            data-effect="$editOpen || el.api?.close()"
          >
            <a href="/profile/edit" data-enhance ${part(d, "trigger")}>Edit profile</a>
            <dialog-backdrop ${part(d, "backdrop")}></dialog-backdrop>
            <dialog-content ${part(d, "content")} class="${s.dialog}">
              <h2 ${part(d, "title")}>Edit profile</h2>
              <p ${part(d, "description")}>Changes show on your profile as soon as you save.</p>
              ${profileForm(state.profile, d)}
            </dialog-content>
          </r-dialog>
        </div>
      </div>
      <div class="${s.profile}">
        ${userAvatar("profile-avatar", state.profile.name, state.photo, "large")} ${profileCard(state.profile)}
      </div>
    </div>
    ${photoCard()} ${securityCard()} ${exportCard()}
  </div>`
}

/** The status form, in the popover and on the /profile/status page. */
export function statusForm(status: string, inPopover: ReturnType<typeof popover> | null) {
  return html`<form
    method="post"
    action="/profile/status"
    class="${s.form}"
    data-on:submit__prevent="@post('/profile/status', {contentType: 'form'})"
    data-indicator:saving-status__root
  >
    <div data-slot="field">
      <label data-slot="field-label" for="${inPopover ? "status-input" : "status-page-input"}">Status</label>
      <input
        data-slot="input"
        id="${inPopover ? "status-input" : "status-page-input"}"
        name="status"
        value="${status}"
        maxlength="${statusMaxLength}"
        placeholder="What are you working on?"
      />
      <p data-slot="field-description">Leave it empty to clear it.</p>
    </div>
    <div class="${s.actions}">
      ${
        inPopover
          ? html`<button ${part(inPopover, "close")}>Cancel</button>`
          : html`<a href="/?tab=profile" data-slot="button">Cancel</a>`
      }
      <button
        type="submit"
        data-slot="button"
        data-variant="solid"
        data-attr:aria-busy="$savingStatus ? 'true' : false"
      >
        Save
      </button>
    </div>
  </form>`
}

/** A short status in a popover. Without JS, the trigger links to a page with the same form.
 * The server closes it after a save by patching $statusOpen to false. */
function statusPopover(status: string) {
  const options = { id: "status" }
  const p = popover(options)
  return html`<r-popover
    ${hostOptions(popover, options)}
    data-on:openchange="$statusOpen = evt.detail.value"
    data-effect="$statusOpen || el.api?.close()"
  >
    <a href="/profile/status" data-enhance ${part(p, "trigger")}>Set status</a>
    <popover-content ${part(p, "content", { side: "bottom", align: "end", sideOffset: 6 })} class="${s.popover}">
      <h3 ${part(p, "title")}>Set your status</h3>
      ${statusForm(status, p)}
    </popover-content>
  </r-popover>`
}

export function statusPage(status: string) {
  return html`<div class="${s.page}">
    <div class="${s.heading}">
      <h1>Set your status</h1>
      <p>It shows under your name on your profile.</p>
    </div>
    <div class="${s.card}">${statusForm(status, null)}</div>
  </div>`
}

/** A server job whose progress streams in: the server patches $exportProgress, and data-attr
 * passes it to the progress bar's `value` option. Without JS, the form downloads the file. */
function exportCard() {
  const options = { id: "export-progress", value: 0 }
  const p = progress(options)
  return html`<form
    method="post"
    action="/export"
    class="${s.card}"
    data-on:submit__prevent="@post('/export')"
    data-indicator:exporting__root
  >
    <div class="${s.cardHeader}">
      <div>
        <h2>Your data</h2>
        <p class="${s.muted}">Download your profile, settings and activity as JSON.</p>
      </div>
      <button
        type="submit"
        data-slot="button"
        data-attr:disabled="$exporting"
        data-attr:aria-busy="$exporting ? 'true' : false"
      >
        Export data
      </button>
    </div>
    <r-progress
      ${hostOptions(progress, options)}
      data-attr:value="$exportProgress"
      data-show="$exportProgress > 0"
      style="display: none"
      class="${s.progress}"
    >
      <span ${part(p, "label")}>Preparing export</span>
      <progress-track ${part(p, "track")}
        ><progress-indicator ${part(p, "indicator")}></progress-indicator
      ></progress-track>
      <span class="${s.muted}" data-text="$exportProgress + '%'"></span>
    </r-progress>
    <p id="export-result" data-show="!$exporting"></p>
    ${storageMeter()}
  </form>`
}

/** How much of the quota your data uses. The server patches $storageKb after changes. */
function storageMeter() {
  const used = storageUsedKb()
  const options = { id: "storage", min: 0, max: storageQuotaKb, value: used }
  const m = meter({ ...options, getValueLabel: (value: number) => `${value} KB of ${storageQuotaKb} KB` })
  return html`<r-meter ${hostOptions(meter, options)} ${part(m, "root")} data-attr:value="$storageKb">
    <span ${part(m, "label")}>Storage used</span>
    <span ${part(m, "value")} data-text="$storageKb + ' KB of ${storageQuotaKb} KB'"
      >${used} KB of ${storageQuotaKb} KB</span
    >
    <meter-track ${part(m, "track")}><meter-indicator ${part(m, "indicator")}></meter-indicator></meter-track>
  </r-meter>`
}

function themeSelect(theme: Theme) {
  const options = { id: "theme", name: "theme", defaultValue: theme }
  const sel = select(options)
  return html`<div class="${s.selectField}">
    <r-select
      ${hostOptions(select, options)}
      data-on:valuechange="evt.detail.reason === 'imperative' || ($theme = evt.detail.value, @post('/preferences'))"
      data-indicator:saving-theme__root
      data-attr:aria-busy="$savingTheme ? 'true' : false"
    >
      <select-label ${part(sel, "label")}>Theme</select-label>
      <button ${part(sel, "trigger")}>
        <select-value ${part(sel, "value", { text: true })}>${themes[theme]}</select-value>
      </button>
      <select-content ${part(sel, "content")}>
        ${Object.entries(themes).map(
          ([value, label]) =>
            html`<select-item ${part(sel, "item", { value, label })}>
              ${label}<select-item-indicator ${part(sel, "item-indicator", { item: value })}></select-item-indicator>
            </select-item>`,
        )}
      </select-content>
    </r-select>
    <label data-fallback-for="r-select">
      Theme
      <select name="theme">
        ${Object.entries(themes).map(
          ([value, label]) => html`<option value="${value}" ${value === theme ? "selected" : ""}>${label}</option>`,
        )}
      </select>
    </label>
    <p class="${s.muted}">System follows your device's light or dark setting.</p>
  </div>`
}

function fontSizeSlider(size: number) {
  const options = { id: "font-size", min: fontSizes.min, max: fontSizes.max, step: 1 }
  const sl = slider({ ...options, defaultValue: size })
  // Dragging previews the size through $fontSize; letting go saves it once.
  return html`<div class="${s.selectField}">
    <span class="${s.labelRow}">
      <span data-slot="field-label" id="font-size-label">Text size</span>
      ${infoTip("tip-font-size", "About text size", "Scales all text in the app. Saved when you let go.")}
    </span>
    <div class="${s.sliderRow}">
      <r-slider
        ${hostOptions(slider, options)}
        default-value="${size}"
        data-on:valuechange="$fontSize = evt.detail.value"
        data-on:valuecommit__debounce.500ms="$fontSize = evt.detail.value; @post('/preferences/font-size')"
        data-indicator:saving-font-size__root
        data-attr:aria-busy="$savingFontSize ? 'true' : false"
      >
        <slider-control ${part(sl, "control")}>
          <slider-track ${part(sl, "track")}>
            <slider-indicator ${part(sl, "indicator")}></slider-indicator>
            <slider-thumb ${part(sl, "thumb", { index: 0 })}>
              <input ${part(sl, "thumb-input", { index: 0 })} aria-labelledby="font-size-label" />
            </slider-thumb>
          </slider-track>
        </slider-control>
      </r-slider>
      <input
        type="range"
        name="fontSize"
        min="${fontSizes.min}"
        max="${fontSizes.max}"
        step="1"
        value="${size}"
        aria-labelledby="font-size-label"
        data-fallback-for="r-slider"
      />
      <output class="${s.muted}" data-text="$fontSize + ' px'">${size} px</output>
    </div>
  </div>`
}

/** Saves on change, like the theme. Without JS, its own native radios post with the form. */
function densityControl(density: Density) {
  const options = { id: "density", name: "density", defaultValue: density }
  const sc = segmentedControl(options)
  const visibleInput = { style: undefined, "aria-hidden": undefined, tabindex: undefined }
  return html`<div class="${s.selectField}">
    <span data-slot="field-label" id="density-label">Density</span>
    <r-segmented-control
      ${hostOptions(segmentedControl, options)}
      aria-labelledby="density-label"
      data-on:valuechange="evt.detail.reason === 'imperative' || ($density = evt.detail.value, @post('/preferences/density'))"
      data-indicator:saving-density__root
      data-attr:aria-busy="$savingDensity ? 'true' : false"
    >
      <segmented-control-indicator ${part(sc, "indicator")}></segmented-control-indicator>
      ${Object.entries(densities).map(
        ([value, label]) =>
          html`<button ${part(sc, "item", { value })}>${label}</button>
            <label class="${s.segmentFallback}"
              ><input ${part(sc, "input", { value }, visibleInput)} /> ${label}</label
            >`,
      )}
    </r-segmented-control>
  </div>`
}

/** Advanced settings behind a collapsible. The number input saves when a change is committed
 * (Enter, blur, or letting go of a step button). Without JS, the panel shows and the control is a
 * native number field that posts with the form. */
function advancedSettings(minutes: number) {
  const c = collapsible({ id: "advanced" })
  const options = {
    id: "sign-out-after",
    min: signOutMinutes.min,
    max: signOutMinutes.max,
    step: signOutMinutes.step,
    largeStep: 30,
  }
  const n = numberInput({ ...options, defaultValue: minutes })
  const nativeControl = {
    type: "number",
    name: "signOutAfter",
    min: String(options.min),
    max: String(options.max),
    step: String(options.step),
  }
  return html`<r-collapsible ${hostOptions(collapsible, { id: "advanced" })} class="${s.advanced}">
    <button ${part(c, "trigger")}>Advanced</button>
    <collapsible-panel ${part(c, "panel")}>
      <div class="${s.selectField}">
        <label data-slot="field-label" for="sign-out-after-control">Sign out after (minutes)</label>
        <r-number-input
          ${hostOptions(numberInput, options)}
          default-value="${minutes}"
          data-on:valuecommit="evt.detail.reason === 'imperative' || evt.detail.value === null || ($signOutAfter = evt.detail.value, @post('/preferences/sign-out'))"
          data-indicator:saving-sign-out__root
          data-attr:aria-busy="$savingSignOut ? 'true' : false"
        >
          <number-input-group ${part(n, "group")}>
            <button ${part(n, "decrement")} aria-label="Decrease"></button>
            <input ${part(n, "control", {}, nativeControl)} aria-describedby="sign-out-after-hint" />
            <button ${part(n, "increment")} aria-label="Increase"></button>
          </number-input-group>
        </r-number-input>
        <p class="${s.muted}" id="sign-out-after-hint">
          Between ${signOutMinutes.min} and ${signOutMinutes.max}, in steps of ${signOutMinutes.step}.
        </p>
      </div>
    </collapsible-panel>
  </r-collapsible>`
}

/** Accent color. Dragging previews it; letting go (or a preset, or Enter in the field) saves it.
 * The server rejects colors too light for white button text and sets the picker back.
 * Without JS, a native color field posts with the form. */
function accentPicker(accent: string | null) {
  const value = accent ?? defaultAccent
  const options = { id: "accent", defaultValue: value, format: "hex" as const }
  const c = colorPicker(options)
  return html`<div class="${s.selectField}">
    <span data-slot="field-label" id="accent-label">Accent color</span>
    <r-color-picker
      ${hostOptions(colorPicker, options)}
      ${part(c, "root")}
      aria-labelledby="accent-label"
      data-on:valuechange="evt.detail.reason === 'imperative' || ($accent = evt.detail.value === '${defaultAccent}' ? '' : evt.detail.value)"
      data-on:valuecommit="evt.detail.reason === 'imperative' || ($accent = evt.detail.value === '${defaultAccent}' ? '' : evt.detail.value, @post('/preferences/accent'))"
      data-indicator:saving-accent__root
      data-attr:aria-busy="$savingAccent ? 'true' : false"
    >
      <div ${part(c, "area")}><div ${part(c, "area-thumb")}></div></div>
      <div ${part(c, "slider", { channel: "hue" })}><div ${part(c, "slider-thumb", { channel: "hue" })}></div></div>
      <div class="${s.colorRow}">
        <div ${part(c, "swatch")}></div>
        <input ${part(c, "input")} aria-label="Accent color value" />
      </div>
      <div ${part(c, "swatches")} aria-label="Preset colors">
        ${accentPresets.map((preset) => html`<button ${part(c, "swatch-item", { value: preset })}></button>`)}
      </div>
    </r-color-picker>
    <input
      type="color"
      name="accent"
      value="${value}"
      aria-labelledby="accent-label"
      data-fallback-for="r-color-picker"
    />
    <p class="${s.muted}">Buttons and switches use it. Pick a color dark enough for white text.</p>
  </div>`
}

function preferencesPanel() {
  return html`<form method="post" action="/preferences" class="${s.card}">
    <div class="${s.cardHeader}"><h2>Appearance</h2></div>
    ${themeSelect(state.theme)} ${fontSizeSlider(state.fontSize)} ${densityControl(state.density)}
    ${accentPicker(state.accent)} ${advancedSettings(state.signOutAfter)}
    <div class="${s.actions}" data-fallback-for="r-select">
      <button type="submit" data-slot="button" data-variant="solid">Save</button>
    </div>
  </form>`
}

function notificationRow(key: NotificationKey, checked: boolean) {
  const { label, hint } = notificationLabels[key]
  const options = { id: `notify-${key}`, name: key, defaultChecked: checked }
  const control = switchPrimitive(options)
  // The native checkbox is the no-JS control; once r-switch binds, ui-sdk hides it and keeps it in sync.
  const visibleInput = { style: undefined, "aria-hidden": undefined, tabindex: undefined }
  return html`<label class="${s.settingRow}">
    <span class="${s.settingText}">
      <span>${label}</span>
      <span class="${s.muted}">${hint}</span>
    </span>
    <r-switch
      ${hostOptions(switchPrimitive, options)}
      data-on:checkedchange="evt.detail.reason === 'imperative' || ($notifications.${key} = evt.detail.value, @post('/notifications'))"
      data-indicator:saving-notify-${key}__root
      data-attr:aria-busy="$savingNotify${key[0]!.toUpperCase() + key.slice(1)} ? 'true' : false"
    >
      <button ${part(control, "root")}><switch-thumb ${part(control, "thumb")}></switch-thumb></button>
      <input ${part(control, "input", {}, visibleInput)} />
    </r-switch>
  </label>`
}

/** Saves on change: the choice shows at once and dims while the save runs. If the server rejects
 * it, it sets the group back with an "imperative" change, which the listener doesn't save again.
 * Without JS, the native radios post with the form. */
function digestRadios() {
  const options = { id: "digest", name: "digest", defaultValue: state.digest }
  const r = radioGroup(options)
  const visibleInput = { style: undefined, "aria-hidden": undefined, tabindex: undefined }
  return html`<div class="${s.digest}">
    <span class="${s.labelRow}">
      <span data-slot="field-label" id="digest-label">Digest frequency</span>
      ${infoTip("tip-digest", "About the digest", "How often we send the digest, when it's on.")}
    </span>
    <r-radio-group
      ${hostOptions(radioGroup, options)}
      aria-labelledby="digest-label"
      class="${s.radios}"
      data-on:valuechange="evt.detail.reason === 'imperative' || ($digest = evt.detail.value, @post('/notifications/digest'))"
      data-indicator:saving-digest__root
      data-attr:aria-busy="$savingDigest ? 'true' : false"
    >
      ${Object.entries(digestFrequencies).map(
        ([value, label]) =>
          html`<label class="${s.radioRow}">
            <button ${part(r, "root", { value })}>
              <radio-indicator ${part(r, "indicator", { value })}></radio-indicator>
            </button>
            <input ${part(r, "input", { value }, visibleInput)} />
            ${label}
          </label>`,
      )}
    </r-radio-group>
  </div>`
}

function notificationsPanel() {
  const keys = Object.keys(notificationLabels) as NotificationKey[]
  return html`<form
    method="post"
    action="/notifications"
    class="${s.card}"
    data-signals__root="${JSON.stringify({ notifications: state.notifications, digest: state.digest, pauseUntil: state.pauseUntil, quietHours: state.quietHours ?? { start: "22:00", end: "07:00" } })}"
  >
    <div class="${s.cardHeader}"><h2>Email notifications</h2></div>
    ${pauseControl()} ${quietHours()}
    <div>${keys.map((key) => notificationRow(key, state.notifications[key]))}</div>
    ${digestRadios()}
    <div class="${s.actions}" data-fallback-for="r-switch">
      <button type="submit" data-slot="button" data-variant="solid">Save</button>
    </div>
  </form>`
}

const time = new Intl.DateTimeFormat("en", { timeStyle: "medium" })

export function activityList(page = 1, filter: ActivityFilter = "all") {
  const entries = activityPage(page, filter)
  if (!entries.length) {
    const empty = !state.activity.length
      ? "No activity yet."
      : filter === "sign-ins"
        ? "No sign-ins yet."
        : "No changes yet."
    return html`<ol id="activity-list" class="${s.activity}">
      <li class="${s.muted}">${empty}</li>
    </ol>`
  }
  return html`<ol id="activity-list" class="${s.activity}">
    ${entries.map(
      (entry) =>
        html`<li>
          <span>${entry.text}</span>
          <time datetime="${entry.at.toISOString()}">${time.format(entry.at)}</time>
        </li>`,
    )}
  </ol>`
}

const activityHref = (page: number, filter: ActivityFilter) =>
  `/?tab=activity${filter === "all" ? "" : `&filter=${filter}`}${page > 1 ? `&page=${page}` : ""}`

/** Page links. With JS, a page change asks the server for that page's entries and patches only the
 * list, so focus stays on the link; the range never needs an ellipsis, since activity is capped at
 * seven pages. Without JS, the links load the page. */
function activityPager(page: number, filter: ActivityFilter) {
  const pageCount = activityPageCount(filter)
  if (pageCount < 2) return ""
  const options = { id: "activity-pages", pageCount, defaultPage: page }
  const p = pagination(options)
  const step = (slot: "previous" | "next", target: number, label: string) =>
    html`<li ${part(p, "item")}>
      <a
        ${part(p, slot)}
        data-enhance
        aria-label="${label}"
        ${target >= 1 && target <= pageCount ? html`href="${activityHref(target, filter)}"` : ""}
      ></a>
    </li>`
  return html`<r-pagination
    ${hostOptions(pagination, options)}
    ${part(p, "root")}
    aria-label="Activity pages"
    data-filter="${filter}"
    data-on:pagechange="history.replaceState(null, '', '?tab=activity' + ($activityFilter === 'all' ? '' : '&filter=' + $activityFilter) + '&page=' + evt.detail.value); @get('/activity?page=' + evt.detail.value + '&filter=' + $activityFilter)"
  >
    <ul ${part(p, "list")}>
      ${step("previous", page - 1, "Previous page")}
      ${paginationRange({ page, pageCount }).map((item) =>
        typeof item === "number"
          ? html`<li ${part(p, "item")}>
              <a ${part(p, "link", { page: item })} href="${activityHref(item, filter)}" data-enhance>${item}</a>
            </li>`
          : html`<li ${part(p, "item")}><span ${part(p, "ellipsis")}>…</span></li>`,
      )}
      ${step("next", page + 1, "Next page")}
    </ul>
  </r-pagination>`
}

/** The list and its pages. The server replaces it whole when the tab opens, the filter changes or
 * history is cleared. */
export function activitySection(page: number, filter: ActivityFilter = "all") {
  return html`<div id="activity-page" class="${s.stack}">
    ${activityList(page, filter)} ${activityPager(page, filter)}
  </div>`
}

/** The filter is a single-choice toggle group in a toolbar, with a download link after it; arrow
 * keys move across all of them. Without JS, the filter is a row of links. */
function activityToolbar(filter: ActivityFilter) {
  const bar = toolbar({ id: "activity-toolbar" })
  const groupOptions = { id: "activity-filter", defaultValue: [filter] }
  const group = toggleGroup(groupOptions)
  return html`<r-toolbar
    ${hostOptions(toolbar, { id: "activity-toolbar" })}
    ${part(bar, "root")}
    aria-label="Activity"
    class="${s.toolbar}"
  >
    <r-toggle-group
      ${hostOptions(toggleGroup, groupOptions)}
      ${part(group, "group")}
      deselectable="false"
      aria-label="Show"
      data-on:valuechange="evt.detail.value.length === 0 ? evt.preventDefault() : ($activityFilter = evt.detail.value[0], history.replaceState(null, '', '?tab=activity' + ($activityFilter === 'all' ? '' : '&filter=' + $activityFilter)), @get('/activity?filter=' + $activityFilter))"
    >
      ${Object.entries(activityFilters).map(([value, label]) => {
        const t = toggle({ id: `activity-filter-${value}`, value, group: () => group.api })
        return html`<r-toggle ${hostOptions(toggle, { id: `activity-filter-${value}`, value })}
          ><button ${part(t, "root")}>${label}</button></r-toggle
        >`
      })}
    </r-toggle-group>
    <nav data-fallback-for="r-toggle-group" aria-label="Show" class="${s.filterLinks}">
      ${Object.entries(activityFilters).map(
        ([value, label]) =>
          html`<a
            href="${activityHref(1, value as ActivityFilter)}"
            data-slot="button"
            ${value === filter ? html`aria-current="page"` : ""}
            >${label}</a
          >`,
      )}
    </nav>
    <span ${part(bar, "separator")}></span>
    <a ${part(bar, "link")} href="/export/download" download>Download JSON</a>
  </r-toolbar>`
}

/** A destructive action behind a confirmation. Without JS, the trigger links to a confirm page.
 * With it, Confirm's action keeps the button pending until the server has cleared the history. */
function clearActivity() {
  const options = { id: "clear-activity" }
  const a = alertDialog(options)
  return html`<r-alert-dialog ${hostOptions(alertDialog, options)}>
    <a href="/activity/clear" data-enhance data-variant="destructive" ${part(a, "trigger")}>Clear history</a>
    <alert-dialog-backdrop ${part(a, "backdrop")}></alert-dialog-backdrop>
    <alert-dialog-content ${part(a, "content")} class="${s.dialog}">
      <h2 ${part(a, "title")}>Clear activity history?</h2>
      <p ${part(a, "description")}>This removes every entry from your activity. It can't be undone.</p>
      <div class="${s.actions}">
        <button ${part(a, "close")}>Cancel</button>
        <button
          ${part(a, "close", { value: "confirm", action: true })}
          data-variant="destructive"
          data-on:action="evt.detail.waitUntil(@post('/activity/clear'))"
        >
          Clear history
        </button>
      </div>
    </alert-dialog-content>
  </r-alert-dialog>`
}

export function clearActivityPage() {
  return html`<div class="${s.page}">
    <div class="${s.heading}">
      <h1>Clear activity history?</h1>
      <p>This removes every entry from your activity. It can't be undone.</p>
    </div>
    <form method="post" action="/activity/clear" class="${s.actions}">
      <a href="/?tab=activity" data-slot="button">Cancel</a>
      <button type="submit" data-slot="button" data-variant="destructive">Clear history</button>
    </form>
  </div>`
}

function activityPanel(selected: boolean, page: number, filter: ActivityFilter) {
  return html`<div class="${s.card}" data-signals__root="${JSON.stringify({ activityFilter: filter })}">
    <div class="${s.cardHeader}">
      <h2>Recent activity</h2>
      <span class="${s.loading}" data-show="$loadingActivity" style="display: none">Loading…</span>
      ${clearActivity()}
    </div>
    ${activityToolbar(filter)}
    ${selected ? activitySection(page, filter) : html`<div id="activity-page"><ol id="activity-list" class="${s.activity}"></ol></div>`}
  </div>`
}

export function settingsPage(tab: Tab, page = 1, filter: ActivityFilter = "all") {
  const options = { id: "settings-tabs", defaultValue: tab }
  const t = tabsPrimitive(options)
  const panel = (value: Tab, content: ReturnType<typeof html>) =>
    html`<tabs-panel ${part(t, "panel", { value })} class="${s.panel}">${content}</tabs-panel>`
  return html`<div class="${s.page}">
    <div class="${s.heading}">
      <h1>Settings</h1>
      <p>Each section works without JavaScript, and saves in place when it's on.</p>
    </div>
    <r-tabs
      ${hostOptions(tabsPrimitive, options)}
      data-on:valuechange="history.replaceState(null, '', '?tab=' + evt.detail.value); evt.detail.value === 'activity' && @get('/activity?filter=' + $activityFilter)"
      data-indicator:loading-activity__root
    >
      <tabs-list ${part(t, "list")} aria-label="Settings">
        ${Object.entries(tabs).map(
          ([value, label]) => html`<a href="/?tab=${value}" data-enhance ${part(t, "tab", { value })}>${label}</a>`,
        )}
        <tabs-indicator ${part(t, "indicator")}></tabs-indicator>
      </tabs-list>
      ${panel("profile", profilePanel())} ${panel("preferences", preferencesPanel())}
      ${panel("notifications", notificationsPanel())}
      ${panel("activity", activityPanel(tab === "activity", page, filter))}
    </r-tabs>
  </div>`
}
