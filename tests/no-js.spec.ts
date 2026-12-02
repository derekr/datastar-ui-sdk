import { expect, test } from "./fixtures.ts"

// Runs with JavaScript disabled: every feature works through links and plain form posts.

test("tabs are links, and only the selected panel shows", async ({ page }) => {
  await page.goto("/")
  await page.locator("r-tabs a[data-ui-value=notifications]").click()
  await expect(page).toHaveURL(/\?tab=notifications$/)
  await expect(page.locator("tabs-panel[data-ui-value=notifications]")).toBeVisible()
  await expect(page.locator("tabs-panel[data-ui-value=profile]")).toBeHidden()
  await expect(page.locator("r-tabs a[data-ui-value=notifications]")).toHaveAttribute("aria-selected", "true")
})

test("notifications: native checkboxes and radios save with the form", async ({ page }) => {
  await page.goto("/?tab=notifications")
  await expect(page.locator("r-switch [data-ui-part=root]").first()).toBeHidden()
  await page.locator("input[type=checkbox][name=marketing]").check()
  await page.locator("#digest input[value=monthly]").check()
  await page.locator("form[action='/notifications'] button[type=submit]").click()

  await expect(page).toHaveURL(/\?tab=notifications&flash=notifications$/)
  await expect(page.locator("app-flash")).toHaveText("Notifications saved")
  await expect(page.locator("input[type=checkbox][name=marketing]")).toBeChecked()
  await expect(page.locator("#digest input[value=monthly]")).toBeChecked()
})

test("preferences: native select and range save with the form", async ({ page }) => {
  await page.goto("/?tab=preferences")
  await expect(page.locator("r-select")).toBeHidden()
  await expect(page.locator("r-slider")).toBeHidden()
  await page.locator("select[name=theme]").selectOption("dark")
  await page.locator("input[type=range][name=fontSize]").fill("16")
  await page.locator("form[action='/preferences'] button[type=submit]").click()

  await expect(page).toHaveURL(/flash=preferences$/)
  await expect(page.locator("body")).toHaveCSS("color-scheme", "dark")
  await expect(page.locator("body")).toHaveCSS("font-size", "16px")
})

test("edit profile: the dialog trigger links to a page, and interests are checkboxes", async ({ page }) => {
  await page.goto("/")
  await page.locator("#edit-profile a[data-ui-part=trigger]").click()
  await expect(page).toHaveURL(/\/profile\/edit$/)
  await expect(page.locator("fieldset[data-fallback-for=r-combobox]")).toBeVisible()
  await expect(page.locator("r-combobox")).toBeHidden()

  await page.locator("#profile-name").fill("Katherine Johnson")
  await page.locator("input[type=checkbox][name=interests][value=css]").check()
  await page.locator("form[action='/profile'] button[type=submit]").click()

  await expect(page).toHaveURL(/flash=profile$/)
  await expect(page.locator("#profile-card")).toContainText("Katherine Johnson")
  await expect(page.locator("#profile-card li")).toHaveText(["Hypermedia", "Web components", "CSS"])
})

test("edit profile: server validation shows errors on the page", async ({ page, errors }) => {
  await page.goto("/profile/edit")
  for (const value of ["accessibility", "api-design", "css", "databases"]) {
    await page.locator(`input[type=checkbox][name=interests][value=${value}]`).check()
  }
  await page.locator("form[action='/profile'] button[type=submit]").click()
  await expect(page.locator("[data-slot=field-error]")).toHaveText("Pick up to 5 interests.")
  // The 422 response is the point of this test; the browser logs it as a console error.
  errors.splice(0, errors.length, ...errors.filter((error) => !error.includes("status of 422")))
})

test("search: the palette trigger links to a search page with result links", async ({ page }) => {
  await page.goto("/")
  await page.locator("#palette a[data-ui-part=trigger]").click()
  await expect(page).toHaveURL(/\/search$/)
  await page.locator("#search-query").fill("theme")
  await page.locator("form[action='/search'] button").click()
  await expect(page.locator("main li a")).toHaveText([
    "Preferences",
    "Use light theme",
    "Use dark theme",
    "Use system theme",
  ])
})

test("clear history: the alert dialog trigger links to a confirmation page", async ({ page }) => {
  await page.goto("/?tab=activity")
  await expect(page.locator("#activity-list li")).toContainText(["Signed in on Firefox, macOS"])
  await page.locator("r-alert-dialog a[data-ui-part=trigger]").click()
  await expect(page).toHaveURL(/\/activity\/clear$/)
  await page.locator("form[action='/activity/clear'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=activity-cleared$/)
  await expect(page.locator("#activity-list li")).toHaveText(["No activity yet."])
})

test("export: the form downloads the file", async ({ page }) => {
  await page.goto("/")
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("form[action='/export'] button[type=submit]").click(),
  ])
  expect(download.suggestedFilename()).toBe("acme-export.json")
})

test("tooltips fall back to a title", async ({ page }) => {
  await page.goto("/?tab=notifications")
  await expect(page.locator("#tip-digest [data-ui-part=trigger]")).toHaveAttribute(
    "title",
    "How often we send the digest, when it's on.",
  )
})

test("preferences: density radios and the sign-out field save with the form", async ({ page }) => {
  await page.goto("/?tab=preferences")
  await expect(page.locator("#density [data-ui-part=item]").first()).toBeHidden()
  await expect(page.locator("#advanced collapsible-panel")).toBeVisible()
  await expect(page.locator("#sign-out-after [data-ui-part=increment]")).toBeHidden()
  await page.locator("input[name=density][value=spacious]").check()
  await page.locator("input[name=signOutAfter]").fill("60")
  await page.locator("form[action='/preferences'] button[type=submit]").click()

  await expect(page).toHaveURL(/flash=preferences$/)
  await expect(page.locator("body")).toHaveAttribute("data-density", "spacious")
  await expect(page.locator("input[name=density][value=spacious]")).toBeChecked()
  await expect(page.locator("input[name=signOutAfter]")).toHaveValue("60")
})

test("preferences: an invalid sign-out time keeps the saved one", async ({ page }) => {
  await page.goto("/?tab=preferences")
  await page.locator("input[name=signOutAfter]").evaluate((el: HTMLInputElement) => (el.type = "text"))
  await page.locator("input[name=signOutAfter]").fill("7")
  await page.locator("form[action='/preferences'] button[type=submit]").click()
  await expect(page.locator("input[name=signOutAfter]")).toHaveValue("30")
})

test("status: the popover trigger links to a status page", async ({ page }) => {
  await page.goto("/")
  await page.locator("#status a[data-ui-part=trigger]").click()
  await expect(page).toHaveURL(/\/profile\/status$/)
  await page.locator("#status-page-input").fill("Out until Monday")
  await page.locator("form[action='/profile/status'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=status$/)
  await expect(page.locator("app-flash")).toHaveText("Status updated")
  await expect(page.locator("#profile-card [data-profile-status]")).toHaveText("Out until Monday")
})

test("edit profile: show-email is a native checkbox", async ({ page }) => {
  await page.goto("/profile/edit")
  await expect(page.locator("#show-email [data-ui-part=root]")).toBeHidden()
  await page.locator("input[type=checkbox][name=showEmail]").uncheck()
  await page.locator("form[action='/profile'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=profile$/)
  await expect(page.locator("#profile-card [data-email-hidden]")).toBeVisible()

  await page.goto("/profile/edit")
  await expect(page.locator("input[type=checkbox][name=showEmail]")).not.toBeChecked()
})

test("help: the drawer trigger links to a help page with every answer showing", async ({ page }) => {
  await page.goto("/")
  await page.locator("#help a[data-ui-part=trigger]").click()
  await expect(page).toHaveURL(/\/help$/)
  await expect(page.locator("main accordion-panel")).toHaveCount(4)
  for (const panel of await page.locator("main accordion-panel").all()) await expect(panel).toBeVisible()
})

test("avatar: the initials show without JS", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#profile-avatar [data-ui-part=fallback]")).toHaveText("AL")
  await expect(page.locator("#profile-avatar [data-ui-part=fallback]")).toBeVisible()
})

test("storage meter is rendered on the server", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#storage")).toHaveAttribute("role", "meter")
  await expect(page.locator("#storage")).toHaveAttribute("aria-valuetext", /KB of 16 KB$/)
  await expect(page.locator("#storage [data-ui-part=value]")).toHaveText(/KB of 16 KB$/)
})

test("security: plain password fields change the password", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#new-password [data-ui-part=toggle]")).toBeHidden()
  await page.locator("#current-password-control").fill("lovelace1843")
  await page.locator("#new-password-control").fill("short")
  await page.locator("#password-form button[type=submit]").click()
  await expect(page).toHaveURL(/error=short-password$/)
  await expect(page.locator("app-flash")).toHaveText("Use at least 10 characters")

  await page.locator("#current-password-control").fill("lovelace1843")
  await page.locator("#new-password-control").fill("analytical-engine")
  await page.locator("#password-form button[type=submit]").click()
  await expect(page).toHaveURL(/flash=password$/)
  await page.locator("#current-password-control").fill("lovelace1843")
  await page.locator("#new-password-control").fill("difference-engine")
  await page.locator("#password-form button[type=submit]").click()
  await expect(page).toHaveURL(/error=wrong-password$/)
})

test("security: the two-factor code is a plain text field", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#two-factor-otp [data-ui-part=slot]").first()).toBeHidden()
  await page.locator("#two-factor-code").fill("123456")
  await page.locator("#two-factor button[type=submit]").click()
  await expect(page).toHaveURL(/flash=two-factor-on$/)
  await expect(page.locator("#two-factor")).toContainText("On.")
  await page.locator("#two-factor button[type=submit]").click()
  await expect(page).toHaveURL(/flash=two-factor-off$/)
  await expect(page.locator("#two-factor-code")).toBeVisible()
})

test("notifications: pausing uses a native date field", async ({ page }) => {
  await page.goto("/?tab=notifications")
  await expect(page.locator("r-date-picker")).toBeHidden()
  const field = page.locator("input[type=date][name=pauseUntil]")
  const now = new Date()
  const date = new Date(now.getFullYear(), now.getMonth() + 1, 10)
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-10`
  await field.fill(iso)
  await page.locator("form[action='/notifications'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=notifications$/)
  await expect(page.locator("#pause-status")).toContainText("Email is paused until")
  await expect(field).toHaveValue(iso)

  await field.fill("")
  await page.locator("form[action='/notifications'] button[type=submit]").click()
  await expect(page.locator("#pause-status")).toHaveText("Email isn't paused.")
})

test("activity: page links load each page", async ({ page }) => {
  await page.goto("/?tab=activity")
  await expect(page.locator("#activity-list li")).toHaveCount(5)
  await page.locator("#activity-pages a[data-ui-page='3']").click()
  await expect(page).toHaveURL(/\?tab=activity&page=3$/)
  await expect(page.locator("#activity-list li span").last()).toHaveText("Account created")
  await expect(page.locator("#activity-pages a[data-ui-page='3']")).toHaveAttribute("aria-current", "page")
  await page.locator("#activity-pages [data-ui-part=previous]").click()
  await expect(page).toHaveURL(/\?tab=activity&page=2$/)
})

test("preferences: the accent is a native color field", async ({ page }) => {
  await page.goto("/?tab=preferences")
  await expect(page.locator("r-color-picker")).toBeHidden()
  await page.locator("input[type=color][name=accent]").fill("#be123c")
  await page.locator("form[action='/preferences'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=preferences$/)
  await expect(page.locator("input[type=color][name=accent]")).toHaveValue("#be123c")
  expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--ui-primary").trim())).toBe(
    "#be123c",
  )
})

test("notifications: quiet hours are native time fields", async ({ page }) => {
  await page.goto("/?tab=notifications")
  await expect(page.locator("r-time-input").first()).toBeHidden()
  await page.locator("input[type=time][name=quietStart]").fill("21:15")
  await page.locator("form[action='/notifications'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=notifications$/)
  await expect(page.locator("input[type=time][name=quietStart]")).toHaveValue("21:15")
  await expect(page.locator("input[type=time][name=quietEnd]")).toHaveValue("07:00")
})

test("activity: the filter is a row of links, and pages keep it", async ({ page }) => {
  await page.goto("/?tab=activity")
  await expect(page.locator("r-toggle-group")).toBeHidden()
  await page.locator("nav[data-fallback-for=r-toggle-group] a", { hasText: "Changes" }).click()
  await expect(page).toHaveURL(/\?tab=activity&filter=changes$/)
  await expect(page.locator("nav[data-fallback-for=r-toggle-group] a[aria-current=page]")).toHaveText("Changes")
  await page.locator("#activity-pages a[data-ui-page='2']").click()
  await expect(page).toHaveURL(/\?tab=activity&filter=changes&page=2$/)
  await expect(page.locator("#activity-list li span").last()).toHaveText("Account created")
  await expect(page.locator("#activity-toolbar a[href='/export/download']")).toBeVisible()
})

test("header: your name is a link to your profile", async ({ page }) => {
  await page.goto("/?tab=activity")
  await expect(page.locator("#account-card hover-card-content")).toBeHidden()
  await page.locator("#account-card a").click()
  await expect(page).toHaveURL(/\?tab=profile$/)
})

test("photo: a native file input uploads the photo, and the server checks it", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#photo-input [data-ui-part=dropzone]")).toBeHidden()
  await page.locator("#photo-file").setInputFiles("tests/assets/not-an-image.png")
  await page.locator("#photo-card button[type=submit]").first().click()
  await expect(page).toHaveURL(/error=bad-photo$/)
  await expect(page.locator("app-flash")).toHaveText("Choose a PNG, JPEG, WebP or GIF image")

  await page.locator("#photo-file").setInputFiles("tests/assets/photo.png")
  await page.locator("#photo-card button[type=submit]").first().click()
  await expect(page).toHaveURL(/flash=photo$/)
  await expect(page.locator("#profile-avatar img")).toHaveAttribute("src", /^\/photo\/\d+$/)
  const response = await page.request.get((await page.locator("#profile-avatar img").getAttribute("src"))!)
  expect(response.headers()["content-type"]).toBe("image/png")
  expect(response.headers()["x-content-type-options"]).toBe("nosniff")

  await page.locator("form[action='/profile/photo/remove'] button").click()
  await expect(page).toHaveURL(/flash=photo-removed$/)
  await expect(page.locator("#profile-avatar img")).toHaveCount(0)
})

test("each visitor has their own copy of the account", async ({ page, browser }) => {
  await page.goto("/?tab=preferences")
  await page.locator("select[name=theme]").selectOption("dark")
  await page.locator("form[action='/preferences'] button[type=submit]").click()
  await expect(page).toHaveURL(/flash=preferences$/)
  await expect(page.locator("body")).toHaveCSS("color-scheme", "dark")

  const other = await browser.newContext({ javaScriptEnabled: false })
  const otherPage = await other.newPage()
  await otherPage.goto("/?tab=preferences")
  await expect(otherPage.locator("select[name=theme]")).toHaveValue("system")
  await other.close()

  await page.reload()
  await expect(page.locator("select[name=theme]")).toHaveValue("dark")
})
