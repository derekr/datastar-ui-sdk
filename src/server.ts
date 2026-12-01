import { serve } from "@hono/node-server"
import { serveStatic } from "@hono/node-server/serve-static"
import { ServerSentEventGenerator as SSE } from "@starfederation/datastar-sdk/web"
import { Hono, type Context } from "hono"
import { stylesheet } from "./css-modules/registry.ts"
import {
  densities,
  digestFrequencies,
  isDensity,
  isDigestFrequency,
  isNotificationKey,
  isTheme,
  logActivity,
  notificationLabels,
  parseFontSize,
  parseSignOutAfter,
  resetState,
  signOutMinutes,
  statusMaxLength,
  state,
  themes,
  validateProfile,
  type NotificationKey,
} from "./state.ts"
import { commandList, commands, searchCommands, searchPage } from "./views/chrome.ts"
import { flash, layout } from "./views/layout.ts"
import { helpPage } from "./views/help.ts"
import {
  activityList,
  clearActivityPage,
  editProfilePage,
  isTab,
  profileCard,
  settingsPage,
  statusPage,
  type Tab,
} from "./views/settings.ts"

const app = new Hono()

app.use("/public/*", serveStatic({ root: "./" }))

if (process.env.APP_TEST === "1") {
  app.post("/__test/reset", (c) => {
    resetState()
    return c.body(null, 204)
  })
}

app.get("/styles.css", (c) => {
  const { css, version } = stylesheet()
  c.header("Cache-Control", c.req.query("v") === version ? "public, max-age=31536000, immutable" : "no-cache")
  return c.body(css, 200, { "Content-Type": "text/css; charset=utf-8" })
})

const isDatastar = (c: Context) => c.req.header("datastar-request") === "true"

/** Sets a control to a saved value without saving it again: listeners skip "imperative" changes. */
// Simulated latency, so a control's pending state is visible.
const latency = () => new Promise((resolve) => setTimeout(resolve, 400))

const setQuietly = (id: string, method: "setValue" | "setChecked", value: unknown) =>
  `document.getElementById(${JSON.stringify(id)})?.api.${method}(${JSON.stringify(value)}, { reason: 'imperative' })`

const flashes = {
  profile: "Profile saved",
  status: "Status updated",
  preferences: "Preferences saved",
  notifications: "Notifications saved",
  "activity-cleared": "Activity history cleared",
  "signed-out": "Signed out (this demo keeps you signed in)",
} as const
type FlashKey = keyof typeof flashes

function redirectWithFlash(c: Context, tab: Tab, key: FlashKey) {
  return c.redirect(`/?tab=${tab}&flash=${key}`, 303)
}

app.get("/", (c) => {
  const tab = c.req.query("tab")
  const flashKey = c.req.query("flash")
  return c.html(
    layout(
      {
        title: "Settings",
        theme: state.theme,
        signals: { editOpen: false, statusOpen: false },
        flash: flashKey && flashKey in flashes ? flash(flashes[flashKey as FlashKey]) : "",
      },
      settingsPage(isTab(tab) ? tab : "profile"),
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
    sse.patchSignals(JSON.stringify({ editOpen: false }))
    sse.patchElements(String(flash(flashes.profile)), { selector: "#flashes", mode: "append" })
  })
})

app.post("/preferences", async (c) => {
  if (!isDatastar(c)) {
    const { theme, fontSize, density, signOutAfter } = await c.req.parseBody()
    if (isTheme(theme)) state.theme = theme
    state.fontSize = parseFontSize(fontSize) ?? state.fontSize
    if (isDensity(density)) state.density = density
    state.signOutAfter = parseSignOutAfter(signOutAfter) ?? state.signOutAfter
    logActivity(`Appearance set to ${themes[state.theme]}, ${state.fontSize} px, ${densities[state.density].toLowerCase()}`)
    return redirectWithFlash(c, "preferences", "preferences")
  }
  const read = await SSE.readSignals(c.req.raw)
  const theme = read.success ? read.signals.theme : undefined
  return SSE.stream(async (sse) => {
    await latency()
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
    await latency()
    if (size === undefined) {
      sse.patchSignals(JSON.stringify({ fontSize: state.fontSize }))
      sse.executeScript(setQuietly("font-size", "setValue", state.fontSize))
      sse.patchElements(String(flash("Pick a size between 12 and 18 px", "error")), { selector: "#flashes", mode: "append" })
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
    await latency()
    if (!isDensity(density)) {
      sse.patchSignals(JSON.stringify({ density: state.density }))
      sse.executeScript(setQuietly("density", "setValue", state.density))
      sse.patchElements(String(flash("Pick compact, comfortable or spacious", "error")), { selector: "#flashes", mode: "append" })
      return
    }
    state.density = density
    logActivity(`Density set to ${densities[density].toLowerCase()}`)
    sse.patchElements(String(flash(`Density set to ${densities[density].toLowerCase()}`)), { selector: "#flashes", mode: "append" })
  })
})

app.post("/preferences/sign-out", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const minutes = parseSignOutAfter(read.success ? read.signals.signOutAfter : undefined)
  return SSE.stream(async (sse) => {
    await latency()
    if (minutes === undefined) {
      const { min, max, step } = signOutMinutes
      sse.patchSignals(JSON.stringify({ signOutAfter: state.signOutAfter }))
      sse.executeScript(setQuietly("sign-out-after", "setValue", state.signOutAfter))
      sse.patchElements(String(flash(`Pick ${min} to ${max} minutes, in steps of ${step}`, "error")), { selector: "#flashes", mode: "append" })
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
      sse.patchElements(String(flash(`Keep it under ${statusMaxLength} characters`, "error")), { selector: "#flashes", mode: "append" })
      return
    }
    sse.patchElements(String(await profileCard(state.profile)))
    sse.patchSignals(JSON.stringify({ statusOpen: false }))
    sse.patchElements(String(flash(status ? flashes.status : "Status cleared")), { selector: "#flashes", mode: "append" })
  })
})

app.get("/help", (c) => c.html(layout({ title: "Help", theme: state.theme }, helpPage())))

app.post("/notifications", async (c) => {
  const keys = Object.keys(notificationLabels) as NotificationKey[]

  if (!isDatastar(c)) {
    const body = await c.req.parseBody()
    for (const key of keys) state.notifications[key] = key in body
    if (isDigestFrequency(body.digest)) state.digest = body.digest
    logActivity("Updated notifications")
    return redirectWithFlash(c, "notifications", "notifications")
  }

  const read = await SSE.readSignals(c.req.raw)
  const incoming = read.success ? read.signals.notifications : undefined
  return SSE.stream(async (sse) => {
    await latency()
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

// The radio group already shows the choice; the server saves it, or sets the group back.
app.post("/notifications/digest", async (c) => {
  const read = await SSE.readSignals(c.req.raw)
  const digest = read.success ? read.signals.digest : undefined
  return SSE.stream(async (sse) => {
    await latency()
    if (!isDigestFrequency(digest)) {
      sse.patchSignals(JSON.stringify({ digest: state.digest }))
      sse.executeScript(setQuietly("digest", "setValue", state.digest))
      sse.patchElements(String(flash("Pick daily, weekly or monthly", "error")), { selector: "#flashes", mode: "append" })
      return
    }
    state.digest = digest
    logActivity(`Digest set to ${digestFrequencies[digest].toLowerCase()}`)
    sse.patchElements(String(flash(`Digest set to ${digestFrequencies[digest].toLowerCase()}`)), { selector: "#flashes", mode: "append" })
  })
})

const exportFile = () =>
  JSON.stringify({ exportedAt: new Date().toISOString(), profile: state.profile, theme: state.theme, fontSize: state.fontSize, density: state.density, signOutAfter: state.signOutAfter, status: state.status, notifications: state.notifications, digest: state.digest, activity: state.activity }, null, 2)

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
    for (let percent = 0; percent <= 100; percent += 5) {
      sse.patchSignals(JSON.stringify({ exportProgress: Math.max(percent, 1) }))
      await new Promise((resolve) => setTimeout(resolve, 90))
    }
    logActivity("Exported data")
    sse.patchElements('<p id="export-result" data-show="!$exporting"><a href="/export/download" download>Download acme-export.json</a></p>')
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
    // Simulated latency so the confirm button's pending state is visible.
    await new Promise((resolve) => setTimeout(resolve, 700))
    clear()
    sse.patchElements(String(await activityList()))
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
    const query = c.req.query("q") ?? ""
    return c.html(layout({ title: "Search settings", theme: state.theme }, searchPage(query)))
  }
  const read = await SSE.readSignals(c.req.raw)
  const query = read.success && typeof read.signals.query === "string" ? read.signals.query : ""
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

app.get("/activity", () =>
  SSE.stream(async (sse) => {
    // Simulated latency so the lazy-load indicator is visible.
    await new Promise((resolve) => setTimeout(resolve, 400))
    sse.patchElements(String(await activityList()))
  }),
)

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`http://localhost:${info.port}`)
})
