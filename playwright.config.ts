import { defineConfig, devices } from "@playwright/test";

/**
 * Which specs run where. Every tests/*layout.spec.ts runs on both projects, so a new
 * spec needs no list: `npm run test:mobile` and `npm run test:desktop` pick it up.
 * A spec for one size only is named for it: a file ending mobile-layout.spec.ts runs on
 * mobile-chromium only, and one ending desktop-layout.spec.ts on desktop-chromium only.
 */
const MOBILE_ONLY = /mobile-layout\.spec\.ts$/;
const DESKTOP_ONLY = /desktop-layout\.spec\.ts$/;
/**
 * Specs that run in neither project. national-charts-layout.spec.ts (14 December 2026)
 * was never added to the named lists that came before these projects, so CI has never
 * run it; it stays out until the owner decides to add it.
 */
const NOT_IN_CI = [/national-charts-layout\.spec\.ts$/];

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*layout\.spec\.ts/,
  snapshotPathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}-{projectName}{ext}",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  reporter: [["list"], ["html", { open: "never" }]],
  projects: [
    {
      name: "mobile-chromium",
      testIgnore: [DESKTOP_ONLY, ...NOT_IN_CI],
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        baseURL: "http://127.0.0.1:4322",
        headless: true,
        screenshot: "only-on-failure",
        trace: "retain-on-failure"
      }
    },
    {
      name: "desktop-chromium",
      testIgnore: [MOBILE_ONLY, ...NOT_IN_CI],
      use: {
        browserName: "chromium",
        baseURL: "http://127.0.0.1:4322",
        headless: true,
        viewport: {
          width: 1440,
          height: 1500
        },
        deviceScaleFactor: 1,
        screenshot: "only-on-failure",
        trace: "retain-on-failure"
      }
    }
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4322",
    url: "http://127.0.0.1:4322",
    reuseExistingServer: !process.env.CI,
    timeout: 120000
  }
});
