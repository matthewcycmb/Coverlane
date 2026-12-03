# Mobile library recovery and artist grid

## Task list

- [x] Reproduce the screenshot's library/audio failure and identify recovery gaps.
- [x] Check the existing Supabase service and whether a paid database is necessary.
- [x] Recover temporary catalog/media failures without erasing the saved library or interrupting healthy playback.
- [x] Reduce redundant full-catalog downloads and keep retry requests bounded.
- [x] Show Home's Your artists in a vertically scrolling grid of three profiles per row.
- [x] Remove `nanda.adiputra_` (Nda Nanda) and `manasvi.plays_` (Manasviii) from local ingestion and the hosted catalog; verify public removal.
- [x] Run meaningful regressions, lint, typecheck, and a cloud iOS build.
- [x] Install in place and verify on Matthew's iPhone 16e, preserving app data.
- [x] Upload the verified build to TestFlight and attach it to the existing public beta group.

## Baseline

The supplied IMG_8626.PNG shows the catalog connection error and an audio load error together. The hosted health, catalog, affected creator and audio byte-range requests are currently succeeding. The full catalog is approximately 1.46 MB and the existing app polls it every seven seconds while active. The request layer makes a single attempt and converts any fetch failure to the screenshot's message. The native library cache survives a failed refresh, but transient failure immediately displays an error throughout browsing.

Fault-injection regressions exercise the actual mobile request code with timeout, HTTP 503 and interrupted response-body failures. This distinguishes reproducible client recovery defects from an unobserved historical provider outage. Diagnostic evidence is in `.data/previews/round18/`. No music is played aloud on the laptop.

## Diagnosis and changes

The original request function reproduced the connection error after a single transient failure even when its next response would succeed. A non-JSON gateway error also escaped as a JSON parsing failure. Safe GETs now retry at most three times, including failures while reading the response body. POSTs are not replayed because a failed response can follow a successful write. Permanent access/not-found errors fail immediately.

One lifecycle-aware sync controller now shares in-flight work, retains the saved library, suspends refresh timers in the background, and checks stale data on return. Healthy polling waits 30 seconds after completion instead of seven seconds. Repeated outages back off to 60 seconds; no request backlog accumulates. Errors clear on recovery. The existing startup snapshot and stable image cache remain in use.

The hosted catalog returns ETags and accepts conditional reads. Visibility is checked against the current catalog on every request. Artwork URL expiry is included in the validator so expired URLs refresh, and validators work across Edge instances. A live probe exposed Supabase's compression layer converting ETags to weak validators; the server now accepts both formats. Three consecutive live checks returned HTTP 304 with zero body bytes in 252–321 ms, replacing roughly 1.39 MB of decoded JSON per unchanged response. Tests cover removal invalidation, expiry and cross-instance behavior.

Audio failures now retry the selected queue item twice, with bounded deadlines, preserving its last known position when possible. Pause, another selection and unmount cancel recovery. The deadline follows the stable track key; catalog object replacements can no longer continually reset it. Native lock-screen Pause remains authoritative. An exhausted retry returns a usable Play control and a connection message instead of an indefinite loading state. Transient faults were reproduced with the real provider harness; a historical network outage cannot be established from the screenshot alone.

Home's artists now form three columns inside the main vertical scroll view. The layout is verified at 390 px and 320 px widths. Both requested creators have local removal tombstones and are absent from the synchronized hosted catalog. Their API and public website links return 404. The resulting catalog contains 15 creators and 2,287 tracks.

## Hosting and database

Kimi inspection showed the existing Coverlane Supabase project healthy on Free/Nano, with no quota breach shown. At inspection: database 0.043/0.5 GB (9%), storage 0.148/1 GB (15%), uncached egress 3.799/5 GB (76%), and 16,484/500,000 Edge invocations (3%). Dashboard usage can lag. No purchase or plan change was made: another database is not necessary to fix these client recovery defects. Bandwidth should be monitored as the audience grows. Cached browsing and automatic reconnection cannot make streaming work without a network or guarantee uninterrupted provider uptime.

## Software verification

- 87 server/provider tests pass, including the reproduced request failures, retry cancellation, stable stall deadline, sync backoff, access checks and conditional responses.
- 11 focused muted-browser checks pass: transient startup, cached offline relaunch/reconnection, creator removal, conditional polling, both grid widths, cold artwork/header regressions and immediate Play/Pause intent.
- The real muted AVFoundation queue harness passes, including a 452-song logical queue with bounded native items, skipping, shuffle, wrap and automatic advance.
- Expo lint and TypeScript checks pass.
- The updated hosted function is deployed. Production catalog/media probes succeed; both removals return 404 from the API and website.

## Device delivery

EAS build `a38d5d8e-7782-48aa-aef2-009b9dcf3f69`, version 1.0.0 (15), completed successfully. The unsigned archive's build metadata was aligned to the assigned build 15 before signing, without recompiling the app locally. The compiled bundle contains the production HTTPS endpoint, new recovery/grid code and existing native queue patch. The existing development identity signed the archive and strict signature verification passed.

Coverlane 1.0.0 (15), bundle `com.songify.prototype`, is installed in place on Matthew's iPhone 16e. The installed version was read back from the device; saved app data was preserved. After the phone was unlocked, the test runner was corrected to compile the maintained test source, and the existing playback test now scrolls past the playlist hero before selecting an offscreen song row.

Both physical-device tests pass with zero failures: `testPhoneArtistGridAndLibraryResume` and `testPhonePlayRespondsToSingleTap`. The former verifies all 15 retained artists, absence of both removed creators, three-column geometry, vertical access to the last artist, profile navigation, playback of c1isk3's reported playlist, and preserved Pause/resumed elapsed time after backgrounding. The latter verifies single-tap controls on a large playlist, actual elapsed-time movement, song-row selection, and Home playback controls. The four screenshots were inspected. Results are in `.data/native-checks/round18-current-tests.xcresult`; captures and logs are in `.data/previews/round18/`. The test runner was removed and the regular app relaunched.

The same EAS archive has been signed for App Store distribution; its JavaScript bundle matches the phone-tested package. EAS Submit `6ad4a933-6abc-404b-a37a-5d3a67dee311` completed at 2026-12-01 01:53:17 UTC. Apple build `516c0e11-0503-4216-b8e7-b6be3e340254` is VALID, beta review APPROVED, and external state IN_BETA_TESTING. Assignment to Coverlane Public Beta was read back successfully, with automatic notifications and the existing public invitation enabled: https://testflight.apple.com/join/dhdDe69J.

Both Apple review-note fields were compared with the pre-upload snapshot and remain unchanged. This task did not replace the App Store review submission. Delivery evidence is in `.data/previews/round18/testflight/final-status.json` and `verified-artifact.json`.
