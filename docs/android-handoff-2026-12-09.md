# Coverlane Android handoff — December 9, 2026

## Task and scope

Matthew wants a new Codex session to work on the **Android build of Coverlane**. His earlier mention of Konvo was corrected. Open the existing working directory:

`/Users/matthewchan/Songify/Songify`

Audit Android readiness, implement the necessary platform work, and verify an installable APK based on the current iOS product. Prepare release configuration where appropriate; public Google Play publication is a separate action. This handoff session performed research and checks only: it did not build Android, deploy changes, or alter Konvo.

The user prefers conservative usage, necessary tests, and autonomous progress. Ask only for genuinely missing access or consequential unresolved decisions, continuing independent work.

## Verified baseline

| Item | Current state |
| --- | --- |
| Git | Branch `main`, HEAD `4922536`, “fix: preserve website build inputs in monorepo deployments” |
| Working tree | Many modified/untracked files contain the latest implementation. HEAD alone is incomplete. |
| Dependencies | npm / `package-lock.json`; installed `node_modules`; no Bun lock |
| Framework | Expo `~58.1.0`, React Native `0.88.1`, React `19.3.0`, Expo Router `~58.0.33` |
| Native directories | `ios/` exists; `android/` does not |
| Identity | Coverlane; legacy slug `songify`; Android package/iOS bundle ID `com.songify.prototype` |
| Schemes | `coverlane`, `songify`; auth callback `coverlane://auth/callback` |
| Expo project | Owner `matthewasherelols-team`; ID `ab06d0a6-db43-4781-9d05-8381c6a93606` |
| iOS baseline | Documented release `1.0.0 (43)`, direct App Store Connect upload Dec 8, approved/in testing with Coverlane Device Testing |
| Android status | No Android build, signing registration, Play listing, device launch, or push delivery verified in this handoff |

Preserve all existing edits and untracked implementation files. Do not reset, clean, replace, or create a checkout that silently loses them. Coordinate shared files with any ongoing iOS session. Do not rename the package, schemes, backend or Expo project without checking existing Android registrations and signing.

## Source-of-truth reading map

Start with `AGENTS.md`, `package.json`, `app.json`, `eas.json`, `.easignore`, and `README.md`. Read these existing documents as needed rather than duplicating previous research:

- Current release/evidence: `docs/app-store/TESTFLIGHT.md`, private `.data/testflight-uploads-dec8/`.
- Creator uploads, processing, limits, push and costs: `docs/creator-cover-uploads.md`.
- Branding: `docs/brand-assets.md`, `docs/BRANDING.md`.
- Onboarding: `docs/mobile-onboarding-implementation.md`.
- Creator identity/cropping: `docs/creator-accounts.md`, `docs/creator-identity-and-banner-crop.md`.
- Sharing/startup: `docs/native-startup-and-story-sharing.md`, `docs/song-story-video.md`, `docs/story-sharing.md`.
- Playback: `docs/playlist-playback-reliability.md`, `docs/native-video-playback-repair.md`.
- Auth/links/backend: `docs/google-signin-branding.md`, `docs/external-content-links.md`, `docs/supabase-deployment.md`.
- Existing legal flows: `docs/legal-implementation.md`, `docs/songify-legal-launch.md`.
- Localization: `docs/korean-localization.md`.

Before Expo/RN API changes, recheck the installed major and use [SDK 58 documentation](https://docs.expo.dev/versions/v58.0.0/) and the [Expo documentation index](https://docs.expo.dev/llms.txt), as required by AGENTS.md. Use `npx expo install` for compatible native dependencies. Do not upgrade the SDK or run broad dependency fixes speculatively.

Optional skill for difficult reproducible bugs: `/Users/matthewchan/.agents/skills/diagnose/SKILL.md`. Use the handoff skill when leaving a session. Creator outreach/Gmail/Instagram imports are outside this task.

## Product behavior to carry across

Later December 9 update: Matthew restricted the public catalogue to 27 selected creators. See `docs/catalog-permission-restriction.md`; preserve those restrictions and do not republish the previous catalogue during Android work.

Preserve the existing UI, C/play logo, themes and logo-color choices, listener onboarding, Google/email sign-in, creator identity, library/search/playlists, audio/video covers, artwork/banner cropping and sharing.

The creator upload flow already exists: choose a phone video, add song title/original artist, select and crop artwork, upload through authenticated TUS, process on the hosted worker, publish, then show **Share to Instagram Story**. Background completion message:

> Your cover is ready 🎶
>
> “[Song title]” is live on Coverlane. Tap to share it to your Story.

The initial transfer currently needs the app active and can be resumed after interruption. Server processing continues after transfer completes. Do not describe resumable transfer as guaranteed continuous background uploading.

Reuse the existing authenticated backend/worker, ownership checks, rights attestation, limits and cost controls. An attestation does not itself grant underlying song rights. Details belong in the upload/legal docs.

Apple push is now enabled and physically verified on iPhone; earlier instructions to leave it disabled were superseded. Preserve it. The iOS verification evidence is not Android certification.

## Confirmed Android gaps and audit priorities

| Area | Evidence and required next step |
| --- | --- |
| Generated project | `android/` is absent. Use Expo/CNG and config plugins; do not handcraft it or run a clean prebuild across iOS. |
| Story video | `modules/coverlane-story-video/expo-module.config.json` lists only Apple; exporter implementation is Swift. `src/lib/story-platform.native.ts` loads it optionally. `StoryShareSheet.tsx` hides video/transparent modes when unavailable. Static sharing has a fallback; Android video-with-music parity is not implemented/verified. |
| Launcher icon | `modules/coverlane-app-icon` is Apple-only. `src/lib/app-icon.tsx` only loads the native module on iOS; Android persists in-app logo color without changing the launcher icon. Implement Android support where feasible and keep capability messaging accurate. |
| Branding assets | No Android adaptive icon is configured in `app.json`. Inspect existing `assets/android-icon-*.png` for current branding before using them. |
| Audio | `src/lib/player.tsx` uses Expo audio playlists with fallbacks for absent patched methods, including `replaceSources` and `replaceUpcoming`. Queue/session/video patches in `plugins/` target iOS. Verify Android rapid skipping, queue edits, repeat, seek, background playback, system controls and audio focus. |
| Build patch portability | `scripts/apply-native-patches.cjs` runs on every install and verifies iOS dependency source patches. Ensure Android installs/builds can execute it without damaging existing iOS fixes. |
| Push | `src/lib/cover-notifications.ts` already creates Android channel `covers`. No `android.googleServicesFile` is configured. Firebase/FCM credentials are unverified. Inspect existing registrations first; APNs does not configure Android push. |
| Token rotation | Preserve the Dec 8 fix: reuse the native token received by the token-change callback, rather than requesting another token inside that callback. Test: `server/tests/cover-notification-registration.test.mjs`. |
| Authentication | Google uses existing Supabase browser OAuth. Test Android return-to-app, cancellation, persistence and logout. Native Apple sign-in explicitly rejects non-iOS; ensure Android only presents appropriate available methods. |
| Links | No Android `intentFilters` in `app.json`. Test custom schemes; configure verified website links using the real package/signing fingerprint. Check cold/warm routing and routes after authentication. |
| UI | `src/components/Glass.tsx` gates native glass to iOS. Verify fallback, safe areas/system bars, keyboard, back behavior, themes and large text. Predictive back is currently disabled. |
| Upload/pickers | Check Android picker URIs, permissions, crop, progress, pause/resume/relaunch, processing and ready-to-share routing with actual media. Avoid unnecessary camera/microphone permissions. |
| Networking | `src/lib/api.ts` falls back to a development host/localhost without `EXPO_PUBLIC_API_URL`. Android currently allows cleartext traffic. Verify release uses hosted HTTPS and distinguish development configuration from release needs. |

For Android push, use the [official FCM credentials guide](https://docs.expo.dev/push-notifications/fcm-credentials/). Firebase Android app configuration and private service-account credentials are different files. Never bundle the private key. Preserve permission-denied status handling, account binding, foreground suppression, receipts and notification tap navigation.

## Machine and setup

Disk space fell from about 1 GiB to **120 MiB free** during this handoff; Codex briefly could not save a document. Recheck before any installation/build. Avoid large SDK downloads, emulators or local Gradle builds until sufficient space exists. Preserve source, credentials, signed releases and useful evidence during cleanup.

Observed tools (recheck):

- Node `v24.13.0`; dependencies already installed.
- SDK `/Users/matthewchan/Library/Android/sdk`, platform `android-36`, build tools `35.0.0`/`36.0.0`, NDK `28.2.13676358`.
- `adb` not on default PATH; device availability not checked.
- Default Java is Oracle 24. Temurin 21 exists at `/Users/matthewchan/Library/Java/JavaVirtualMachines/konvo-temurin-21.jdk/Contents/Home`. The directory name is historical; select the JDK required by Coverlane's generated Gradle/AGP versions.

Initial commands:

```sh
cd /Users/matthewchan/Songify/Songify
git status --short
node --version
df -h .
npm run lint
npm run typecheck
```

With suitable network/tool access, run `npx expo-doctor` and investigate actual findings. Do not blindly apply `expo install --fix`. Expo account/project inspection: `npx eas-cli@latest whoami` and `npx eas-cli@latest project:info`. Do not dump credentials.

For device tools in the current shell:

```sh
export ANDROID_HOME=/Users/matthewchan/Library/Android/sdk
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
adb devices -l
```

`npm run android` runs `scripts/dev.mjs --android`: it initializes local pairing settings, starts/checks the local Node service on port 8787, and launches Expo's dev server. It is not a native compile or standalone release. Inspect `scripts/dev.mjs` and `scripts/setup.mjs` first. Expo Go cannot validate the custom modules. If using a development client, check/install compatible `expo-dev-client`; it is not currently listed.

## Build configuration for the next session

`eas.json` has preview/production and iOS verification profiles. Production specifies hosted networking and disables dotenv loading; preview does not inherit these settings. There are no explicit Android-only profiles or Android submission configuration.

A proposed addition under `build` (not applied in this handoff), after checking inherited settings:

```json
{
  "android-preview": {
    "extends": "production",
    "distribution": "internal",
    "autoIncrement": false,
    "android": { "buildType": "apk" }
  },
  "android-production": {
    "extends": "production",
    "android": { "buildType": "app-bundle" }
  }
}
```

Check existing remote Android versionCode/signing; do not assume iOS build number 43 is Android's versionCode. Inspect actual build inputs and `.easignore`, which excludes generated native projects/private files and includes selected shared modules.

After fixing prerequisites, an Android test build would use:

```sh
npx eas-cli@latest build --platform android --profile android-preview
```

Use an APK for direct installation and an AAB for later Google Play distribution. See [Expo's APK guide](https://docs.expo.dev/build-reference/apk.md). Check available quota/cost before choosing cloud versus local. The user's prior direct Apple-upload preference concerned iOS, not a framework change or prohibition on Android EAS builds. This handoff launched no cloud builds.

Reuse existing backend and schedules. Do not run outreach/import workflows. iOS re-signing scripts cannot build Android. Never include private service keys, local admin/pairing tokens or `.env.local` in releases.

## Verification and delivery

1. Give a brief readiness audit separating confirmed problems from unknowns, then implement.
2. Run lint/typecheck and meaningful focused tests. Relevant tests include `cover-notification-registration.test.mjs`, `cover-upload.test.mjs`, `story-share.test.mjs`, `story-preparation.test.mjs`, `app-icons.test.mjs`, `banner-crop.test.mjs`, and `content-links.test.mjs` under `server/tests/`. Select according to changed behavior.
3. Produce an APK. Record package, version/versionCode, signing identity, source state and build artifact/link. Verify standalone launch without Metro or the Mac's local API.
4. Verify on available Android hardware/emulator: cold start, auth/onboarding, themes, creator switching, library/search, playback/queue/background controls, crop, real upload/resume, push registration/delivery/tap, deep links, Story sharing and launcher branding. Report untested cases and unsupported fallbacks clearly.
5. Preserve iOS behavior; run relevant checks for shared changes without rebuilding/releasing iOS unnecessarily.
6. Use isolated QA data/synthetic media for live upload checks and remove only test-created data. Do not post Stories or send messages.
7. Deliver the APK/install link, test evidence, remaining limitations and specific access blockers. Prepare Play configuration when appropriate; public publication is separate.

Handoff-session verification: `npm run lint` and `npm run typecheck` completed successfully. No Android build/device testing was performed.
