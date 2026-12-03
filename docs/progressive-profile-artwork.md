# Progressive profile artwork — December 2, 2026

## Reproduction and cause

The supplied `ScreenRecording_12-02-2026 10-13-52_1.MP4` shows Surya's profile metadata immediately, while its banner and song covers remain blank during scrolling. The live catalog contains 40 creators and 5,160 tracks. Its prepared artwork manifest includes this creator's avatar and first ten posters, so missing artwork was not the explanation.

The cold-image regression reproduced excessive parallel work: a profile began 12 image loads together; Search began 30 within the first 400 ms measured after displaying results. Search previously mounted up to 100 song images in a ScrollView. Retained screens could continue those requests after navigation. Image size also made every large, offscreen Home avatar high priority, competing with the new profile's banner.

Individual prepared images measured separately took 514–828 ms (28–35 KB); the catalog took 1,608 ms. These are observed transfers, not a speed guarantee or proof of a hosting outage.

## Change

- A shared four-slot artwork queue admits banner/avatar/first-cover work ahead of normal rows. Each completed image displays immediately and releases its slot; there is no wait for an entire batch.
- Browse screens stop unfinished image work when they lose focus. Completed images remain mounted and cached. In this Expo Image version, setting `source` to null does not itself cancel the existing native operation, so pending image views are unmounted on blur.
- Search uses a virtualized list with a small render window. Its empty state, recent searches, keyboard behavior, and result actions are preserved.
- Loaded image URLs remain stable through five-minute signing refreshes. Stable native memory/disk cache keys are retained. Expired prepared links go directly to the authorized media route; rejected links retry there once. Terminal failures release the queue and can retry on the next screen visit.
- Playlist heroes, the first three rows, and active playback artwork receive explicit priority. Large offscreen images no longer become high priority simply because of their dimensions.

No API authorization, media publishing, authentication, or audio playback behavior was changed. Network outages can still prevent uncached downloads; already loaded artwork remains usable.

## Verification

The original code failed the profile/Search concurrency regressions. After the fix, the cold profile's first batch is exactly its banner, avatar, and first two covers. Search starts five requests in the same measured window (the avatar finishes and yields a slot), with at most four outstanding image jobs.

Eight UI regressions cover cold admission, independent display, scrolling to later covers, Search-to-profile navigation, rejected/expired links, stable artwork during catalog refresh, retry after failure, and Search layout/query changes. Browser audio was muted and account/API writes were mocked. Four queue tests cover priority, cancellation, bounded concurrency, and idempotent release.

Application tests: 232 passing. TypeScript and Expo lint pass. The iOS production Hermes bundle compiles using the existing EAS production environment; it contains the correct public endpoint and no QA fixtures. Diagnostic logs and captures are in `.data/profile-artwork-dec2/`.

Two iPhone 16e UI checks passed in an isolated `com.songify.artworkqa` copy using actual hosted artwork for Surya and gotugroove, with mocked account/API responses. They cover Search → cold profile, banner visibility, song-list scrolling, and a playlist round trip. All four native captures were visually inspected: banner/avatar/posters are present, and loaded artwork stays visible on return. Evidence: `.data/profile-artwork-dec2/native/live-phone-checks.xcresult` and its exported screenshots. XCTest timing includes automation overhead and is not a load-time benchmark.

The first native harness attempts encountered Xcode signing and local-test-network setup errors; those were test infrastructure failures, not passing app checks. The final run used the existing valid certificate and public HTTPS artwork, with both native tests passing. The temporary QA copy is removed after verification. The normal Coverlane install and its sign-in/library data are preserved; TestFlight has not been changed. The QA fixture bundle is not a release artifact.

## TestFlight release — December 2

The fix is now released in **1.0.0 (22)**. A fresh production Hermes bundle and its assets were packaged with the same verified native binaries and distribution-signed; the QA fixture bundle was excluded. Apple processing is VALID, beta review is APPROVED, and the build is IN_BETA_TESTING in the existing public group. The app's regular phone installation was not replaced during this release; update it through TestFlight. Release checks, signatures, distribution status, unchanged review notes, and group membership are recorded under `.data/testflight-22/`.
