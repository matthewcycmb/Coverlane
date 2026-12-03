import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testIgnore: '**/onboarding-prototype.spec.ts',
  workers: 1,
  timeout: 45000,
  use: { baseURL: 'http://localhost:8081', channel: 'chrome', launchOptions: { args: ['--mute-audio'] }, viewport: { width: 390, height: 844 }, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
});
