import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: 'onboarding-prototype.spec.ts',
  workers: 1,
  timeout: 30000,
  outputDir: '.data/previews/onboarding/test-results',
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4178',
    channel: 'chrome',
    launchOptions: { args: ['--mute-audio'] },
    viewport: { width: 393, height: 852 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'python3 -m http.server 4178 --bind 127.0.0.1 --directory prototypes',
    url: 'http://127.0.0.1:4178/coverlane-onboarding.html',
    reuseExistingServer: true,
  },
});
