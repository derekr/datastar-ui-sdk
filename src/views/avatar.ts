import { avatar } from "@ui-sdk/core/avatar"
import { html } from "hono/html"
import { hostOptions, part } from "../ui/ssr.ts"
import s from "./avatar.module.css"

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("")
}

/** The photo, with initials until it loads or if it fails. Without JS, the initials. */
export function userAvatar(id: string, name: string, photo: string | null, size: "small" | "large" = "small") {
  const a = avatar({ id })
  return html`<r-avatar ${hostOptions(avatar, { id })} ${part(a, "root")} class="${s[size]}" aria-hidden="true">
    ${photo ? html`<img ${part(a, "image")} src="${photo}" alt="" />` : ""}
    <span ${part(a, "fallback")}><span id="${id}-initials">${initials(name)}</span></span>
  </r-avatar>`
}
