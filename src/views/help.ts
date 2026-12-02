import { accordion } from "@ui-sdk/core/accordion"
import { drawer } from "@ui-sdk/core/drawer"
import { html } from "hono/html"
import { hostOptions, part } from "../ui/ssr.ts"
import s from "./help.module.css"

const questions = [
  {
    value: "saving",
    question: "When do my changes save?",
    answer:
      "Switches, the theme, density and the digest save as soon as you change them. Text size saves when you let go of the slider. The profile form saves when you press Save.",
  },
  {
    value: "no-js",
    question: "Does this page work without JavaScript?",
    answer: "Yes. Every setting is a plain form underneath, and saves with a Save button when scripts are off.",
  },
  {
    value: "export",
    question: "What does an export include?",
    answer: "Your profile, every setting on this page and your activity history, as one JSON file.",
  },
  {
    value: "sign-out",
    question: "Why was I signed out?",
    answer: "After a stretch without activity, we sign you out. Change how long under Preferences, in Advanced.",
  },
]

/** Questions as an accordion; several can be open. Without JS, every answer shows. */
export function faq(id: string) {
  const options = { id, multiple: true }
  const a = accordion(options)
  return html`<r-accordion ${hostOptions(accordion, options)} class="${s.faq}">
    ${questions.map(
      ({ value, question, answer }) =>
        html`<accordion-item ${part(a, "item", { value })}>
          <h3 ${part(a, "header", { value })} class="${s.question}">
            <button ${part(a, "trigger", { value })}>${question}</button>
          </h3>
          <accordion-panel ${part(a, "panel", { value })}><p class="${s.answer}">${answer}</p></accordion-panel>
        </accordion-item>`,
    )}
  </r-accordion>`
}

/** Help in a side drawer. Without JS, the trigger is a link to the /help page. */
export function helpDrawer() {
  const options = { id: "help", side: "right" as const }
  const d = drawer(options)
  return html`<r-drawer ${hostOptions(drawer, options)}>
    <a href="/help" data-enhance ${part(d, "trigger")}>Help</a>
    <drawer-backdrop ${part(d, "backdrop")}></drawer-backdrop>
    <drawer-viewport ${part(d, "viewport")}>
      <drawer-content ${part(d, "content")} class="${s.drawer}">
        <h2 ${part(d, "title")}>Help</h2>
        <p ${part(d, "description")}>Answers to common questions about your settings.</p>
        ${faq("help-faq")}
        <div class="${s.actions}"><button ${part(d, "close")}>Done</button></div>
      </drawer-content>
    </drawer-viewport>
  </r-drawer>`
}

export function helpPage() {
  return html`<div class="${s.page}">
    <h1>Help</h1>
    <p>Answers to common questions about your settings.</p>
    ${faq("faq")}
    <p><a href="/">Back to settings</a></p>
  </div>`
}
