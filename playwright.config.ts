import { defineConfig, devices } from "@playwright/test";

/**
 * Runs against a production build so the tests exercise what ships.
 * `npm run e2e` boots the server itself.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  // The demo repository is a single in-memory store shared by the server, so
  // specs that write to it must not interleave.
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3100",
    trace: "on-first-retry",
    // Escape hatch for sandboxes that ship their own Chromium build.
    launchOptions: process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
