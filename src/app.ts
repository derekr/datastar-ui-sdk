import { ServerSentEventGenerator as SSE } from "@starfederation/datastar-sdk/web"
import { Hono, type Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { stylesheet } from "./css-modules/registry.ts"
import {
  bodyMaxBytes,
  clientIp,
  passwordMaxLength,
  photoBodyMaxBytes,
  photoDrainMaxBytes,
  photoMaxBytes,
  rateLimits,
  resetRateLimits,
  searchMaxLength,
  sessionMaxAgeMs,
} from "./limits.ts"
import { loadPhoto, removePhoto, resetSessions, savePhoto, session, sessionId, sweepSessions } from "./session.ts"
import {
  demoCode,
  densities,
  exportFile,
  parseAccent,
  defaultAccent,
  isActivityFilter,
  type ActivityFilter,
  sniffImage,
  parsePage,
  parseTime,
  parsePauseUntil,
  storageUsedKb,
  digestFrequencies,
  isDensity,
  isDigestFrequency,
  isNotificationKey,
  isTheme,
  logActivity,
  notificationLabels,
  parseFontSize,
  parseSignOutAfter,
  signOutMinutes,
  statusMaxLength,
  state,
  themes,
  validateProfile,
  type NotificationKey,
} from "./state.ts"
import { html } from "hono/html"
import { accountCardBody, commandList, commands, searchCommands, searchPage } from "./views/chrome.ts"
import { flash, layout } from "./views/layout.ts"
import { initials, userAvatar } from "./views/avatar.ts"
import { photoCard } from "./views/photo.ts"
import { helpPage } from "./views/help.ts"
import { pauseStatus } from "./views/pause.ts"
import { twoFactorSection } from "./views/security.ts"
import {
  activityList,
  activitySection,
  clearActivityPage,
  editProfilePage,
  isTab,
  profileCard,
  settingsPage,
  statusPage,
  type Tab,
} from "./views/settings.ts"

export const app = new Hono()

if (process.env.APP_TEST === "1") {
  app.post("/__test/reset", (c) => {
    resetSessions()
    resetRateLimits()
    return c.body(null, 204)
  })
  // `?age=0` sweeps every session; the default is the real age.
  app.post("/__test/sweep", async (c) => {
    const age = c.req.query("age")
    return c.json(await sweepSessions(age === undefined ? sessionMaxAgeMs : Number(age)))
  })
}

app.get("/styles.css", (c) => {
  const { css, version } = stylesheet()
  c.header("Cache-Control", c.req.query("v") === version ? "public, max-age=31536000, immutable" : "no-cache")
  return c.body(css, 200, { "Content-Type": "text/css; charset=utf-8" })
})

const isDatastar = (c: Context) => c.req.header("datastar-request") === "true"
const isWrite = (c: Context) => c.req.method !== "GET" && c.req.method !== "HEAD"
// Static files need no limits or session (on Netlify the CDN serves them).
const isStatic = (c: Context) => c.req.path.startsWith("/public/")

/** A rate-limited request. Datastar gets a toast; the request did nothing, so a reload shows what's saved. */
function tooManyRequests(c: Context, retryAfter: number) {
  const message = "Too many requests. Wait a few seconds, then try again."
  const response = isDatastar(c)
    ? SSE.stream((sse) => void appendFlash(sse, message, "error"))
    : new Response(message, { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8" } })
  response.headers.set("Retry-After", String(retryAfter))
  return response
}

app.use("*", async (c, next) => {
  if (isStatic(c)) return next()
  let wait = rateLimits.requestsPerIp.take(clientIp(c))
  const id = isWrite(c) ? sessionId(c) : undefined
  if (!wait && id) wait = rateLimits.writesPerSession.take(id)
  return wait ? tooManyRequests(c, wait) : next()
})

// Bodies are refused before they're read, from Content-Length or while streaming.
const limitBody = bodyLimit({
  maxSize: bodyMaxBytes,
  onError: (c) => c.text("Request body too large", 413),
})
/** Reads and discards a request body, up to `max` bytes. False if it was longer. */
async function drain(request: Request, max: number) {
  if (!request.body || request.body.locked) return true
  let read = 0
  for await (const chunk of request.body) {
    read += (chunk as Uint8Array).byteLength
    if (read > max) return false
  }
  return true
}

const limitPhotoBody = bodyLimit({
  maxSize: photoBodyMaxBytes,
  onError: async (c) =>
    !(await drain(c.req.raw, photoDrainMaxBytes))
      ? c.text("Request body too large", 413)
      : isDatastar(c)
        ? SSE.stream((sse) => void appendFlash(sse, errorMessages["big-photo"], "error"))
        : redirectWithError(c, "profile", "big-photo"),
})
app.use("*", (c, next) => {
  if (isStatic(c) || !isWrite(c)) return next()
  return (c.req.path === "/profile/photo" ? limitPhotoBody : limitBody)(c, next)
})

const withSession = session({
  admitNewSession: (c) => {
    const wait = rateLimits.newSessionsPerIp.take(clientIp(c))
    return wait ? tooManyRequests(c, wait) : undefined
  },
})
app.use("*", (c, next) => (isStatic(c) ? next() : withSession(c, next)))

const filterOf = (c: Context): ActivityFilter => {
  const filter = c.req.query("filter")
  return isActivityFilter(filter) ? filter : "all"
}

/** Sets a control to a saved value without saving it again: listeners skip "imperative" changes. */
const setQuietly = (id: string, method: "setValue" | "setChecked", value: unknown) =>
  `document.getElementById(${JSON.stringify(id)})?.api.${method}(${JSON.stringify(value)}, { reason: 'imperative' })`

const flashes = {
  profile: "Profile saved",
  status: "Status updated",
  preferences: "Preferences saved",
  notifications: "Notifications saved",
  "activity-cleared": "Activity history cleared",
  "signed-out": "Signed out (this demo keeps you signed in)",
  password: "Password changed",
  "two-factor-on": "Two-factor authentication on",
  "two-factor-off": "Two-factor authentication off",
  photo: "Photo updated",
  "photo-removed": "Photo removed",
} as const
type FlashKey = keyof typeof flashes

const errorMessages = {
  "wrong-password": "Your current password isn't right",
  "short-password": "Use at least 10 characters",
  "same-password": "Pick a password you haven't used",
  "wrong-code": "That code isn't right",
  "bad-date": "Pick a date in the next year",
  "bad-photo": "Choose a PNG, JPEG, WebP or GIF image",
  "big-photo": `Choose an image up to ${photoMaxBytes / 1024} KB`,
  "long-password": `Use at most ${passwordMaxLength} characters`,
} as const
type ErrorKey = keyof typeof errorMessages

function redirectWithError(c: Context, tab: Tab, key: ErrorKey) {
  return c.redirect(`/?tab=${tab}&error=${key}`, 303)
}

const appendFlash = (sse: SSE, message: string, type?: "success" | "error" | "info") =>
  sse.patchElements(String(flash(message, type)), { selector: "#flashes", mode: "append" })

const patchStorage = (sse: SSE) => sse.patchSignals(JSON.stringify({ storageKb: storageUsedKb() }))

function redirectWithFlash(c: Context, tab: Tab, key: FlashKey) {
  return c.redirect(`/?tab=${tab}&flash=${key}`, 303)
}

app.get("/", (c) => {
  const tab = c.req.query("tab")
  const flashKey = c.req.query("flash")
  const errorKey = c.req.query("error")
  return c.html(
    layout(
      {
        title: "Settings",
        theme: state.theme,
        signals: { editOpen: false, statusOpen: false },
        flash:
          flashKey && flashKey in flashes
            ? flash(flashes[flashKey as FlashKey])
            : errorKey && errorKey in errorMessages
              ? flash(errorMessages[errorKey as ErrorKey], "error")
              : "",
      },
      settingsPage(isTab(tab) ? tab : "profile", parsePage(c.req.query("page"), filterOf(c)), filterOf(c)),
    ),
  )
})

app.get("/profile/edit", (c) =>
  c.html(layout({ title: "Edit profile", theme: state.theme }, editProfilePage(state.profile))),
)

app.post("/profile", async (c) => {
  const { profile, errors } = validateProfile(await c.req.parseBody({ all: true }))
  const valid = Object.keys(errors).length === 0

  if (!isDatastar(c)) {
    if (!valid) {
      return c.html(layout({ title: "Edit profile", theme: state.theme }, editProfilePage(profile, errors)), 422)
    }
    state.profile = profile
    logActivity("Updated profile")
    return redirectWithFlash(c, "profile", "profile")
  }

  return SSE.stream(async (sse) => {
    if (!valid) {
      for (const message of Object.values(errors)) {
        sse.patchElements(String(flash(message, "error")), { selector: "#flashes", mode: "append" })
      }
      return
    }
    state.profile = profile
    logActivity("Updated profile")
    sse.patchElements(String(await profileCard(profile)))
    for (const id of ["profile-avatar-initials", "account-avatar-initials"]) {
      sse.patchElements(`<span id="${id}">${initials(profile.name)}</span>`)
    }
    sse.patchElements(String(await accountCardBody()))
    sse.patchElements(String(html`<span id="account-name">${profile.name}</span>`))
    patchStorage(sse)
    sse.patchSignals(JSON.stringify({ editOpen: false }))
    sse.patchElements(String(flash(flashes.profile)), { selector: "#flashes", mode: "append" })
  })
})

app.post("/preferences", async (c) => {
  if (!isDatastar(c)) {
    const body = await c.req.parseBody()
    const { theme, fontSize, density, signOutAfter } = body
    if (isTheme(theme)) state.theme = theme
    state.fontSize = parseFontSize(fontSize) ?? state.fontSize
    if (isDensity(density)) state.density = density
    const accent = parseAccent(body.accent)
    if (accent !== undefined) state.accent = accent
    state.signOutAfter = parseSignOutAfter(signOutAfter) ?? state.signOutAfter
    logActivity(
      `Appearance set to ${themes[state.theme]}, ${state.fontSize} px, ${densities[state.density].toLowerCase()}`,
    )
    return redirectWithFlash(c, "preferences", "preferences")
  }
  const read = await SSE.readSignals(c.req.raw)
  const theme = read.success ? read.signals.theme : undefined
  return SSE.stream(async (sse) => {
    if (!isTheme(theme)) {
      sse.patchSignals(JSON.stringify({ theme: state.theme }))
      sse.executeScript(setQuietly("theme", "setValue", state.theme))
      sse.patchElements(String(flash("Unknown theme", "error")), { selector: "#flashes", mode: "append" })
      return
    }
    state.theme = theme
    logActivity(`Theme set to ${themes[theme]}`)
    sse.patchElements(String(flash(`Theme set to ${themes[theme]}`)), { selector: "#flashes", mode: "append" })
  })
})

app.post("/preferences/font-size", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const size = parseFontSize(read.success ? read.signals.fontSize : undefined)
  return SSE.stream(async (sse) => {
    if (size === undefined) {
      sse.patchSignals(JSON.stringify({ fontSize: state.fontSize }))
      sse.executeScript(setQuietly("font-size", "setValue", state.fontSize))
      sse.patchElements(String(flash("Pick a size between 12 and 18 px", "error")), {
        selector: "#flashes",
        mode: "append",
      })
      return
    }
    state.fontSize = size
    logActivity(`Text size set to ${size} px`)
    sse.patchElements(String(flash(`Text size set to ${size} px`)), { selector: "#flashes", mode: "append" })
  })
})

app.post("/preferences/density", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const density = read.success ? read.signals.density : undefined
  return SSE.stream(async (sse) => {
    if (!isDensity(density)) {
      sse.patchSignals(JSON.stringify({ density: state.density }))
      sse.executeScript(setQuietly("density", "setValue", state.density))
      sse.patchElements(String(flash("Pick compact, comfortable or spacious", "error")), {
        selector: "#flashes",
        mode: "append",
      })
      return
    }
    state.density = density
    logActivity(`Density set to ${densities[density].toLowerCase()}`)
    sse.patchElements(String(flash(`Density set to ${densities[density].toLowerCase()}`)), {
      selector: "#flashes",
      mode: "append",
    })
  })
})

app.post("/preferences/accent", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const incoming = read.success ? read.signals.accent : undefined
  const accent = parseAccent(incoming || defaultAccent)
  return SSE.stream(async (sse) => {
    if (accent === undefined) {
      // Empty, not null: patching a signal to null removes it.
      sse.patchSignals(JSON.stringify({ accent: state.accent ?? "" }))
      sse.executeScript(setQuietly("accent", "setValue", state.accent ?? defaultAccent))
      appendFlash(sse, "Pick a darker color, so button text stays readable", "error")
      return
    }
    state.accent = accent
    logActivity(accent ? `Accent color set to ${accent}` : "Accent color reset")
    appendFlash(sse, accent ? `Accent color set to ${accent}` : "Accent color reset")
  })
})

app.post("/preferences/sign-out", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const minutes = parseSignOutAfter(read.success ? read.signals.signOutAfter : undefined)
  return SSE.stream(async (sse) => {
    if (minutes === undefined) {
      const { min, max, step } = signOutMinutes
      sse.patchSignals(JSON.stringify({ signOutAfter: state.signOutAfter }))
      sse.executeScript(setQuietly("sign-out-after", "setValue", state.signOutAfter))
      sse.patchElements(String(flash(`Pick ${min} to ${max} minutes, in steps of ${step}`, "error")), {
        selector: "#flashes",
        mode: "append",
      })
      return
    }
    state.signOutAfter = minutes
    logActivity(`Sign out after ${minutes} minutes`)
    sse.patchElements(String(flash(`Signs out after ${minutes} minutes`)), { selector: "#flashes", mode: "append" })
  })
})

app.get("/profile/status", (c) =>
  c.html(layout({ title: "Set your status", theme: state.theme }, statusPage(state.status))),
)

app.post("/profile/status", async (c) => {
  const status = String((await c.req.parseBody()).status ?? "").trim()
  const valid = status.length <= statusMaxLength
  if (valid) {
    state.status = status
    logActivity(status ? `Status set to “${status}”` : "Status cleared")
  }
  if (!isDatastar(c)) {
    if (!valid) return c.html(layout({ title: "Set your status", theme: state.theme }, statusPage(status)), 422)
    return redirectWithFlash(c, "profile", "status")
  }
  return SSE.stream(async (sse) => {
    if (!valid) {
      sse.patchElements(String(flash(`Keep it under ${statusMaxLength} characters`, "error")), {
        selector: "#flashes",
        mode: "append",
      })
      return
    }
    sse.patchElements(String(await profileCard(state.profile)))
    sse.patchSignals(JSON.stringify({ statusOpen: false }))
    sse.patchElements(String(await accountCardBody()))
    patchStorage(sse)
    sse.patchElements(String(flash(status ? flashes.status : "Status cleared")), {
      selector: "#flashes",
      mode: "append",
    })
  })
})

app.get("/help", (c) => c.html(layout({ title: "Help", theme: state.theme }, helpPage())))

app.post("/notifications", async (c) => {
  const keys = Object.keys(notificationLabels) as NotificationKey[]

  if (!isDatastar(c)) {
    const body = await c.req.parseBody()
    for (const key of keys) state.notifications[key] = key in body
    if (isDigestFrequency(body.digest)) state.digest = body.digest
    const start = parseTime(body.quietStart)
    const end = parseTime(body.quietEnd)
    if (start && end && start !== end) state.quietHours = { start, end }
    const pauseUntil = parsePauseUntil(body.pauseUntil)
    if (pauseUntil === undefined) return redirectWithError(c, "notifications", "bad-date")
    state.pauseUntil = pauseUntil
    logActivity("Updated notifications")
    return redirectWithFlash(c, "notifications", "notifications")
  }

  const read = await SSE.readSignals(c.req.raw)
  const incoming = read.success ? read.signals.notifications : undefined
  return SSE.stream(async (sse) => {
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return
    for (const [key, value] of Object.entries(incoming)) {
      if (!isNotificationKey(key) || typeof value !== "boolean" || state.notifications[key] === value) continue
      state.notifications[key] = value
      const message = `${notificationLabels[key].label} ${value ? "on" : "off"}`
      logActivity(message)
      sse.patchElements(String(flash(message)), { selector: "#flashes", mode: "append" })
    }
  })
})

// The date picker already shows the date; the server saves it, or sets the picker back.
app.post("/notifications/pause", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const date = parsePauseUntil(read.success ? read.signals.pauseUntil : undefined)
  return SSE.stream(async (sse) => {
    if (date === undefined) {
      sse.patchSignals(JSON.stringify({ pauseUntil: state.pauseUntil }))
      sse.executeScript(setQuietly("pause-until", "setValue", state.pauseUntil))
      appendFlash(sse, errorMessages["bad-date"], "error")
      return
    }
    state.pauseUntil = date
    logActivity(date ? `Email paused until ${date}` : "Email resumed")
    sse.patchElements(String(await pauseStatus(date)))
    appendFlash(sse, date ? "Email paused" : "Email resumed")
  })
})

// Each time saves once complete. The server rejects a start equal to the end, and sets the
// changed field back.
app.post("/notifications/quiet", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const incoming = (read.success ? read.signals.quietHours : undefined) as
    | { start?: unknown; end?: unknown }
    | undefined
  const start = parseTime(incoming?.start)
  const end = parseTime(incoming?.end)
  return SSE.stream(async (sse) => {
    const saved = state.quietHours ?? { start: "22:00", end: "07:00" }
    if (!start || !end || start === end) {
      sse.patchSignals(JSON.stringify({ quietHours: saved }))
      sse.executeScript(
        `${setQuietly("quiet-start", "setValue", saved.start)}; ${setQuietly("quiet-end", "setValue", saved.end)}`,
      )
      appendFlash(sse, "Quiet hours need different start and end times", "error")
      return
    }
    state.quietHours = { start, end }
    logActivity(`Quiet hours set to ${start}–${end}`)
    appendFlash(sse, `Quiet hours set to ${start}–${end}`)
  })
})

app.get("/photo/:version", async (c) => {
  const photo = await loadPhoto(c.req.param("version"))
  if (!photo) return c.notFound()
  return c.body(photo.bytes as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": photo.type,
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  })
})

// A save replaces the photo card and both avatars whole: each holds a component host.
async function patchPhoto(sse: SSE) {
  sse.patchElements(String(await photoCard()), { mode: "replace" })
  sse.patchElements(String(await userAvatar("profile-avatar", state.profile.name, state.photo, "large")), {
    mode: "replace",
  })
  sse.patchElements(String(await userAvatar("account-avatar", state.profile.name, state.photo)), { mode: "replace" })
  patchStorage(sse)
}

app.post("/profile/photo", async (c) => {
  const body = await c.req.parseBody()
  const file = body.photo
  let error: ErrorKey | undefined
  if (!(file instanceof File) || file.size === 0) error = "bad-photo"
  else if (file.size > photoMaxBytes) error = "big-photo"
  let bytes: Uint8Array | undefined
  let type: string | undefined
  if (!error) {
    bytes = new Uint8Array(await (file as File).arrayBuffer())
    type = sniffImage(bytes)
    if (!type) error = "bad-photo"
  }
  if (!error) {
    await savePhoto({ bytes: bytes!, type: type! })
    logActivity("Updated photo")
  }
  if (!isDatastar(c)) return error ? redirectWithError(c, "profile", error) : redirectWithFlash(c, "profile", "photo")
  return SSE.stream(async (sse) => {
    if (error) {
      appendFlash(sse, errorMessages[error], "error")
      return
    }
    await patchPhoto(sse)
    appendFlash(sse, flashes.photo)
  })
})

app.post("/profile/photo/remove", async (c) => {
  await removePhoto()
  logActivity("Removed photo")
  if (!isDatastar(c)) return redirectWithFlash(c, "profile", "photo-removed")
  return SSE.stream(async (sse) => {
    await patchPhoto(sse)
    appendFlash(sse, flashes["photo-removed"])
  })
})

app.post("/password", async (c) => {
  const body = await c.req.parseBody()
  const current = String(body.currentPassword ?? "")
  const next = String(body.newPassword ?? "")
  const error: ErrorKey | undefined =
    current !== state.password
      ? "wrong-password"
      : next.length < 10
        ? "short-password"
        : next.length > passwordMaxLength
          ? "long-password"
          : next === current
            ? "same-password"
            : undefined
  if (!error) {
    state.password = next
    logActivity("Changed password")
  }
  if (!isDatastar(c))
    return error ? redirectWithError(c, "profile", error) : redirectWithFlash(c, "profile", "password")
  return SSE.stream(async (sse) => {
    if (error) {
      appendFlash(sse, errorMessages[error], "error")
      return
    }
    sse.executeScript("document.getElementById('password-form')?.reset()")
    appendFlash(sse, flashes.password)
  })
})

// The section holds the code input's host, so it's replaced whole rather than morphed.
app.post("/two-factor", async (c) => {
  const code = String((await c.req.parseBody()).code ?? "").trim()
  const valid = code === demoCode
  if (valid) {
    state.twoFactor = true
    logActivity("Turned on two-factor authentication")
  }
  if (!isDatastar(c))
    return valid ? redirectWithFlash(c, "profile", "two-factor-on") : redirectWithError(c, "profile", "wrong-code")
  return SSE.stream(async (sse) => {
    if (!valid) {
      sse.executeScript(setQuietly("two-factor-otp", "setValue", ""))
      appendFlash(sse, errorMessages["wrong-code"], "error")
      return
    }
    sse.patchElements(String(await twoFactorSection()), { mode: "replace" })
    appendFlash(sse, flashes["two-factor-on"])
  })
})

app.post("/two-factor/off", async (c) => {
  state.twoFactor = false
  logActivity("Turned off two-factor authentication")
  if (!isDatastar(c)) return redirectWithFlash(c, "profile", "two-factor-off")
  return SSE.stream(async (sse) => {
    sse.patchElements(String(await twoFactorSection()), { mode: "replace" })
    appendFlash(sse, flashes["two-factor-off"])
  })
})

// The radio group already shows the choice; the server saves it, or sets the group back.
app.post("/notifications/digest", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const digest = read.success ? read.signals.digest : undefined
  return SSE.stream(async (sse) => {
    if (!isDigestFrequency(digest)) {
      sse.patchSignals(JSON.stringify({ digest: state.digest }))
      sse.executeScript(setQuietly("digest", "setValue", state.digest))
      sse.patchElements(String(flash("Pick daily, weekly or monthly", "error")), {
        selector: "#flashes",
        mode: "append",
      })
      return
    }
    state.digest = digest
    logActivity(`Digest set to ${digestFrequencies[digest].toLowerCase()}`)
    sse.patchElements(String(flash(`Digest set to ${digestFrequencies[digest].toLowerCase()}`)), {
      selector: "#flashes",
      mode: "append",
    })
  })
})

app.get("/export/download", (c) =>
  c.body(exportFile(), 200, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": 'attachment; filename="acme-export.json"',
  }),
)

// Without JS the form downloads the file at once; with Datastar, progress streams in first.
app.post("/export", (c) => {
  if (!isDatastar(c)) return c.redirect("/export/download", 303)
  return SSE.stream(async (sse) => {
    // No DOM patches until the end: in Rocket beta.3, a patch inside a Rocket host resets the
    // form's data-indicator while the request is still running.
    sse.patchSignals(JSON.stringify({ exportProgress: 100 }))
    logActivity("Exported data")
    patchStorage(sse)
    sse.patchElements(
      '<p id="export-result" data-show="!$exporting"><a href="/export/download" download>Download acme-export.json</a></p>',
    )
    sse.patchElements(String(flash("Export ready")), { selector: "#flashes", mode: "append" })
  })
})

app.get("/activity/clear", (c) =>
  c.html(layout({ title: "Clear activity history", theme: state.theme }, clearActivityPage())),
)

app.post("/activity/clear", async (c) => {
  const clear = () => {
    state.activity.length = 0
  }
  if (!isDatastar(c)) {
    clear()
    return redirectWithFlash(c, "activity", "activity-cleared")
  }
  return SSE.stream(async (sse) => {
    clear()
    sse.patchElements(String(await activitySection(1)), { mode: "replace" })
    patchStorage(sse)
    sse.patchElements(String(flash(flashes["activity-cleared"])), { selector: "#flashes", mode: "append" })
  })
})

app.post("/logout", (c) => {
  if (!isDatastar(c)) return redirectWithFlash(c, "profile", "signed-out")
  return SSE.stream((sse) => {
    sse.patchElements(String(flash(flashes["signed-out"], "info")), { selector: "#flashes", mode: "append" })
  })
})

app.get("/search", async (c) => {
  if (!isDatastar(c)) {
    const query = (c.req.query("q") ?? "").slice(0, searchMaxLength)
    return c.html(layout({ title: "Search settings", theme: state.theme }, searchPage(query)))
  }
  const read = await SSE.readSignals(c.req.raw)
  const query =
    read.success && typeof read.signals.query === "string" ? read.signals.query.slice(0, searchMaxLength) : ""
  return SSE.stream(async (sse) => {
    sse.patchElements(String(await commandList(searchCommands(query))), { mode: "replace" })
  })
})

// The server decides what a command does. Most drive a component through its host's api, so the
// component's own events (and saves) run as if someone had used it.
app.post("/command", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const value = read.success ? read.signals.command : undefined
  const found = commands.find((entry) => entry.value === value)
  return SSE.stream((sse) => {
    if (!found) {
      sse.patchElements(String(flash("Unknown command", "error")), { selector: "#flashes", mode: "append" })
      return
    }
    sse.patchSignals(JSON.stringify({ paletteOpen: false }))
    const [kind, arg] = found.value.split(":")
    // The server saves a theme command itself; the select only shows it.
    if (kind === "theme" && isTheme(arg)) {
      state.theme = arg
      logActivity(`Theme set to ${themes[arg]}`)
      sse.patchSignals(JSON.stringify({ theme: arg }))
      sse.patchElements(String(flash(`Theme set to ${themes[arg]}`)), { selector: "#flashes", mode: "append" })
    }
    const tab = (name: string) =>
      `(document.getElementById('settings-tabs')?.api.select(${JSON.stringify(name)}) ?? location.assign(${JSON.stringify(`/?tab=${name}`)}))`
    const scripts: Record<string, string> = {
      go: tab(arg!),
      "edit-profile": `${tab("profile")}; setTimeout(() => document.getElementById('edit-profile')?.api.open())`,
      theme: `${tab("preferences")}; ${setQuietly("theme", "setValue", arg)}`,
      "clear-activity": `${tab("activity")}; setTimeout(() => document.getElementById('clear-activity')?.api.open())`,
    }
    sse.executeScript(scripts[kind!]!)
  })
})

// Opening the tab replaces the list and its pages, since entries may have been added. A page change
// patches only the list, so the pagination keeps its state and focus.
app.get("/activity", (c) => {
  const requested = c.req.query("page")
  const filter = filterOf(c)
  const page = parsePage(requested, filter)
  return SSE.stream(async (sse) => {
    if (requested === undefined) sse.patchElements(String(await activitySection(page, filter)), { mode: "replace" })
    else sse.patchElements(String(await activityList(page, filter)))
  })
})
