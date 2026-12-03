# Coverlane public TestFlight

- Public invitation: https://testflight.apple.com/join/dhdDe69J
- App: **Coverlane**, Apple app ID `6840829973`.
- External group: **Coverlane Public Beta** (`4043bf00-8c75-40f5-bcea-1182308e0fb7`). The invitation remains enabled, with no tester criteria or tester limit.
- Internal group: **Coverlane Internal**.

## Current delivery

Build **1.0.0 (21)** is installed and verified on Matthew’s iPhone 16e, processed as **VALID** by Apple, and **APPROVED** for external TestFlight testing. It is assigned to both Coverlane Public Beta and Coverlane Internal. External state is **IN_BETA_TESTING**, and automatic notifications are enabled. Verified **2026-12-02 05:05 UTC** (December 1 locally).

It includes matching Reel videos when changing songs, playback recovery on slow connections, the brief opening fade, draggable Liquid Glass menus, personalized recommendations, Instagram Story sharing, and a Library divider separating personal playlists from the creator catalog. The new `nbdrummerr` profile contains **449 songs** and is already live in the shared mobile/web catalog without requiring this update.

- Uploaded directly with Apple's `altool`, using local distribution signing; no EAS build or paid upgrade.
- Apple build / delivery ID: `aa72fd7f-b454-4772-89c6-5c35bc3230a4`.
- Package: `.data/testflight-21/Coverlane-1.0.0-21.ipa`, SHA-256 `11a40383d40274e76cc81238a6d60c422c0b9ab666caf1b622103de9c34c28c4`.
- The existing public invitation is unchanged. Group membership was read back for both beta groups.
- The App Store version remains attached to build **13** (`72c59e23-b7ee-4e90-a21c-84818f6b1349`). Both App Store and TestFlight review notes were compared against the pre-upload baseline and are unchanged. Only TestFlight's build-specific **What to Test** was updated.

At Matthew's request, the phone installation was explicitly deleted and reinstalled, then signed out locally. A physical-device test verified the welcome screen immediately and after terminating/reopening the app. The cloud account was not deleted.

## Verification

Lint, typecheck, **220 application tests**, the existing native queue/network checks, and the physical-iPhone reinstall/sign-out check passed. The distribution package preserves all 162 checked resources and the Mach-O UUIDs of the phone-tested build. Its JavaScript bundle SHA-256 is `4a9c6374f875ecb68cee4620fd151c0bfaccd6a90c91b3ed9a5dc1776c855a16`. See [Video and Library verification](../video-next-and-library.md).

The creator import verified all **1,348 media files**, matching song IDs/order in mobile and web catalogs, and real Kimi browser previews with loaded artwork. A database timeout exposed by the 449-song publication was fixed by migration `20261203062000_music_index_linear.sql`: eligibility is computed once during recommendation-index cleanup. The deployed 450-song rollback fixture completed in **42 ms**, versus **9.29 seconds** before the fix. Tests cover unchanged and replacement audio, removal/eligibility rules, and private access; existing recommendation SQL checks also passed.

Apple's only upload warning was the future SDK deadline: starting April 2027, uploads will require iOS 27 SDK or later. This build uses iOS 26.5 SDK and was accepted as VALID and approved for testing.

Private delivery evidence is in `.data/testflight-21/`, including `package-verification.json`, `final-status.json`, `groups-after.json`, and `phone-reset-verified.xcresult`. Creator evidence is in `.data/outreach/nbdrummerr/`. Signing material remains local and is excluded from the repository and deployment.

## Previous delivery

Build **15** was approved and delivered through EAS Submit `6ad4a933-6abc-404b-a37a-5d3a67dee311`; Apple build ID `516c0e11-0503-4216-b8e7-b6be3e340254`. Its historical evidence remains in `.data/previews/round18/testflight/` and [Library recovery verification](../round18-library-recovery.md).
