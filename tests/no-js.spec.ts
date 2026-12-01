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
  await expect(page.locator("main li a")).toHaveText(["Preferences", "Use light theme", "Use dark theme", "Use system theme"])
})

test("clear history: the alert dialog trigger links to a confirmation page", async ({ page }) => {
  await page.goto("/?tab=activity")
  await expect(page.locator("#activity-list li")).toContainText(["Account created"])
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
