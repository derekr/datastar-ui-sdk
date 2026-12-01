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

type State = {
  profile: Profile
  theme: Theme
  fontSize: number
  density: Density
  signOutAfter: number
  status: string
  digest: DigestFrequency
  notifications: Record<NotificationKey, boolean>
  activity: { at: Date; text: string }[]
}

function initialState(): State {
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
    digest: "weekly",
    notifications: {
      updates: true,
      security: true,
      digest: false,
      marketing: false,
    },
    activity: [{ at: new Date(), text: "Account created" }],
  }
}

export const state: State = initialState()

/** Puts every setting back to its starting value. Only the test server exposes it. */
export function resetState() {
  Object.assign(state, initialState())
}

export function logActivity(text: string) {
  state.activity.unshift({ at: new Date(), text })
  state.activity.length = Math.min(state.activity.length, 20)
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) errors.email = "Enter a valid email."
  if (profile.bio.length > 160) errors.bio = "Keep it under 160 characters."
  return { profile, errors }
}

export function parseFontSize(value: unknown) {
  const size = Math.round(Number(value))
  return Number.isFinite(size) && size >= fontSizes.min && size <= fontSizes.max ? size : undefined
}
