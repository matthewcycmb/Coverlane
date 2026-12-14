# Android verification — December 9, 2026

Coverlane 1.0.0 (1), package `com.songify.prototype`, was built locally and
uploaded to an **unpublished Google Play internal testing draft**. No public
release, tester rollout, purchase, EAS build, or EAS submission was performed.
The installed Expo SDK 58 application, backend, and existing project were reused.

- [Play draft](https://play.google.com/console/u/0/developers/6512066277821805137/app/4972674506492881667/tracks/internal-testing)
- APK: `.data/android-release/Coverlane.apk` (38,558,274 bytes).
- AAB: `.data/android-release/Coverlane.aab` (32,580,608 bytes).
- Both artifacts contain ARM64 only. They are release builds with bundled JS,
  hosted HTTPS networking, no Metro dependency, and no development credentials.

| Artifact | SHA-256 |
| --- | --- |
| APK | `23d7595714447f21ffba999c9ea5af9406df06fae40ae2a97dde3fe297303e6a` |
| AAB | `a6a4047d41a708554c943fdd5c5a25a05298830bc86d2e9f602a4c8513b7c3d7` |

## What changed

The initial code had Apple-only Story export and alternate icons, no Android
Firebase configuration, incomplete native audio queue support, and unsafe
standalone networking defaults. Android implementations now reuse the approved
art, account flows and backend. Six launcher aliases support the existing logo
colors; Media3 exports music/video Stories; release configuration requires local
signing and hosted HTTPS. Android picker recovery preserves account identity and
copies selected media out of the evictable cache.

Native testing exposed two additional defects: muted video sessions captured
hardware media buttons, and Android banner capture produced only 600 pixels on
the test device. The final build releases those silent video sessions and captures
1200-pixel banners. iOS-specific capture scaling and native patches are retained.

## Verification

The final APK was installed on an Android 15 ARM64 emulator and a physical TCL
T434J running Android 16. Both installed APK hashes match the artifact above.
The phone was used only after Matthew made it available; Konvo and device
accounts were preserved. Evidence is under `.data/android-dec9/native/`.

| Area | Evidence and practical limit |
| --- | --- |
| Startup/authentication | Standalone welcome, email QA login, onboarding and persistence tested on emulator; final APK login/persistence also tested on TCL. Google browser consent/cancellation was exercised. A completed Google account login remains unverified. |
| Accounts/library/design | Listener and creator switching, personal playlist creation, Cream theme and Coral logo/icon tested. The chosen theme, icon, account and playlist survived replacement with the final APK. Six alias configurations are validated; every color/device combination was not manually tested. |
| Playback | Final hardware pause/play passed in foreground and background on both devices, with moving covers visible in foreground. Android selects the audio session. Final seek and repeat-one restart passed on emulator. Earlier native checks exercised queue advancement and notification controls. First stream readiness can be slow; rapid-selection timing assertions were not treated as passes. Bluetooth, calls/audio focus, and every OEM battery policy remain untested. |
| Banner | Final native zoom, reset, drag, save and output inspection passed: 1200 × 886, selected red/green crop preserved, crop guides absent. |
| Upload/pickers | Native video selection, square artwork crop, metadata, transfer, processing and completion notice tested using private synthetic media. Final selected files survived deliberate deletion of only ImagePicker cache, then uploaded successfully. Processed audio/video/artwork were nonempty and accessible through authenticated storage. |
| Upload recovery | Final native upload was interrupted at a displayed 53%, backgrounded, and force-stopped. Cold launch restored the paused job and Resume upload completed that same job. The exact resumed wire offset was not captured, so no claim is made that the server still had exactly 53% after termination. JS transport reconciliation tests and Android activity-recreation fixtures also pass. |
| Notifications | FCM token registration and Android `covers` channel tested. Three post-configuration delivery receipts returned `ok`. The resumed upload automatically displayed its completion notification on the backgrounded TCL. One earlier replay of a real completion payload was tapped; it updated the job's `seen_at` and opened sharing. The private QA profile intentionally returns public 404, so its public cover cannot be rendered. |
| Stories | Native Cover + music and Video + music exported playable H.264/AAC, 15-second, portrait 1080 × 1920 assets. Video + music was re-exported from the final APK and read by a separate local receiver through the granted content URI. Earlier native handoff reached Instagram's ADD_TO_STORY intent with URI permission. Signed-in Instagram composer/posting is unverified; nothing was posted. Transparent alpha export remains iOS-only. |
| Links | Native custom-scheme content routing and internal routes exercised. Intent filters restrict verified HTTPS claims to public content. Real local and Play signing fingerprints are prepared in the website association file; HTTPS verification awaits website deployment. |
| Packaging | APK signature and 16 KB ZIP alignment passed; every ARM64 ELF load segment meets 16 KB alignment. AAB signature and official bundletool validation passed. Play accepted the bundle; its only draft review warning was that no testers are selected. |

`npm run lint` and `npm run typecheck` passed after the final native patch.
Focused playback, onboarding, themes, localization, uploads, notifications,
Stories, crop, links and release tests passed. The Android upload UI fixture
passed eight behavior checks; the iOS fixture passed four shared behavior checks.
New filesystem tests exercise real temporary files, cache eviction and cleanup.
The final App Links configuration passed all five Android release tests.

These are not a new native iOS certification. iOS 1.0.0 (43) source and existing
release evidence remain preserved; no iOS prebuild or release was run. Website
changes are limited to the association document; no website deployment occurred.

## Credentials and Google Play

Matthew confirmed Play's required Developer Program Policy and US export
declarations before app creation. The draft is named
`1.0.0 (1) - Android verification` in account `YiHyunPark`.

The local upload certificate SHA-256 is
`39:E5:7D:4D:6A:67:12:45:D7:E6:3F:5C:06:F5:E0:E3:16:F4:54:C4:9E:6B:B5:90:7A:E8:F6:F4:8D:84:46:38`.
Play's App Links snippet gives app-signing SHA-256
`3A:BF:16:89:C4:6A:4A:EA:3C:3A:56:51:C0:7C:AB:34:B3:BF:76:E5:B7:73:48:59:CD:A6:95:DA:2F:73:AA:97`.
Both are in `website/public/.well-known/assetlinks.json`. The locally signed APK
cannot be updated in place by a differently Play-signed APK; plan a test-app
uninstall or use a Play-signed install before accumulating important local data.

Firebase uses the existing project `cool-ocean-516400-g2`, free Spark plan,
Analytics off. The FCM-only sender has only Firebase Cloud Messaging API Admin.
Matthew approved a temporary project-only key-creation policy exception; the
original inherited **Enforced** policy was restored after creating one key.
He separately approved storing that key with the existing Expo Push service.
Build/submit credentials were not uploaded, and iOS APNs was not changed.
Private signing and sender files remain ignored, mode 600, and must be backed up
securely outside Git. See `docs/android-release.md` for paths.

## Before Google Play distribution

1. Select internal testers and authorize the private rollout separately. The
   current draft is not available to testers or the public.
2. Finish store assets/listing, privacy and Data safety, content rating, audience,
   app-access instructions, and media-playback foreground-service declarations.
   Use a dedicated review account, not the temporary QA account used here.
3. Deploy the prepared HTTPS asset association and verify App Links against a
   Play-signed build. Complete real Google login and signed-in Instagram composer
   checks, plus broader playback/audio-focus and interruption testing.
4. Resolve the existing music-rights issue register before production. Owner
   policy declarations and upload attestations are not rights clearance.
5. This new app's Play dashboard requires a closed test with at least **12 opted-in
   testers for 14 days** before applying for production access. Production rollout
   is outside this task.

## Working tree and storage

The dirty working tree was preserved without commits, resets, cleaning or stashing.
The initial 883-file source inventory has zero missing files; changes are scoped
to Android/shared platform handling and verification. Baseline hashes, narrow
backups and final evidence are retained under `.data/android-dec9/`.

Storage was recovered through coordinated deletion of regenerable caches and
unused native tooling, including the other session's inactive iOS runtime and
completed build intermediates. Shared Gradle dependencies, Gradle 8.14.3,
platform-tools/build-tools 36, credentials, source and signed releases were
preserved. Coverlane's compiler SDK/NDK and completed build intermediates were
removed only after preserving the final APK/AAB, mapping and native symbols.
Rebuilding requires restoring the documented tool versions and free disk space.

All three completed synthetic uploads and the cancelled preparation job were
cleaned up after verification. The private creator, auth account, creator grants,
upload jobs, device bindings and onboarding row were confirmed absent. Both
devices returned to welcome through the normal Sign out flow; the TCL's test
notification and temporary debug files were removed. The APK remains installed
on the TCL, ready for Matthew to sign in.

The emulator was shut down and its temporary 3.3 GiB runtime image removed;
its AVD data, final artifacts, mappings, native symbols and test evidence were
preserved. Final available disk space was approximately **6.0 GiB**. Restoring an
emulator image is required before launching that AVD again.
