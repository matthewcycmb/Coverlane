# Instagram creator-link loading — December 5, 2026

## Diagnosis

The supplied `ScreenRecording_12-05-2026 10-45-12_1.MP4` opens Benjamin's Instagram bio link (`/artist/drumvibes.1`). The in-app browser stays white before the profile appears. A direct visit reproduced a roughly six-second wait, so Instagram's redirect was not the only source of delay.

Both creator landing handlers fetched `/api/web-library`, reading every creator and preparing artwork for all of them before sending the selected profile. The initial HTML embedded 124 creators and was 3,941,354 bytes uncompressed. A direct single-creator API read took 0.65 seconds, compared with a 4.68-second initial profile response in curl.

## Change

- `/api/web-library?username=<creator>` uses the existing bounded, targeted database read and the same public-profile filtering. It returns only that creator, with initial artwork prepared in a separate batch so a full-catalog signing request cannot block it.
- Artist and creator-playlist landing pages use that read. Their catalog includes an explicit `scope` so it cannot be mistaken for complete discovery data.
- Profile refreshes stay scoped. Home, Search, Library, and other discovery destinations request the full catalog when needed, showing loading/retry state until it arrives. Concurrent requests are deduplicated and late scoped responses cannot overwrite a full catalog.
- Partial catalogs are not written into the complete-catalog session cache. Removal refreshes clear the removed profile; no long-lived HTML/catalog cache was introduced.

## Verification

Fresh mobile Chrome contexts against the same production link, with an iPhone Instagram user agent:

| Measurement | Before | After |
| --- | --- | --- |
| Profile usable, run 1 | 5,957 ms | 1,540 ms |
| Profile usable, run 2 | 6,052 ms | 967 ms |
| Initial HTML, decoded | 3,941,354 bytes | 83,136 bytes |
| Creators in initial response | 124 | 1 |

The two-run average improved by 79%. These are measurements on this workstation's connection, not a guarantee for every device or network. Chrome's interim `103 Early Hints` is not the final HTML response; final-response-header timing is used when measuring server wait.

A separate live mobile WebKit run with the Instagram user agent showed the profile in 1,800 ms and first-screen artwork ready at 2,173 ms. Real preview audio started successfully. Navigating Home made one full catalog request, retained playback, and allowed opening a different creator. No page errors were recorded. QA analytics and listener writes were excluded.

Passed:

- 36 server regressions, covering targeted reads, invalid/removed/private creators, fresh edits, prepared artwork, existing full catalog behavior, and streamed homepage rendering.
- 16 Chrome browser checks across mobile and desktop for initial load, playback, navigation, full search, retries, removals, and streaming.
- 12 mobile WebKit checks for those loading paths, guest previews, account gates, and curated playlist navigation. An existing ambiguous dialog selector was narrowed to the signup dialog because the now-playing dialog can also be open.
- Website build, website and app type checks, website and app lint, and `git diff --check`.

Artifacts and timing harnesses are in the ignored local directory `.data/dec5-instagram-loading/`.

## Deployment

Deployed the backward-compatible `songify` function to project `ouofneypzbgrshoeaofx`, verified the scoped public response, then deployed the website from the repository root with Vercel's configured `website` root directory.

Production deployment: `dpl_D2ex3tFgEfxkoytpjPNz91Deu5Es`, aliased to `https://coverlane.app`. Live checks covered Benjamin and Tony, as well as discovery navigation and another artist in WebKit.

Instagram's own redirect/network delay is outside this change. The physical Instagram app was not automated; the supplied recording was inspected and the website was reproduced directly in mobile browsers. Keeping a deterministic test that holds the full catalog unavailable while a creator page renders and plays prevents this dependency from returning.
