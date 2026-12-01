import { expect, ready, test } from "./fixtures.ts"

const toastList = "r-toasts toast-item"

test.beforeEach(async ({ page }) => {
  await page.goto("/")
  await ready(page)
})

test.describe("tabs", () => {
  test("switch in place, keep the URL in sync and move with arrow keys", async ({ page }) => {
    await page.evaluate(() => ((window as any).__samePage = true))
    await page.locator("r-tabs a[data-ui-value=notifications]").click()
    await expect(page).toHaveURL(/\?tab=notifications$/)
    expect(await page.evaluate(() => (window as any).__samePage)).toBe(true)
    await expect(page.locator("tabs-panel[data-ui-value=notifications]")).toBeVisible()
    await expect(page.locator("tabs-panel[data-ui-value=profile]")).toBeHidden()

    await page.keyboard.press("ArrowRight")
    await expect(page.locator("r-tabs a[data-ui-value=activity]")).toBeFocused()
    await expect(page.locator("r-tabs a[data-ui-value=activity]")).toHaveAttribute("aria-selected", "true")
    await expect(page).toHaveURL(/\?tab=activity$/)
  })

  test("Activity loads from the server when opened", async ({ page }) => {
    await page.locator("r-tabs a[data-ui-value=activity]").click()
    await expect(page.locator("#activity-list li")).toContainText(["Signed in on Firefox, macOS"])
  })
})

test("a switch flips at once, dims while saving, and the save sticks", async ({ page }) => {
  await page.goto("/?tab=notifications")
  const host = page.locator("r-switch[name=digest]")
  await host.locator("[data-ui-part=root]").click()
  await expect(host.locator("[data-ui-part=root]")).toHaveAttribute("aria-checked", "true")
  await expect(host).toHaveAttribute("aria-busy", "true")
  await expect(page.locator(toastList)).toContainText(["Weekly digest on"])
  await expect(host).not.toHaveAttribute("aria-busy", "true")

  await page.reload()
  await expect(page.locator("r-switch[name=digest] [data-ui-part=root]")).toHaveAttribute("aria-checked", "true")
})

test.describe("edit profile dialog", () => {
  test("opens in place, moves focus in, and Escape returns it", async ({ page }) => {
    const trigger = page.locator("#edit-profile a[data-ui-part=trigger]")
    await trigger.click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator("#edit-profile dialog-content")).toBeVisible()
    await expect(page.locator("#profile-name")).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(page.locator("#edit-profile dialog-content")).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test("saving updates the card, closes the dialog and confirms", async ({ page }) => {
    await page.locator("#edit-profile a[data-ui-part=trigger]").click()
    await page.locator("#profile-name").fill("Grace Hopper")
    await page.locator("#edit-profile dialog-content button[type=submit]").click()
    await expect(page.locator("#profile-card")).toContainText("Grace Hopper")
    await expect(page.locator("#edit-profile dialog-content")).toBeHidden()
    await expect(page.locator(toastList)).toContainText(["Profile saved"])
  })

  test("interests: chips follow the selection and the form posts them", async ({ page }) => {
    await page.locator("#edit-profile a[data-ui-part=trigger]").click()
    const chips = page.locator("[data-chips] li")
    await expect(chips).toHaveText(["Hypermedia", "Web components"])

    await page.locator("#interests-input").click()
    await page.keyboard.type("type")
    await expect(page.locator("combobox-item:visible")).toHaveText(["TypeScript"])
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await page.keyboard.press("Escape")
    await expect(chips).toHaveText(["Hypermedia", "Web components", "TypeScript"])

    await chips.first().locator("[data-chip-remove]").click()
    await expect(chips).toHaveText(["Web components", "TypeScript"])
    await expect(page.locator("[data-value-inputs] input")).toHaveCount(2)

    await page.locator("#edit-profile dialog-content button[type=submit]").click()
    await expect(page.locator("#profile-card li")).toHaveText(["Web components", "TypeScript"])
  })
})

test("theme select applies at once, dims while saving, and persists", async ({ page }) => {
  await page.goto("/?tab=preferences")
  await page.locator("r-select [data-ui-part=trigger]").click()
  await page.locator("select-item[data-ui-value=dark]").click()
  await expect(page.locator("body")).toHaveCSS("color-scheme", "dark")
  await expect(page.locator("#theme")).toHaveAttribute("aria-busy", "true")
  await expect(page.locator(toastList)).toContainText(["Theme set to Dark"])
  await expect(page.locator("select-value")).toHaveText("Dark")

  await page.reload()
  await expect(page.locator("body")).toHaveCSS("color-scheme", "dark")
})

test("slider previews the text size and saves once", async ({ page }) => {
  await page.goto("/?tab=preferences")
  await page.locator("r-slider [data-ui-part=thumb-input]").focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight")
  await expect(page.locator("body")).toHaveCSS("font-size", "17px")
  await expect(page.locator(toastList)).toHaveText(["Text size set to 17 px"])
})

test("a toast closes from its close button", async ({ page }) => {
  await page.goto("/?tab=notifications")
  await page.locator("r-switch[name=marketing] [data-ui-part=root]").click()
  const toast = page.locator(toastList)
  await expect(toast).toHaveCount(1)
  await toast.locator("[data-ui-part=close]").click()
  await expect(toast).toHaveCount(0)
})

test("account menu: arrow keys and Enter switch tabs without a reload", async ({ page }) => {
  await page.evaluate(() => ((window as any).__samePage = true))
  await page.locator("r-menu [data-ui-part=trigger]").click()
  await expect(page.locator("menu-content")).toBeVisible()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page.locator("menu-content")).toBeHidden()
  await expect(page).toHaveURL(/\?tab=preferences$/)
  expect(await page.evaluate(() => (window as any).__samePage)).toBe(true)
})

test.describe("command palette", () => {
  test("searches on the server and runs a command once", async ({ page }) => {
    const posts: string[] = []
    page.on("request", (request) => request.method() === "POST" && posts.push(new URL(request.url()).pathname))

    await page.keyboard.press("ControlOrMeta+k")
    await expect(page.locator("[data-slot=command-input]")).toBeFocused()
    await expect(page.locator("command-item")).toHaveCount(9)
    await page.keyboard.type("dark")
    await expect(page.locator("command-item")).toHaveText([/Use dark theme/])
    await page.keyboard.press("Enter")

    await expect(page.locator("#palette dialog-content")).toBeHidden()
    await expect(page.locator("body")).toHaveCSS("color-scheme", "dark")
    await expect(page.locator("select-value")).toHaveText("Dark")
    await expect(page.locator(toastList)).toContainText(["Theme set to Dark"])
    expect(posts).toEqual(["/command"])
  })

  test("starts empty when reopened, and can open the clear-history dialog", async ({ page }) => {
    await page.keyboard.press("ControlOrMeta+k")
    await page.keyboard.type("zzz")
    await expect(page.locator("command-empty")).toHaveText("No matching settings.")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await expect(page.locator("#palette dialog-content")).toBeHidden()

    await page.keyboard.press("ControlOrMeta+k")
    await expect(page.locator("command-item")).toHaveCount(9)
    await page.keyboard.type("clear")
    await expect(page.locator("command-item")).toHaveText([/Clear activity history/])
    await page.keyboard.press("Enter")
    await expect(page.locator("alert-dialog-content")).toBeVisible()
  })
})

test("clear history: confirm stays pending until the server is done", async ({ page }) => {
  await page.locator("r-tabs a[data-ui-value=activity]").click()
  await expect(page.locator("#activity-list li")).toContainText(["Signed in on Firefox, macOS"])
  await page.locator("r-alert-dialog [data-ui-part=trigger]").click()
  await expect(page.locator("alert-dialog-content")).toBeVisible()
  await expect(page.locator("alert-dialog-content [data-ui-part=close]").first()).toBeFocused()

  const confirm = page.locator("alert-dialog-content [data-ui-value=confirm]")
  await confirm.click()
  await expect(confirm).toHaveAttribute("data-pending", "")
  await expect(page.locator("alert-dialog-content")).toBeHidden()
  await expect(page.locator("#activity-list li")).toHaveText(["No activity yet."])
})

test("export: progress follows the server, then the link appears", async ({ page }) => {
  const button = page.locator("form[action='/export'] button[type=submit]")
  await button.click()
  await expect(button).toHaveAttribute("aria-busy", "true")
  await expect(page.locator("#export-progress")).toBeVisible()
  await expect(page.locator("#export-progress")).toHaveAttribute("aria-valuenow", "100")
  await expect(page.locator("#export-result a")).toHaveAttribute("href", "/export/download")
  await expect(button).not.toHaveAttribute("aria-busy", "true")
})

test.describe("digest radio group", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?tab=notifications")
  })

  test("shows the choice at once and dims while saving", async ({ page }) => {
    const group = page.locator("#digest")
    await group.locator("[data-ui-part=root][data-ui-value=monthly]").click()
    await expect(group.locator("[data-ui-part=root][data-ui-value=monthly]")).toHaveAttribute("aria-checked", "true")
    await expect(group).toHaveAttribute("aria-busy", "true")
    await expect(page.locator(toastList)).toContainText(["Digest set to monthly"])
    await expect(group).not.toHaveAttribute("aria-busy", "true")
  })

  test("goes back to the saved value when the server rejects it, without saving again", async ({ page }) => {
    const posts: string[] = []
    await page.route("**/notifications/digest", (route) => {
      posts.push(route.request().postData() ?? "")
      return route.continue({ postData: route.request().postData()!.replace('"digest":"daily"', '"digest":"yearly"') })
    })
    const group = page.locator("#digest")
    await group.locator("[data-ui-part=root][data-ui-value=daily]").click()
    await expect(group.locator("[data-ui-part=root][data-ui-value=daily]")).toHaveAttribute("aria-checked", "true")
    await expect(page.locator(toastList)).toContainText(["Pick daily, weekly or monthly"])
    await expect(group.locator("[data-ui-part=root][data-ui-value=weekly]")).toHaveAttribute("aria-checked", "true")
    expect(posts).toHaveLength(1)
  })
})

test("tooltip opens on hover, replaces the title, and closes on Escape", async ({ page }) => {
  await page.goto("/?tab=notifications")
  const trigger = page.locator("#tip-digest [data-ui-part=trigger]")
  await expect(trigger).not.toHaveAttribute("title", /.+/)
  await expect(trigger).toHaveAttribute("aria-label", "About the digest")
  await trigger.hover()
  await expect(page.locator("#tip-digest tooltip-content")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator("#tip-digest tooltip-content")).toBeHidden()
})

test.describe("density segmented control", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?tab=preferences")
  })

  test("applies at once, moves with arrow keys, dims while saving, and persists", async ({ page }) => {
    const host = page.locator("#density")
    for (const label of await host.locator("label").all()) await expect(label).toBeHidden()
    await host.locator("[data-ui-part=item][data-ui-value=compact]").click()
    await expect(page.locator("body")).toHaveAttribute("data-density", "compact")
    await expect(host).toHaveAttribute("aria-busy", "true")
    await expect(page.locator(toastList)).toContainText(["Density set to compact"])
    await expect(host).not.toHaveAttribute("aria-busy", "true")

    await page.keyboard.press("ArrowRight")
    await expect(host.locator("[data-ui-part=item][data-ui-value=comfortable]")).toBeFocused()
    await expect(host.locator("[data-ui-part=item][data-ui-value=comfortable]")).toHaveAttribute("aria-checked", "true")
    await expect(page.locator(toastList)).toContainText(["Density set to comfortable"])

    await page.reload()
    await expect(page.locator("body")).toHaveAttribute("data-density", "comfortable")
  })

  test("goes back to the saved value when the server rejects it, without saving again", async ({ page }) => {
    const posts: string[] = []
    await page.route("**/preferences/density", (route) => {
      posts.push(route.request().postData() ?? "")
      return route.continue({ postData: route.request().postData()!.replace('"density":"spacious"', '"density":"huge"') })
    })
    const host = page.locator("#density")
    await host.locator("[data-ui-part=item][data-ui-value=spacious]").click()
    await expect(page.locator(toastList)).toContainText(["Pick compact, comfortable or spacious"])
    await expect(host.locator("[data-ui-part=item][data-ui-value=comfortable]")).toHaveAttribute("aria-checked", "true")
    await expect(page.locator("body")).toHaveAttribute("data-density", "comfortable")
    expect(posts).toHaveLength(1)
  })
})

test.describe("advanced settings", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?tab=preferences")
  })

  test("the collapsible opens and closes its panel", async ({ page }) => {
    const trigger = page.locator("#advanced [data-ui-part=trigger]")
    const panel = page.locator("#advanced collapsible-panel")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(panel).toBeHidden()
    await trigger.click()
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(panel).toBeVisible()
    await page.keyboard.press("Enter")
    await expect(panel).toBeHidden()
  })

  test("the number input steps, saves once per commit, and persists", async ({ page }) => {
    const posts: string[] = []
    page.on("request", (request) => request.url().endsWith("/preferences/sign-out") && posts.push(request.postData() ?? ""))
    await page.locator("#advanced [data-ui-part=trigger]").click()
    const control = page.locator("#sign-out-after-control")
    await expect(control).toHaveAttribute("type", "text")

    await page.locator("#sign-out-after [data-ui-part=increment]").click()
    await expect(control).toHaveValue("35")
    await expect(page.locator(toastList)).toContainText(["Signs out after 35 minutes"])

    await control.fill("999")
    await control.press("Enter")
    await expect(control).toHaveValue("240")
    await expect(page.locator(toastList)).toContainText(["Signs out after 240 minutes"])
    expect(posts).toHaveLength(2)

    await page.reload()
    await page.locator("#advanced [data-ui-part=trigger]").click()
    await expect(page.locator("#sign-out-after-control")).toHaveValue("240")
  })

  test("goes back to the saved value when the server rejects it", async ({ page }) => {
    await page.route("**/preferences/sign-out", (route) =>
      route.continue({ postData: route.request().postData()!.replace('"signOutAfter":35', '"signOutAfter":33') }),
    )
    await page.locator("#advanced [data-ui-part=trigger]").click()
    await page.locator("#sign-out-after [data-ui-part=increment]").click()
    await expect(page.locator(toastList)).toContainText(["Pick 5 to 240 minutes, in steps of 5"])
    await expect(page.locator("#sign-out-after-control")).toHaveValue("30")
  })
})

test.describe("status popover", () => {
  test("opens in place, focuses the field, and Escape returns focus", async ({ page }) => {
    const trigger = page.locator("#status [data-ui-part=trigger]")
    await trigger.click()
    await expect(page).toHaveURL(/\/$/)
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator("#status popover-content")).toBeVisible()
    await expect(page.locator("#status-input")).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(page.locator("#status popover-content")).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test("saving updates the card, closes the popover and confirms", async ({ page }) => {
    await page.locator("#status [data-ui-part=trigger]").click()
    await page.locator("#status-input").fill("Shipping components")
    await page.locator("#status-input").press("Enter")
    await expect(page.locator("#profile-card [data-profile-status]")).toHaveText("Shipping components")
    await expect(page.locator("#status popover-content")).toBeHidden()
    await expect(page.locator(toastList)).toContainText(["Status updated"])

    await page.reload()
    await expect(page.locator("#profile-card [data-profile-status]")).toHaveText("Shipping components")
  })
})

test("show-email checkbox toggles and saves with the profile form", async ({ page }) => {
  await page.locator("#edit-profile a[data-ui-part=trigger]").click()
  const box = page.locator("#show-email [data-ui-part=root]")
  const native = page.locator("#show-email input[type=checkbox]")
  await expect(box).toHaveAttribute("aria-checked", "true")
  await expect(native).toHaveCSS("opacity", "0")
  await box.click()
  await expect(box).toHaveAttribute("aria-checked", "false")
  await expect(native).not.toBeChecked()
  await page.keyboard.press("Space")
  await page.keyboard.press("Space")
  await expect(box).toHaveAttribute("aria-checked", "false")

  await page.locator("#edit-profile dialog-content button[type=submit]").click()
  await expect(page.locator("#profile-card [data-email-hidden]")).toHaveText("hidden from others")

  await page.reload()
  await page.locator("#edit-profile a[data-ui-part=trigger]").click()
  await expect(page.locator("#show-email [data-ui-part=root]")).toHaveAttribute("aria-checked", "false")
})

test.describe("help drawer", () => {
  test("opens in place, the FAQ accordion expands items, and Escape returns focus", async ({ page }) => {
    const trigger = page.locator("#help-trigger")
    await trigger.click()
    await expect(page).toHaveURL(/\/$/)
    const content = page.locator("#help drawer-content")
    await expect(content).toBeVisible()
    await expect(content).toHaveAttribute("aria-modal", "true")

    const exportTrigger = page.locator("#help-faq-trigger-export")
    const savingTrigger = page.locator("#help-faq-trigger-saving")
    await expect(page.locator("#help-faq-panel-export")).toBeHidden()
    await exportTrigger.click()
    await expect(exportTrigger).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator("#help-faq-panel-export")).toBeVisible()
    await savingTrigger.click()
    // Several can be open at once.
    await expect(page.locator("#help-faq-panel-saving")).toBeVisible()
    await expect(page.locator("#help-faq-panel-export")).toBeVisible()
    await exportTrigger.press("Enter")
    await expect(page.locator("#help-faq-panel-export")).toBeHidden()

    await page.keyboard.press("Escape")
    await expect(content).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test("Done closes it", async ({ page }) => {
    await page.locator("#help-trigger").click()
    await page.locator("#help drawer-content [data-ui-part=close]").click()
    await expect(page.locator("#help drawer-content")).toBeHidden()
  })
})

test.describe("avatar", () => {
  test("shows the photo once it loads, and hides the initials", async ({ page }) => {
    const avatar = page.locator("#profile-avatar")
    await expect(avatar).toHaveAttribute("data-loading-status", "loaded")
    await expect(avatar.locator("[data-ui-part=image]")).toBeVisible()
    await expect(avatar.locator("[data-ui-part=fallback]")).toBeHidden()
    await expect(page.locator("#account-avatar")).toHaveAttribute("data-loading-status", "loaded")
  })

  test("keeps the initials when the photo fails, and they follow a rename", async ({ page, errors }) => {
    await page.route("**/public/avatar.svg", (route) => route.abort())
    await page.reload()
    const avatar = page.locator("#profile-avatar")
    await expect(avatar).toHaveAttribute("data-loading-status", "error")
    await expect(avatar.locator("[data-ui-part=fallback]")).toHaveText("AL")
    await expect(avatar.locator("[data-ui-part=image]")).toHaveCSS("opacity", "0")
    // The failed image request is the point of this test.
    errors.length = 0

    await page.locator("#edit-profile a[data-ui-part=trigger]").click()
    await page.locator("#profile-name").fill("Grace Hopper")
    await page.locator("#edit-profile dialog-content button[type=submit]").click()
    await expect(avatar.locator("[data-ui-part=fallback]")).toHaveText("GH")
    await expect(page.locator("#account-avatar [data-ui-part=fallback]")).toHaveText("GH")
  })
})

test("storage meter shows what your data uses, and follows changes", async ({ page }) => {
  const meter = page.locator("#storage")
  await expect(meter).toHaveAttribute("role", "meter")
  await expect(meter).toHaveAttribute("aria-valuemax", "16")
  const before = Number(await meter.getAttribute("aria-valuenow"))
  expect(before).toBeGreaterThan(0)
  await expect(meter).toHaveAttribute("aria-valuetext", `${before} KB of 16 KB`)

  await page.locator("r-tabs a[data-ui-value=activity]").click()
  await page.locator("r-alert-dialog [data-ui-part=trigger]").click()
  await page.locator("alert-dialog-content [data-ui-value=confirm]").click()
  await expect(page.locator("#activity-list li")).toHaveText(["No activity yet."])
  await expect.poll(async () => Number(await meter.getAttribute("aria-valuenow"))).toBeLessThan(before)
})

test.describe("security", () => {
  test("password fields show and hide, and a change clears the form", async ({ page }) => {
    const control = page.locator("#new-password-control")
    const toggle = page.locator("#new-password [data-ui-part=toggle]")
    await control.fill("analytical-engine")
    await expect(control).toHaveAttribute("type", "password")
    await toggle.click()
    await expect(control).toHaveAttribute("type", "text")
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await toggle.click()
    await expect(control).toHaveAttribute("type", "password")

    await page.locator("#current-password-control").fill("wrong-password")
    await page.locator("#password-form button[type=submit]").click()
    await expect(page.locator(toastList)).toContainText(["Your current password isn't right"])
    await expect(control).toHaveValue("analytical-engine")

    await page.locator("#current-password-control").fill("lovelace1843")
    await page.locator("#password-form button[type=submit]").click()
    await expect(page.locator(toastList)).toContainText(["Password changed"])
    await expect(control).toHaveValue("")
  })

  test("a complete code turns on two-factor; a wrong one clears the slots", async ({ page }) => {
    const slots = page.locator("#two-factor-otp [data-ui-part=slot]")
    await page.locator("#two-factor-code").click()
    await page.keyboard.type("123")
    await expect(slots).toHaveText(["1", "2", "3", "", "", ""])
    await page.keyboard.type("999")
    await expect(page.locator(toastList)).toContainText(["That code isn't right"])
    await expect(slots).toHaveText(["", "", "", "", "", ""])

    await page.locator("#two-factor-code").click()
    await page.keyboard.type("123456")
    await expect(page.locator(toastList)).toContainText(["Two-factor authentication on"])
    await expect(page.locator("#two-factor")).toContainText("On.")

    await page.reload()
    await expect(page.locator("#two-factor")).toContainText("On.")
    await page.locator("#two-factor button[type=submit]").click()
    await expect(page.locator("#two-factor-otp")).toBeVisible()
  })
})

test.describe("pause date picker", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?tab=notifications")
  })

  const nextMonth15 = () => {
    const now = new Date()
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 15)
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-15`
  }

  test("pages to another month, picks a date, saves it and persists", async ({ page }) => {
    const host = page.locator("#pause-until")
    await page.locator("#pause-until-trigger").click()
    await expect(host.locator("date-picker-content")).toBeVisible()
    await expect(host.locator("calendar-weekday")).toHaveText(["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"])
    await expect(host.locator("[data-ui-part=previous]")).toHaveAttribute("aria-disabled", "true")

    await host.locator("[data-ui-part=next]").click()
    const date = nextMonth15()
    const heading = new Date(`${date}T00:00:00Z`).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" })
    await expect(host.locator("[data-ui-part=heading]")).toHaveText(heading)
    await expect(host.locator("[data-ui-part=grid]")).toHaveAttribute("aria-label", heading)
    await host.locator(`calendar-day[data-ui-value="${date}"]`).click()

    await expect(host.locator("date-picker-content")).toBeHidden()
    await expect(page.locator("#pause-until-input")).toHaveValue(`${date.slice(5, 7)}/15/${date.slice(0, 4)}`)
    await expect(host).toHaveAttribute("aria-busy", "true")
    await expect(page.locator(toastList)).toContainText(["Email paused"])
    await expect(page.locator("#pause-status")).toContainText("Email is paused until")

    await page.reload()
    await expect(page.locator("#pause-until-input")).toHaveValue(`${date.slice(5, 7)}/15/${date.slice(0, 4)}`)
    await page.locator("#pause-until-trigger").click()
    await expect(page.locator(`#pause-until calendar-day[data-ui-value="${date}"]`)).toBeFocused()
    await expect(page.locator(`#pause-until calendar-day[data-ui-value="${date}"]`)).toHaveAttribute("aria-selected", "true")
  })

  test("arrow keys cross into the next month, and Clear resumes email", async ({ page }) => {
    await page.locator("#pause-until-trigger").click()
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown")
    const focused = page.locator("#pause-until calendar-day:focus")
    await expect(focused).toHaveCount(1)
    const value = await focused.getAttribute("data-ui-value")
    await expect(page.locator("#pause-until [data-ui-part=grid]")).toHaveAttribute(
      "aria-label",
      new Date(`${value}T00:00:00Z`).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" }),
    )
    await page.keyboard.press("Enter")
    await expect(page.locator(toastList)).toContainText(["Email paused"])

    await page.locator("#pause-until [data-ui-part=clear]").click()
    await expect(page.locator(toastList)).toContainText(["Email resumed"])
    await expect(page.locator("#pause-status")).toHaveText("Email isn't paused.")
    await expect(page.locator("#pause-until-input")).toHaveValue("")
  })

  test("goes back to the saved date when the server rejects it", async ({ page }) => {
    await page.route("**/notifications/pause", (route) =>
      route.continue({ postData: route.request().postData()!.replace(/"pauseUntil":"[^"]+"/, '"pauseUntil":"1999-01-01"') }),
    )
    await page.locator("#pause-until-trigger").click()
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Enter")
    await expect(page.locator(toastList)).toContainText(["Pick a date in the next year"])
    await expect(page.locator("#pause-until-input")).toHaveValue("")
    await expect(page.locator("#pause-status")).toHaveText("Email isn't paused.")
  })
})

test.describe("activity pagination", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?tab=activity")
  })

  test("pages in place, keeps the URL in sync, and steps with Previous and Next", async ({ page }) => {
    await page.evaluate(() => ((window as any).__samePage = true))
    const pages = page.locator("#activity-pages")
    await expect(pages).toHaveAttribute("aria-label", "Activity pages")
    await expect(page.locator("#activity-list li")).toHaveCount(5)
    await expect(pages.locator("[data-ui-page='1']")).toHaveAttribute("aria-current", "page")

    await pages.locator("[data-ui-page='3']").click()
    await expect(pages.locator("[data-ui-page='3']")).toHaveAttribute("aria-current", "page")
    await expect(page).toHaveURL(/\?tab=activity&page=3$/)
    await expect(page.locator("#activity-list li span")).toHaveText(["Updated profile", "Account created"])
    await expect(pages.locator("[data-ui-part=next]")).toHaveAttribute("aria-disabled", "true")
    await expect(pages.locator("[data-ui-part=next]")).not.toHaveAttribute("href", /.*/)

    await pages.locator("[data-ui-part=previous]").click()
    await expect(pages.locator("[data-ui-page='2']")).toHaveAttribute("aria-current", "page")
    await expect(page.locator("#activity-list li span").first()).toHaveText("Signed in on Safari, iOS")
    await expect(pages.locator("[data-ui-part=next]")).toHaveAttribute("href", "?tab=activity&page=3")
    expect(await page.evaluate(() => (window as any).__samePage)).toBe(true)

    await page.reload()
    await expect(page.locator("#activity-pages [data-ui-page='2']")).toHaveAttribute("aria-current", "page")
  })

  test("clearing history removes the pages", async ({ page }) => {
    await page.locator("r-alert-dialog [data-ui-part=trigger]").click()
    await page.locator("alert-dialog-content [data-ui-value=confirm]").click()
    await expect(page.locator("#activity-list li")).toHaveText(["No activity yet."])
    await expect(page.locator("#activity-pages")).toHaveCount(0)
  })
})
