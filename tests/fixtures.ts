import { test as base, expect, type Page } from "@playwright/test"

/** Every test starts from the app's initial state and fails on any page or console error. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page, request }, use) => {
      const response = await request.post("/__test/reset")
      expect(response.status(), "the server must run with APP_TEST=1").toBe(204)
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`))
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`)
      })
      await use(errors)
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

export async function toasts(page: Page) {
  return page
    .locator("toast-item")
    .allTextContents()
    .then((texts) => texts.map((text) => text.trim()))
}

/** Waits for the Rocket elements to define and bind. */
export async function ready(page: Page) {
  await page.waitForFunction(() =>
    ["r-tabs", "r-switch", "r-dialog", "r-select", "r-toasts", "r-drawer", "r-accordion", "r-popover"].every((tag) =>
      customElements.get(tag),
    ),
  )
}

/**
 * Holds requests to `url` until `release()` is called, so a test can see a control's pending state
 * (`aria-busy`, a value shown before the server answers). The server adds no latency of its own.
 * Register it after any other route for the same URL: it runs first, then falls back to that one.
 */
export async function holdRequests(page: Page, url: string) {
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(url, async (route) => {
    await released
    await route.fallback()
  })
  return release
}
