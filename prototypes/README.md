# Coverlane onboarding preview

Open `coverlane-onboarding.html` directly in Chrome. It is a self-contained, offline HTML preview based on the current iOS onboarding source, synchronized on December 6, 2026. The manual music-preferences step has been removed from both the preview and the app source. The desktop sidebar jumps to individual screens; a phone-sized browser shows the flow full screen.

## Source of truth

The current app defines the wording, dimensions, assets and interactions:

- `src/screens/OnboardingScreen.tsx`: welcome, account details, verification, login/recovery, notifications and route order.
- `src/components/OnboardingPicker.tsx`: birthday/gender sheet and Cancel/Done behavior.
- `src/components/OnboardingDiscovery.tsx`: artist and cover choices, search and collapsing title.
- `src/components/OnboardingPlaylist.tsx`: first-playlist creation, naming, previews, selection and completion.
- `src/components/ThemePicker.tsx` and `src/lib/app-themes.ts`: six themes, carousel, colors and Continue action.
- `src/components/AppIconPicker.tsx` and `assets/app-icons/catalog.json`: six app icons, independent of the theme.
- `src/components/OpeningFade.tsx` and `src/lib/onboarding-state.ts`: opening fade, 260 ms page fades and 1.8-second Great picks transition.

## Flow

1. Welcome → email → password → birthday → gender → name/terms → email verification.
2. Notifications → choose at least three artists → optional cover styles.
3. First playlist → name → add at least three songs → Great picks → playlist ready.
4. Pick your look → Make it yours (app icon) → Start listening.

Google/Apple previews lead to birthday, gender and name before notifications, matching the app's authenticated onboarding gate. Login includes Forgot your password → reset code → new password. Both the artist-screen Create playlist shortcut and the cover-screen Done button open first-playlist creation directly. Back returns to the originating artist or cover screen and preserves those choices. Theme selection and icon selection are independent; Back preserves the theme, while an unsaved icon choice is discarded as in the app.

Regional music discovery uses device region and language as initial recommendation signals, then adapts to listening and explicit artist/cover choices. The native app passes these signals through `src/lib/taste.tsx` to the regional recommendation fallback in `supabase/functions/_shared/region-preferences.ts`. They are locale preferences, not a verified location of download. The offline HTML uses its existing sample tracks and selected artists/styles. The app now skips the manual preference screen too: saved `languages` progress and old routes resume at playlist creation without losing artist/cover selections. Optional music preferences remain in Settings. The visual color-theme picker is separate and remains available.

The preview also mirrors the native gender options, picker cancellation, circular logo, safe-area spacing, account fields, playlist-name Back button, four-cell artwork mosaic, song preview bar and notification layout. It embeds the app's actual nine cover-style images, six icon images and current theme palettes.

## Preview boundary

This remains a local design preview: no account is created, no OAuth provider is contacted, no email is sent and no OS setting is changed. Use an example email and any 6–8 digits for verification; the resend countdown and password recovery are simulated. Values stay in memory and reset on reload. Browser keyboards and native system dialogs cannot be reproduced exactly in HTML.

The artist/song picker retains its existing 15-creator sample snapshot with embedded imagery and real AAC previews. It does not mirror changes to the live catalog or the server's personalized recommendation ranking. The post-onboarding Home is an illustrative destination, not a complete copy of the native app. Artist and song selection requirements remain unchanged.

Audio starts muted and only plays after an explicit preview click. The desktop review panel has an Unmute previews control; automated checks force all playback silent. Audio stops on leaving song selection, hiding the tab or restarting. Artist and audio assets from the earlier prototype remain unchanged. The app-source removal is a follow-up to the HTML update; existing TestFlight installations need a new build to receive it. The website is unchanged.

## Verification

```sh
npx playwright test --config playwright.onboarding.config.ts --trace off
npm run lint
npm run typecheck
```

Browser checks cover complete email and social-preview paths, validation, date/gender cancellation, verification and recovery, direct playlist creation from artists or cover styles, preview/add separation, theme/icon selection and Back behavior, keyboard controls, offline assets, muted playback, and layouts at 320×568, 390×844, 430×932 and 1440×603. The runner starts a local static server; no application backend is needed.

The earlier sync's logs, before-copy and screenshots are stored privately under `.data/previews/onboarding/current-app/`; this revision's logs are under `.data/previews/onboarding/remove-preferences/`. Mobile screenshots are under `.data/previews/onboarding/`.

Verified December 6, 2026: **17 browser scenarios passed in 46.2 seconds**, including direct playlist entry from artists and cover styles, selection preservation on Back, and all four viewport sizes. Expo lint, TypeScript, embedded JavaScript syntax and whitespace checks passed. The updated Chrome preview was also checked visually. Disable traces for this asset-heavy standalone HTML to avoid large trace archives.

The native app follow-up passed all **18 onboarding-state, onboarding-recommendation and regional-recommendation tests**, plus lint and TypeScript. These include resuming old language-step progress without losing selections. Logs are under `.data/previews/onboarding/native-remove-preferences/`. Run with `node --test server/tests/onboarding-state.test.mjs server/tests/onboarding-recommendations.test.mjs server/tests/duration-region.test.mjs`. No new TestFlight build was uploaded for this change.
