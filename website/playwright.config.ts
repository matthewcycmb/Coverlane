import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  workers: 2,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    channel: "chrome",
    launchOptions: { args: ["--mute-audio"] },
    screenshot: "only-on-failure",
    trace: "off",
  },
  projects: [
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: {
    command: "node scripts/build.mjs && node scripts/serve.mjs",
    // Server readiness must not depend on the availability of the hosted catalog.
    // Catalog failures belong in the tests, where they retain useful diagnostics.
    url: "http://127.0.0.1:4173/privacy/",
    reuseExistingServer: !process.env.CI,
    timeout: 20000,
  },
});
