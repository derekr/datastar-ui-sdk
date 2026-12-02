import { monthGrid } from "@ui-sdk/core/date"
import { datePicker } from "@ui-sdk/core/date-picker"
import { html } from "hono/html"
import { maxPauseDate, state, today } from "../state.ts"
import { hostOptions, part } from "../ui/ssr.ts"
import s from "./pause.module.css"

const weekStartsOn = 0
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" })
const weekdayName = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" })
const longDate = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export function pauseStatus(date: string | null) {
  return html`<p id="pause-status" class="${s.status}">
    ${date ? html`Email is paused until <strong>${longDate.format(utc(date))}</strong>.` : "Email isn't paused."}
  </p>`
}

/** Pick a date to pause email until; it saves on change. The month's weeks are rendered here, and
 * public/components.js renders them again from the <template> when the month changes.
 * Without JS, a native date field posts with the form. */
export function pauseControl() {
  const value = state.pauseUntil
  const month = (value ?? today()).slice(0, 7)
  const options = {
    id: "pause-until",
    min: today(),
    max: maxPauseDate(),
    today: today(),
    weekStartsOn,
    defaultMonth: month,
    defaultValue: value ?? undefined,
  }
  const d = datePicker(options)
  const weeks = monthGrid(`${month}-01`, { weekStartsOn, fixedWeeks: false })
  return html`<div class="${s.pause}">
    <label data-slot="field-label" for="pause-until-input">Pause all email until</label>
    <r-date-picker
      ${hostOptions(datePicker, options)}
      ${part(d, "root")}
      data-on:valuechange="evt.detail.reason === 'imperative' || ($pauseUntil = evt.detail.value, @post('/notifications/pause'))"
      data-indicator:saving-pause__root
      data-attr:aria-busy="$savingPause ? 'true' : false"
    >
      <div class="${s.row}">
        <input ${part(d, "input")} id="pause-until-input" />
        <button ${part(d, "clear")} aria-label="Clear date"></button>
        <button ${part(d, "trigger")}></button>
      </div>
      <span ${part(d, "hint")}>mm/dd/yyyy</span>
      <date-picker-content ${part(d, "content", { align: "start", sideOffset: 6 })}>
        <button ${part(d, "previous")}></button>
        <h3 ${part(d, "heading")}>${monthName.format(utc(`${month}-01`))}</h3>
        <button ${part(d, "next")}></button>
        <calendar-grid ${part(d, "grid", { offset: 0 })}>
          <calendar-weekdays ${part(d, "weekdays")}>
            ${weeks[0]!.map((date, index) => html`<calendar-weekday ${part(d, "weekday", { index })}>${weekdayName.format(utc(date)).slice(0, 2)}</calendar-weekday>`)}
          </calendar-weekdays>
          <calendar-weeks data-weeks>
            ${weeks.map(
              (week) =>
                html`<calendar-week ${part(d, "week")}>
                  ${week.map((date) => html`<calendar-day ${part(d, "day", { value: date, offset: 0 })}>${Number(date.slice(8))}</calendar-day>`)}
                </calendar-week>`,
            )}
          </calendar-weeks>
        </calendar-grid>
        <template data-day><calendar-day data-ui-part="day"></calendar-day></template>
      </date-picker-content>
    </r-date-picker>
    <input
      type="date"
      name="pauseUntil"
      min="${today()}"
      max="${maxPauseDate()}"
      value="${value ?? ""}"
      aria-label="Pause all email until"
      data-fallback-for="r-date-picker"
    />
    ${pauseStatus(value)}
  </div>`
}
