# Coverlane rebrand — 2026-11-30

## Delivered

- Expo-generated iOS app display name and native target: Coverlane.
- Blue-and-black waveform C icon in app, splash screen, website, and Expo project.
- User-visible text, photo permissions, system music album label, share URLs, policies, and public service errors renamed.
- App Store listing name accepted as **Coverlane**; description, support, marketing, privacy and privacy-choices links updated.
- TestFlight groups renamed; existing public invitation retained.
- Website deployed at https://coverlane.vercel.app with all 17 live creator pages. Legacy domain redirects with HTTP 308 and preserves the full path/query.
- GitHub repository renamed to https://github.com/matthewcycmb/Coverlane; local origin updated. Source changes remain in the existing workspace.
- Vercel, Expo and Supabase dashboard display names updated.

## Compatibility

Bundle identifier, Apple app ID, EAS project ID, saved-library/preferences/session keys, backend and storage identifiers remain unchanged. The new `coverlane` URL scheme is registered alongside the existing `songify` scheme. Apple review notes remain byte-for-byte unchanged. Historical artifact and verification paths retain their original names. See [branding](BRANDING.md).

## Verification

- App lint and TypeScript checks passed. Website TypeScript check passed.
- 64 server tests passed.
- 4 browser transport/tab/island tests passed with silent fixtures and muted Chrome.
- Live catalog test passed for all 17 creator pages.
- Production checks passed for the homepage, creator pages, four policy/support pages, new logo, mobile/desktop layout and old shared-track redirect.
- Cloud release **1.0.0 (13)** compiled by EAS: `36dbf442-222f-4071-b795-d3eef1901ba3`.
- Inspected native Info.plist: Coverlane display/name, build 13, original bundle ID, both URL schemes. Native audio queue marker present. Signed app validation passed. Inspected the compiled iOS C icon.
- Installed over the existing app on Matthew’s iPhone 16e; no app uninstall. Device confirms **Coverlane 1.0.0 (13)**.
- Both physical-device UI checks passed: playlist like-count tap/retained Library/island position; island controls and full-player transport. Temporary UI runner removed afterward and app relaunched.
- No laptop audio was played.

## Apple delivery

EAS Submit `d7fbf3cc-2e0f-46b6-a629-e4e558653ff9` completed successfully. Apple processed build 13 as VALID and approved external TestFlight delivery. The build is assigned to the existing public group. App Store submission `600ba6cd-22d2-4b96-94a4-6f8d81a5befb` now contains build 13 and is WAITING_FOR_REVIEW; manual release is retained. The previous build 2 submission was replaced. See [TestFlight status](app-store/TESTFLIGHT.md).

Private verification evidence: `.data/previews/round16/`; native result bundle: `.data/native-checks/round16-coverlane.xcresult`.
