# Native release checks

Build 41's December 7 startup crash was an iOS loader failure, before React or
the opening logo ran. Two reports retrieved from the paired iPhone identify
`DYLD / Library missing / @rpath/SDWebImage.framework/SDWebImage`, executable
UUID `72310377-5CFD-379D-94F6-C2A50DEC9C37`.

The source archive already omitted six frameworks linked by both the app and
ExpoImage: SDWebImage, its AVIF/SVG/WebP coders, libavif and libdav1d. Its
generated CocoaPods embed phase omitted those inputs. Signing verification and
App Store processing both passed despite the incomplete runtime package. A
previous simulator test had all six libraries and therefore missed this defect.

`plugins/withImageFrameworks.js` adds a CNG build phase that embeds missing,
actually linked image dependencies from the installed Expo package's matching
XCFramework platform/configuration. It does not change dependency versions.
Run the artifact audit on **the final IPA**, not just source or an intermediate:

```sh
npm run test:ios-package
npm run verify:ios-package -- path/to/Coverlane.ipa
```

The audit reads real Mach-O load commands recursively and checks the platform,
architecture, and in-bundle resolution of non-system dependencies. Its tests
compile real iOS binaries and reject missing direct dependencies, missing
transitive dependencies, and simulator libraries inside a device package.
Build 41 fails; the repaired package passes with 16 executables/libraries.

Before upload, also verify distribution signatures, current source-map content,
production endpoint, absence of QA fixtures, and the final native startup on an
iPhone. `tests/native/LaunchChecks.swift` exercises a separately signed check
copy so it cannot replace the TestFlight installation. Signed-in and fresh
installation checks use separate bundle identifiers. Keep the existing dSYM
when retaining an unchanged executable.

The December 7 repair and test evidence lives in `.data/logo-crash-dec7/`.
Crash reports, provisioning profiles, account state and API keys remain private.

## Story preparation

The reported 11-second recording shows approximately nine seconds of preparation
after tapping Stories. The original path captured, downloaded and encoded only
after that tap, then released the result after every attempt.

The selected song preview now starts preparation after a short settling delay.
`src/lib/story-preparation.ts` coalesces preview/tap requests, retains one selected
export, and serializes native rendering. Changed selections discard obsolete
work; failed exports retry; closing releases temporary files. A recipient holds
a lease until its sharing sheet finishes. Link copying does not wait for video
preparation. Video resolution, duration, music, alpha support and native encoding
are unchanged. An immediate first tap may still wait for unfinished preparation.

Focused checks cover reuse, overlapping taps, selection changes, obsolete queued
jobs, cleanup on close, recipient lifetime and retry after failure. Native timing
checks use the same public song as the recording and cancel before Instagram.


### Build 42 device evidence

Three cold launches reached the interactive Home screen. A separate fresh
installation passed welcome layout and email-signup/back navigation. The Story
check used the recording's song (`j3ss_1c4a` / `C-6EnXXyyPP`), allowed the preview
to prepare, and reached the link prompt in 1.65 seconds for each of two shares.
These timings include XCTest interaction/polling overhead and do not measure
cold encoding or transfer into Instagram. Both prompts were cancelled.

The test disables animation-idle waiting because the Reel loops continuously.
Its repeat tap must still wait for UIKit's finite alert dismissal animation.
Adding that wait to the test fixed the failure; an experimental 500ms app delay
was removed because it was unnecessary. The passing run did not enter that
app delay. A final exact-bundle rerun was prevented by the phone disconnecting
before the test runner started. The earlier successful tests remain recorded
in `release-ui.log`, `story-stable.log`, and `native-verification.json`.

The final package contains 187 source-verified project files and 16 audited
native binaries. Lint, typecheck, 22 focused JavaScript checks, and four real
Mach-O package regression checks pass.
