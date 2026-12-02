import { AsyncLocalStorage } from "node:async_hooks"
import { emailMaxLength } from "./limits.ts"

export type Theme = "system" | "light" | "dark"
export const themes: Record<Theme, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
}

export type NotificationKey = "updates" | "security" | "digest" | "marketing"
export const notificationLabels: Record<NotificationKey, { label: string; hint: string }> = {
  updates: { label: "Product updates", hint: "New features and improvements." },
  security: { label: "Security alerts", hint: "Sign-ins from new devices." },
  digest: { label: "Weekly digest", hint: "A summary of your week, every Monday." },
  marketing: { label: "Offers", hint: "Discounts and events. Rarely." },
}

export const interests = {
  accessibility: "Accessibility",
  "api-design": "API design",
  css: "CSS",
  databases: "Databases",
  "design-systems": "Design systems",
  devops: "DevOps",
  hypermedia: "Hypermedia",
  performance: "Performance",
  security: "Security",
  testing: "Testing",
  typescript: "TypeScript",
  "web-components": "Web components",
} as const
export type Interest = keyof typeof interests

export function isInterest(value: unknown): value is Interest {
  return typeof value === "string" && value in interests
}

export const digestFrequencies = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" } as const
export type DigestFrequency = keyof typeof digestFrequencies

export function isDigestFrequency(value: unknown): value is DigestFrequency {
  return typeof value === "string" && value in digestFrequencies
}

export type Profile = { name: string; email: string; bio: string; interests: Interest[]; showEmail: boolean }

export const fontSizes = { min: 12, max: 18, default: 14 }

export const densities = { compact: "Compact", comfortable: "Comfortable", spacious: "Spacious" } as const
export type Density = keyof typeof densities

export function isDensity(value: unknown): value is Density {
  return typeof value === "string" && value in densities
}

export const signOutMinutes = { min: 5, max: 240, step: 5, default: 30 }

export function parseSignOutAfter(value: unknown) {
  if (value === null || value === "" || typeof value === "boolean") return undefined
  const minutes = Number(value)
  const { min, max, step } = signOutMinutes
  return Number.isInteger(minutes) && minutes >= min && minutes <= max && minutes % step === 0 ? minutes : undefined
}

export const statusMaxLength = 80

export function parseTime(value: unknown) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return undefined
  return value
}

export const defaultAccent = "#18181b"
export const accentPresets = ["#18181b", "#4f46e5", "#2563eb", "#0f766e", "#15803d", "#b45309", "#be123c", "#7e22ce"]

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** An accent white button text stays readable on (4.5:1), as lowercase hex; null for the default. */
export function parseAccent(value: unknown): string | null | undefined {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) return undefined
  const hex = value.toLowerCase()
  if (hex === defaultAccent) return null
  return 1.05 / (luminance(hex) + 0.05) >= 4.5 ? hex : undefined
}

export type State = {
  profile: Profile
  theme: Theme
  fontSize: number
  density: Density
  signOutAfter: number
  status: string
  photo: string | null
  password: string
  twoFactor: boolean
  pauseUntil: string | null
  accent: string | null
  quietHours: { start: string; end: string } | null
  digest: DigestFrequency
  notifications: Record<NotificationKey, boolean>
  activity: { at: Date; text: string }[]
}

export const demoPassword = "lovelace1843"
export const demoCode = "123456"

const history = [
  "Signed in on Firefox, macOS",
  "Theme set to System",
  "Digest set to weekly",
  "Weekly digest off",
  "Text size set to 14 px",
  "Signed in on Safari, iOS",
  "Updated profile",
  "Security alerts on",
  "Product updates on",
  "Signed in on Chrome, Windows",
  "Updated profile",
  "Account created",
]

function seededActivity() {
  const now = Date.now()
  return history.map((text, i) => ({ at: new Date(now - (i + 1) * 47 * 60_000), text }))
}

export const activityPageSize = 5
const activityLimit = activityPageSize * 7

export const activityFilters = { all: "All", "sign-ins": "Sign-ins", changes: "Changes" } as const
export type ActivityFilter = keyof typeof activityFilters

export function isActivityFilter(value: unknown): value is ActivityFilter {
  return typeof value === "string" && value in activityFilters
}

function filtered(filter: ActivityFilter) {
  if (filter === "all") return state.activity
  const signIn = (text: string) => text.startsWith("Signed in")
  return state.activity.filter((entry) => signIn(entry.text) === (filter === "sign-ins"))
}

export function activityPageCount(filter: ActivityFilter = "all") {
  return Math.max(1, Math.ceil(filtered(filter).length / activityPageSize))
}

export function activityPage(page: number, filter: ActivityFilter = "all") {
  const start = (page - 1) * activityPageSize
  return filtered(filter).slice(start, start + activityPageSize)
}

export function parsePage(value: unknown, filter: ActivityFilter = "all") {
  const page = Math.trunc(Number(value))
  return Number.isFinite(page) && page >= 1 ? Math.min(page, activityPageCount(filter)) : 1
}

export const storageQuotaKb = 16

export const photoTypes = "image/png,image/jpeg,image/webp,image/gif"

/** The image type its first bytes show, if it's one we accept. The browser's claimed type isn't trusted. */
export function sniffImage(bytes: Uint8Array) {
  const starts = (...values: number[]) => values.every((value, i) => bytes[i] === value)
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png"
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg"
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif"
  if (starts(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp"
  return undefined
}

export function exportFile() {
  const { password, ...rest } = state
  return JSON.stringify({ exportedAt: new Date().toISOString(), ...rest }, null, 2)
}

export function storageUsedKb() {
  return Math.round((Buffer.byteLength(exportFile()) / 1024) * 10) / 10
}

/** Today in the server's time zone, as an ISO date. */
export function today() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export function maxPauseDate() {
  const date = new Date(`${today()}T00:00:00Z`)
  date.setUTCFullYear(date.getUTCFullYear() + 1)
  return date.toISOString().slice(0, 10)
}

export function parsePauseUntil(value: unknown): string | null | undefined {
  const date = [value].flat()[0]
  if (date === undefined || date === null || date === "") return null
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return undefined
  return date >= today() && date <= maxPauseDate() ? date : undefined
}

export function initialState(): State {
  return {
    profile: {
      name: "Ada Lovelace",
      email: "ada@example.com",
      bio: "Writes programs for engines that don't exist yet.",
      interests: ["hypermedia", "web-components"],
      showEmail: true,
    },
    theme: "system",
    fontSize: fontSizes.default,
    density: "comfortable",
    signOutAfter: signOutMinutes.default,
    status: "",
    photo: "/public/avatar.svg",
    password: demoPassword,
    twoFactor: false,
    pauseUntil: null,
    accent: null,
    quietHours: { start: "22:00", end: "07:00" },
    digest: "weekly",
    notifications: {
      updates: true,
      security: true,
      digest: false,
      marketing: false,
    },
    activity: seededActivity(),
  }
}

const current = new AsyncLocalStorage<State>()

function active() {
  const found = current.getStore()
  if (!found) throw new Error("`state` is only available while handling a request (see src/session.ts)")
  return found
}

/**
 * The visitor's state for the current request. Each visitor has their own copy, loaded and saved
 * by the session middleware in `src/session.ts`; this proxy forwards to it, so code reads and
 * writes `state` as a plain object.
 */
export const state: State = new Proxy({} as State, {
  get: (_, key) => Reflect.get(active(), key),
  set: (_, key, value) => Reflect.set(active(), key, value),
  has: (_, key) => Reflect.has(active(), key),
  ownKeys: () => Reflect.ownKeys(active()),
  getOwnPropertyDescriptor: (_, key) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(active(), key)
    // The proxy's target is empty, so every property it reports has to be configurable.
    return descriptor && { ...descriptor, configurable: true }
  },
})

/** Runs `fn` with `value` as `state`. */
export function withState<T>(value: State, fn: () => T) {
  return current.run(value, fn)
}

export function logActivity(text: string) {
  state.activity.unshift({ at: new Date(), text })
  state.activity.length = Math.min(state.activity.length, activityLimit)
}

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && value in themes
}

export function isNotificationKey(value: unknown): value is NotificationKey {
  return typeof value === "string" && value in notificationLabels
}

export function validateProfile(input: Record<string, unknown>) {
  const picked = [input.interests ?? []].flat()
  const profile: Profile = {
    name: String(input.name ?? "").trim(),
    email: String(input.email ?? "").trim(),
    bio: String(input.bio ?? "").trim(),
    interests: [...new Set(picked.filter(isInterest))],
    showEmail: "showEmail" in input,
  }
  const errors: Partial<Record<keyof Profile, string>> = {}
  if (profile.interests.length > 5) errors.interests = "Pick up to 5 interests."
  if (!profile.name) errors.name = "Enter your name."
  if (profile.name.length > 60) errors.name = "Keep it under 60 characters."
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email) || profile.email.length > emailMaxLength) {
    errors.email = "Enter a valid email."
  }
  if (profile.bio.length > 160) errors.bio = "Keep it under 160 characters."
  return { profile, errors }
}

export function parseFontSize(value: unknown) {
  const size = Math.round(Number(value))
  return Number.isFinite(size) && size >= fontSizes.min && size <= fontSizes.max ? size : undefined
}
