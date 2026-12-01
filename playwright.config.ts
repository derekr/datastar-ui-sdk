import { defineConfig } from "@playwright/test"

const port = Number(process.env.TEST_PORT ?? 3100)

export default defineConfig({
  testDir: "tests",
  // One server holds the app's state in memory, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? "list" : [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1100, height: 800 },
    trace: "off",
  },
  projects: [
    { name: "js", testMatch: "js.spec.ts" },
    { name: "no-js", testMatch: "no-js.spec.ts", use: { javaScriptEnabled: false } },
  ],
  webServer: {
    command: "npm start",
    url: `http://localhost:${port}/`,
    env: { PORT: String(port), APP_TEST: "1" },
    reuseExistingServer: false,
  },
})
