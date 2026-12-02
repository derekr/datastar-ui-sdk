import { timeInput } from "@ui-sdk/core/time-input"
import { partState } from "@ui-sdk/core/renderer"
import { html } from "hono/html"
import { state } from "../state.ts"
import { hostOptions, part } from "../ui/ssr.ts"
import s from "./quiet.module.css"

const locale = "en-US"

/** One time of day. Segments are rendered here from the root's state; the client binds each to
 * the same segment by key. Without JS, a native time field posts with the form. */
function timeField(id: string, name: string, label: string, value: string) {
  const options = { id, locale, defaultValue: value }
  const t = timeInput(options)
  const { segments } = partState(t.part("root")) as { segments: { key: string; editable: boolean; text: string }[] }
  return html`<div class="${s.field}">
    <span data-slot="field-label" id="${id}-label">${label}</span>
    <r-time-input
      ${hostOptions(timeInput, options)}
      ${part(t, "root")}
      aria-labelledby="${id}-label"
      data-on:valuechange__debounce.600ms="evt.detail.reason === 'imperative' || evt.detail.value === null || ($quietHours.${name} = evt.detail.value, @post('/notifications/quiet'))"
      data-indicator:saving-quiet__root
      data-attr:aria-busy="$savingQuiet ? 'true' : false"
    >
      ${segments.map((segment) =>
        segment.editable
          ? html`<input ${part(t, "segment", { segment })} data-ui-key="${segment.key}" />`
          : html`<span ${part(t, "segment", { segment })} data-ui-key="${segment.key}">${segment.text}</span>`,
      )}
    </r-time-input>
    <input
      type="time"
      name="quiet${name[0]!.toUpperCase()}${name.slice(1)}"
      value="${value}"
      aria-labelledby="${id}-label"
      data-fallback-for="r-time-input"
    />
  </div>`
}

/** Quiet hours: no email between two times. Each time saves once it's complete. */
export function quietHours() {
  const { start, end } = state.quietHours ?? { start: "22:00", end: "07:00" }
  return html`<fieldset class="${s.quiet}">
    <legend data-slot="field-label">Quiet hours</legend>
    <div class="${s.row}">
      ${timeField("quiet-start", "start", "From", start)} ${timeField("quiet-end", "end", "To", end)}
    </div>
    <p class="${s.muted}">We hold email sent between these times until they end.</p>
  </fieldset>`
}
