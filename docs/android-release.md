# Coverlane Android

Android uses the same Expo SDK 58 / React Native 0.88 application and hosted
Supabase services as iOS. At Matthew's request, builds run **locally**, with
Google Play Console upload instead of EAS Build/Submit. Do not publish a public
release as part of verification.

The signed 1.0.0 (1) APK and AAB are in `.data/android-release/`. On December 11,
the existing AAB and listing were **submitted for review on Closed testing –
Alpha**. Play's submission activity records submission 1 as **In review**.
Managed publishing is **on**; nothing was published publicly. The earlier
internal-testing draft remains separate. See [December 11 submission](android-play-review-2026-12-11.md)
and [December 9 verification](android-verification-2026-12-09.md) for evidence,
artifact hashes, tested devices, and remaining release work.

## Local release inputs

- Package: `com.songify.prototype`; schemes: `coverlane`, `songify`.
- Android version name: `1.0.0`. Android version codes are independent of iOS's
  `43`; check Play Console before choosing the next code.
- JDK 21, the SDK/NDK requested by the installed React Native/Expo Gradle plugins,
  and enough free storage for native dependencies and an ARM64 emulator.
- Private signing JSON (ignored): `.data/android-signing/credentials.json`, or
  `COVERLANE_ANDROID_SIGNING_FILE`. Fields: `keystorePath`, `storePassword`,
  `keyAlias`, `keyPassword`. Keep this file and its keystore backed up securely
  outside Git. Never regenerate an already registered key.
- Firebase **Android client configuration**:
  `.data/android-signing/google-services.json`, or `GOOGLE_SERVICES_JSON`.
  It must contain package `com.songify.prototype` in the existing Coverlane
  Google project `cool-ocean-516400-g2`. A service-account private key is a
  different file and must never enter the mobile build.

```sh
npm run lint
npm run typecheck
node --test server/tests/android-release.test.mjs server/tests/cover-notification-registration.test.mjs
# Select the installed JDK 21 and ANDROID_HOME in your shell first.
node scripts/build-android-local.mjs
```

The script strips local/public development environment values, disables dotenv,
sets the existing HTTPS backend, generates **only Android**, and runs local
Gradle to produce `.data/android-release/Coverlane.apk` and `Coverlane.aab`.
It defaults to ARM64 to conserve build storage. Additional architectures can be
specified with `COVERLANE_ANDROID_ARCHITECTURES`. It never submits either file.
Gradle and Ninja concurrency are capped for this 8 GB workstation. After a
compiler failure, `--gradle-only` reuses the generated project and completed
tasks; omit that flag after changing app config, plugins or native dependencies.
The Android config plugin refuses release tasks without private release signing
or with development networking. Generated `android/` stays ignored; changes
belong in config plugins and local Expo modules.

## Platform behavior

- Approved icon art and all six colors are reused unchanged. Launcher aliases
  change the Android launcher icon while the main activity retains OAuth and
  content deep links. Android 13+ switches aliases atomically without killing
  the app; launchers may refresh their cached icon asynchronously.
- The guarded SDK 58 Android audio patch replaces a queue atomically, edits only
  upcoming items, reports source identity/play intent/errors, and replays ended
  items from both app and system controls. Existing iOS patches remain intact.
  Muted foreground video players release their basic Media3 sessions so cover
  animations cannot steal headset/media buttons from the audio playlist.
  `expo.autolinking.android.buildFromSource` explicitly includes `expo-audio`
  and `expo-video`;
  otherwise SDK 58 links its bundled AAR and silently omits source patches.
- Android Story export uses Media3 1.9.1 (matching expo-audio/video) to produce
  1080×1920 H.264/AAC, up to 15 seconds, with the selected song's audio. Moving
  covers are aspect-filled into the measured rounded card bounds. Opaque Artwork,
  Blue and Midnight styles support music; transparent HEVC-alpha export remains
  an iOS capability. Failed video exports report an error, never a silent image.
- Android checks Instagram's installed package and hands off content URIs with
  read permission. Temporary share files remain available for ten minutes after
  chooser selection; abandoned exporter jobs expire after one day. No Story is
  posted automatically. A copied Link sticker is still a user action in Instagram.
- The system photo picker avoids broad media, camera, and microphone permissions.
  Upload selection restores its account-scoped draft and pending picker result
  after Android activity recreation. Selected Android files are immediately copied
  out of the evictable picker cache. Replaced copies and successfully staged drafts
  are removed; abandoned copies expire after 24 hours on a later form visit.
  Initial transfer remains foreground-only;
  saved TUS uploads can resume after interruption/relaunch. Processing continues
  on the existing hosted worker.
- Android banner capture requests 1200 output pixels directly. iOS retains its
  device-scale conversion; both paths preserve the displayed banner aspect ratio.
- Completion notifications use Android channel `covers` and the existing
  authenticated token binding/receipt/tap flow. Firebase client configuration and
  sender credentials are both needed; iOS APNs configuration is preserved.

### December 9 setup status

Firebase was enabled on existing project `cool-ocean-516400-g2` under the free
Spark plan, with optional Analytics off. Its Android client is registered as
`com.songify.prototype`; the client JSON is stored in the ignored signing folder.
The dedicated `coverlane-android-push` service account has only the Firebase Cloud
Messaging API Admin role. With Matthew's explicit approval, a temporary
project-only exception to `iam.disableServiceAccountKeyCreation` allowed creation
of one sender key. The original inherited policy was restored and verified as
**Enforced** immediately afterward. The key is stored privately in
`.data/android-signing/fcm-sender.json` (mode 600), outside Git and the app bundle.
Matthew separately authorized attaching it to the existing Expo Push service;
no EAS build, submission, Android signing-key upload, or APNs change was made.
The first pre-configuration QA push failed with `InvalidCredentials`; a subsequent
real upload received an `ok` delivery receipt. A replay of that completion payload
displayed on the physical TCL and its tap was acknowledged by the backend.

The existing Google/Supabase web OAuth client and callback remain unchanged.
The Android SDK/NDK match the installed React Native version: compile SDK 37,
target SDK 36, Build Tools 37.0.0, NDK 27.1.12297006, JDK 21 and Gradle 9.4.1.

## App Links and Google Play

`website/public/.well-known/assetlinks.json` contains both the real local APK
signing fingerprint and the **app signing** SHA-256 fingerprint obtained from
Coverlane's Play Console entry (the upload certificate is different). Serve it on
`https://coverlane.app/.well-known/assetlinks.json` without a redirect. An app
intent filter alone does not establish verified links. Website deployment is
a separate action; custom schemes continue to work without this association.

The verified AAB is submitted on Closed testing – Alpha in the existing developer
account. Store listing, privacy/data-safety, content-rating, audience, private
review access, ads/advertising ID, government, financial and health declarations
were completed. Play accepted the review submission; any further reviewer
requests, including foreground-service evidence, remain to be addressed if raised.
Matthew is handling tester membership. Production access still requires the
account's qualifying closed test (12 opted-in testers for 14 continuous days)
and Google's production-access decision. Keep approval and rollout separate.
Use the actual verified behavior and existing legal issue register when filling
declarations; implementation checks are not a rights clearance or policy approval.

## Evidence

This session's source hashes, narrow pre-edit backups, configuration and test logs
live under `.data/android-dec9/`. Preserve all pre-existing iOS/website source
edits and release evidence. Native compilation/device evidence must be recorded
before calling Android verified; lint, typechecking and JS tests alone are not
native certification.

The dedicated `Coverlane_API_35` ARM64 emulator uses serial `emulator-5580`.
Always select it explicitly; the connected TCL belongs to another project.
Start a song with its moving cover visible, then run:

```sh
node scripts/verify-android-media-controls.mjs
```

This checks Android's selected media-button session and dispatches hardware pause
and play commands. The original APK failed this check because a muted video
session owned media buttons. A passing notification-button test is insufficient.

Private QA profiles use `reviewOnly: true` and remain absent from public catalog
and media routes. Their completion notice can be verified, but public Story
loading intentionally returns 404. Verify exported music/video using an existing
public catalog track; never expose a QA profile just to bypass that restriction.
