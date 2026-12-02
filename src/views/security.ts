import { otpInput } from "@ui-sdk/core/otp-input"
import { passwordInput } from "@ui-sdk/core/password-input"
import { html } from "hono/html"
import { demoCode, demoPassword, state } from "../state.ts"
import { hostOptions, part } from "../ui/ssr.ts"
import s from "./security.module.css"

/** A password field with a show/hide toggle. Without JS, a plain password field. */
function passwordField(id: string, name: string, label: string, autoComplete: string, hint?: string) {
  const options = { id, name, autoComplete, required: true }
  const p = passwordInput(options)
  return html`<div data-slot="field">
    <label data-slot="field-label" for="${id}-control">${label}</label>
    <r-password-input ${hostOptions(passwordInput, options)} ${part(p, "root")}>
      <input ${part(p, "control")} ${hint ? html`aria-describedby="${id}-hint"` : ""} />
      <button ${part(p, "toggle")} aria-label="Show password"></button>
    </r-password-input>
    ${hint ? html`<p data-slot="field-description" id="${id}-hint">${hint}</p>` : ""}
  </div>`
}

function passwordForm() {
  return html`<form
    id="password-form"
    method="post"
    action="/password"
    class="${s.form}"
    data-on:submit__prevent="@post('/password', {contentType: 'form'})"
    data-indicator:saving-password__root
  >
    <h3>Change password</h3>
    ${passwordField("current-password", "currentPassword", "Current password", "current-password", `This demo's password is ${demoPassword}.`)}
    ${passwordField("new-password", "newPassword", "New password", "new-password", "At least 10 characters.")}
    <div class="${s.actions}">
      <button
        type="submit"
        data-slot="button"
        data-variant="solid"
        data-attr:aria-busy="$savingPassword ? 'true' : false"
      >
        Change password
      </button>
    </div>
  </form>`
}

/** Two-factor setup. A complete code submits the form. Without JS, the code is a plain text field. */
export function twoFactorSection() {
  if (state.twoFactor) {
    return html`<section id="two-factor" class="${s.form}">
      <h3>Two-factor authentication</h3>
      <p class="${s.muted}">
        <strong class="${s.on}">On.</strong> Sign-ins ask for a code from your authenticator app.
      </p>
      <form
        method="post"
        action="/two-factor/off"
        data-on:submit__prevent="@post('/two-factor/off')"
        class="${s.actions}"
      >
        <button type="submit" data-slot="button">Turn off</button>
      </form>
    </section>`
  }
  const options = { id: "two-factor-otp", name: "code", maxLength: 6, required: true }
  const o = otpInput(options)
  const slots = (from: number) => [0, 1, 2].map((i) => html`<span ${part(o, "slot", { index: from + i })}></span>`)
  // Last, so the transparent input lies over the slots and takes clicks; visible until ui-sdk binds.
  const visibleControl = { style: undefined, id: "two-factor-code" }
  return html`<section id="two-factor" class="${s.form}">
    <h3>Two-factor authentication</h3>
    <p class="${s.muted}">
      Off. Enter the 6-digit code from your authenticator app to turn it on. This demo's code is ${demoCode}.
    </p>
    <form
      method="post"
      action="/two-factor"
      class="${s.otpRow}"
      data-on:submit__prevent="@post('/two-factor', {contentType: 'form'})"
      data-indicator:verifying-code__root
    >
      <label data-slot="field-label" for="two-factor-code" class="${s.visuallyHidden}">Authentication code</label>
      <r-otp-input
        ${hostOptions(otpInput, options)}
        ${part(o, "root")}
        data-on:valuecommit="evt.detail.value.length === 6 && el.closest('form').requestSubmit()"
        data-attr:aria-busy="$verifyingCode ? 'true' : false"
      >
        <div ${part(o, "group")}>${slots(0)}</div>
        <span ${part(o, "separator")}></span>
        <div ${part(o, "group")}>${slots(3)}</div>
        <input ${part(o, "control", {}, visibleControl)} />
      </r-otp-input>
      <button type="submit" data-slot="button" data-attr:aria-busy="$verifyingCode ? 'true' : false">Verify</button>
    </form>
  </section>`
}

export function securityCard() {
  return html`<div class="${s.card}">
    <div><h2>Security</h2></div>
    ${passwordForm()} ${twoFactorSection()}
  </div>`
}
