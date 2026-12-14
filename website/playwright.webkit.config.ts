import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// The streamed document's early bootstrap must also run before EOF in Safari.
export default defineConfig({
  ...base,
  // Keep interaction checks in both rendering engines.
  testMatch: ["content-links.spec.ts", "leaderboard.spec.ts", "track-interactions.spec.ts", "mobile-player-gestures.spec.ts", "monthly-listeners.spec.ts", "creator-studio.spec.ts", "analytics.spec.ts", "loading.spec.ts", "home-catalog.spec.ts", "creator-loading.spec.ts", "playback-transitions.spec.ts", "web-player.spec.ts", "profile.spec.ts", "creator-playlist-navigation.spec.ts", "auth-navigation.spec.ts", "mobile-layout.spec.ts", "guest-preview.spec.ts", "preview-media.spec.ts", "playlist-design.spec.ts", "landing.spec.ts", "profile-details.spec.ts"],
  outputDir: "./test-results/webkit",
  use: { ...base.use, browserName: "webkit", channel: undefined, launchOptions: {} },
  projects: [
    { name: "webkit-mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "webkit-desktop", use: { viewport: { width: 1440, height: 1000 } } },
  ],
});
