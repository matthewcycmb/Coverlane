# Onboarding selection refinement — December 1, 2026

## Request and diagnosis

Reference: Matthew's 08:23:40 onboarding recording, the 08:29:59 cover-selection screenshot, and `prototypes/coverlane-onboarding.html` as inspected in Kimi.

- Every mounted onboarding route calculated cover recommendations whenever selected artists changed. This work was unnecessary for a preference picker and delayed tap feedback.
- Selection updates read the last rendered array. Three synchronous taps could overwrite each other. The original export reproduced this: toggling three initially selected artists left two selected instead of zero.
- The earlier onboarding reset moved progress back to birthday but preserved the previous artist/cover arrays. Those choices were restored into the new pass.
- Cover thumbnails came from live catalog classification. Missing style matches produced empty colored tiles; images that did match were faded over colored backgrounds.
- The artist heading's first line could wrap, and the title container clipped the extra line.
- OAuth completion could skip birthday based on old user metadata, even without saved onboarding progress.

## Changes

`OnboardingDiscovery` owns the picker and memoizes its individual tiles. The provider applies functional selection updates, so rapid taps accumulate correctly. Recommendation generation remains in the personalized music experience, outside the picker.

Fresh/restarted early onboarding has empty selections. A listener resuming an interrupted selection or playlist step retains their real progress. New authenticated accounts default to birthday; a completed account still returns to Home.

All nine cover photos are bundled from the approved HTML, byte-for-byte identical. They use square crops, neutral black shading, white titles and labels. The footer's decorative layer does not intercept taps. Both headings use the requested line breaks. Selection state is exposed to native and browser accessibility APIs.

The welcome OAuth spinner is removed while duplicate-request protection and errors remain. Great picks displays for at least 1.8 seconds, concurrent with the real playlist save. Slow saves do not incur an extra 1.8 seconds, and errors remain retryable.

## Motion reference and limits

Kimi inspection of the supplied [Spotify onboarding reference](https://mobbin.com/explore/flows/2ca9968b-a50d-4910-89e7-e894023d7d21) exposed still screens, not a playable recording or timing specification. Exact Spotify easing/timing cannot be established from those images.

The current HTML uses a 260 ms opacity transition with a small directional offset and `cubic-bezier(.22,.68,0,1)`. Native onboarding uses one consistent 260 ms stack fade, including the authentication callback, with no additional slide or artificial transition wait. Entry into Home uses the HTML's easing. Reduce Motion disables these fades. This is a documented match to the requested fade behavior and prototype duration, not a claim of verified proprietary Spotify motion parameters.

## Verification

- 124 automated server/state/catalog checks passed; lint and TypeScript checks passed.
- Real disposable accounts exercised birthday, gender, name, artist/cover selection, first-playlist saving and Home completion. Both restarted and brand-new accounts were checked, including a new account with previously populated provider metadata.
- Three rapid artist taps and three rapid cover taps preserved all three choices. Indie also toggled with networking disabled. All nine bundled photos loaded.
- Four-times-throttled Chrome measurement: artist selection feedback was 207.7 ms before and 21.7 ms after. This is a browser comparison, not a native-device latency guarantee.
- Great picks remained visible for approximately 1.82 seconds. Exactly one playlist with the three chosen songs was persisted. An injected save failure stayed on Great picks, exposed a retry, and then completed successfully without duplicate playlists.
- The Reduce Motion pass completed successfully. No browser runtime errors were observed. Laptop audio remained muted.
- Artifact and visual evidence: `.data/onboarding-refinement/`.

EAS build `7b7f9c24-2efa-44b7-ba0b-fc4943758d7f` completed and was installed in place on iPhone 16e using the existing exact-bundle signing profile. Native queue symbols and code signatures were verified. The device reports version 1.0.0, embedded build 13; this verification build was not uploaded to TestFlight.

The physical iPhone test passed in 95.9 seconds at 09:00 Pacific. It verified birthday routing, empty artist choices, both full headings, Indie/Remixes taps, the Great picks screen, first-playlist persistence, Home and cold relaunch. Backend verification found exactly one playlist with three songs, three selected artists and two selected cover styles. Captures in `.data/onboarding-refinement/native-final-images/` were visually compared to the HTML: all nine images, three-column geometry, labels, white search field and neutral shading are present, with native safe-area spacing.

The first harness attempt stopped at iOS's Save Password system sheet; dismissing that prompt in the harness resolved the interruption. No product change was needed for that test failure. The isolated QA account/app were removed; the listener's existing account and library were retained.

Google/Apple account-consent prompts require the user's approval; fresh provider consent is not claimed by the disposable-account tests.

## TestFlight packaging

The verified EAS artifact was packaged as version 1.0.0 (16) for TestFlight. The original store profile predated Sign in with Apple and was invalid after capability changes, so a fresh App Store profile was created for the existing bundle and distribution certificate. The new signature includes Apple sign-in and production push notifications, with debugging disabled.

All 158 non-signature resources match the device-tested app. Every re-signed Mach-O retains its compiled UUID. The only release changes are the build number, provisioning profile and signatures. Signature verification, lint and TypeScript checks passed. EAS's remote iOS build counter was synchronized to 16 to prevent a duplicate on the next production build.

Submission `990f80e9-2c34-4a0b-9f46-bae1a1c24b86` was scheduled through EAS Submit. When its queue estimate reached approximately 64.7 minutes, the queued job was cancelled and the identical signed archive was sent through Apple's official `altool --upload-package` uploader with the existing App Store Connect API key. No additional build or code changes were made. Packaging and processing evidence is saved in `.data/onboarding-refinement/testflight/`.

Apple accepted the 16,244,940-byte archive with no upload errors. Delivery/build ID: `4af4d6a6-64c9-4431-937d-68962dc78167`. Apple confirmed version 1.0.0 (16), processing VALID, beta review APPROVED and external state IN_BETA_TESTING. The build is assigned to Coverlane Public Beta and Coverlane Internal; automatic tester notification is enabled. The existing public invite remains https://testflight.apple.com/join/dhdDe69J . Build-specific testing instructions describe the onboarding and Home changes. Both sets of review notes and the existing App Store review build were verified unchanged.
