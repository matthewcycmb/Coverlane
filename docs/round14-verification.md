# Play-button responsiveness

## Diagnosis and fix

Both November 30 10:38 recordings were reviewed. The installed build reproduced the missed single-tap acknowledgement on Harrison Saltzman's 452-song playlist. A native AVFoundation reproduction then isolated the expensive operation: Expo's playlist created an item for every song and rebuilt those items when selecting the starting position. The original implementation constructed 904 AVPlayerItems and queued 452, taking 3,196 ms before playback could be requested.

The iOS queue now retains all song URLs but prepares only the current and next AVPlayerItems. A single bridge call replaces the logical queue. Native observation replenishes the next item as playback advances, including while JavaScript is suspended. Shuffle changes future items without restarting the current song. The focused screen can warm two likely selections using paused players; the queue creates new items sharing their prepared assets.

Controls now distinguish requested playback from audio actually flowing. Play immediately acknowledges the request, and a second tap cancels it even while buffering. Home, playlist, collection, mini-player and expanded-player controls share this state. Actual playback remains authoritative for video synchronization and listening counts. Errors return the controls to a retryable Play state.

The patched real AVFoundation queue constructed two items in approximately 19 ms in the final harness. This measures queue preparation, **not total tap-to-audio time**. Media delivery still depends on the connection; production byte-range requests measured approximately 684–749 ms separately.

## Completed software verification

- All 64 server tests pass, including the real player provider's 452-song selection and Play/Pause buffering regressions.
- The native queue harness passes bounded preparation, arbitrary selection, next/previous, shuffle without replacing the current item, wrap, clear, pause, and three consecutive automatic advances without JavaScript.
- The browser regression holds the media response open: one tap selects Pause, a second cancels loading, releasing the bytes does not restart playback, and a later single tap resumes. Browser audio is muted.
- Live hosted audio passes play, pause, seek, skip and automatic advancement. Top-15 recommendations and the listener import restriction also pass.
- TypeScript and Expo lint pass. No dependency was added.

An initial live browser test used an obsolete LAN endpoint retained by the development server. After restarting with the production endpoint, the same test passed. The original local environment was restored and the test server stopped.

## Build and device verification

Apple portal login was unavailable, so EAS compiles an unsigned physical-device archive and the Mac signs it with the existing development identity and profile for Matthew's iPhone. Installation preserves app data.

Two intermediate builds exposed issues that are now covered:

- Build 8 passed four playback/UI checks, but its system Now Playing card was absent. EAS's dependency reinstall after prebuild had removed the native patches. A postinstall script now reapplies all three patches, a separate cloud step verifies their source markers, and the archive step checks for a native sentinel in the compiled executable. A clean `npm ci` verified persistence. Build 9 contained the sentinel.
- Build 9's first Play returned a native error. The warm-cache path attempted to move an AVPlayerItem between two AVPlayers. Adding an actual preloaded player to the native harness reproduced `An AVPlayerItem cannot be associated with more than one instance of AVPlayer`. The corrected code creates a separate item sharing the prepared AVAsset. That regression now passes alongside bounded preparation and native automatic advancement.

EAS build `b2e327a0-1e49-4fdf-8b53-3285a94c9c96`, version **1.0.0 (10)**, combines those fixes and the islandcn adaptation. The clean release is installed and verified on the physical iPhone 16e, preserving the existing app data.

The device checks pass:

- Single-tap play on the large playlist, song rows, Home, mini player and full player; pause/resume and actual elapsed-time advancement.
- Background playback continuity and the system Now Playing card.
- Two automatic discovery advances, full-player presentation/dismissal, and moving video covers on Home and the full player, including the native glass visibility regression.
- Island expansion, pause/resume, four consecutive Next selections with matching metadata, collapse without changing the Home card frame, full-player opening/dismissal, and returning to Search.

The initial island run unexpectedly collapsed after Next. Its cause was not established; temporary instrumentation and an expanded four-Next regression passed, followed by the same four-Next check passing on the unmodified release artifact. No speculative presentation patch was applied. The temporary diagnostic build was replaced with the clean EAS artifact, and screenshots of both final island states were inspected.

The UI test runner was removed after testing. Laptop audio remained muted. Existing App Store/TestFlight releases and review notes were not modified.

The publisher regression also exposed a timing assumption under heavy concurrent CPU load: it expected both mocked uploads to begin within five milliseconds. The test now synchronizes the uploads explicitly and checks each batch independently of filesystem completion order; publication code is unchanged. All 64 server tests pass.

## islandcn

The user selected an in-app adaptation, rather than Apple's system Dynamic Island. The upstream repository is cloned and pinned; capsule geometry and spring parameters are adapted to React Native using the existing player. MIT attribution is included in source and in Settings. No Next.js runtime, shadcn components, or separate audio instance is introduced.

Both browser island scenarios pass, at 390×844 and 320×700 with reduced motion. Controls share playback intent and current track, expand/collapse leaves the Home card frame unchanged, the full player hides the island, and Search remains usable. Captures were visually inspected. The held-media response regression also passes. See `docs/islandcn.md` for implementation and test details.

## Evidence

Local logs and reproduction artifacts are in `.data/previews/round14/`. Baseline device failure: `.data/native-checks/round14-baseline-unlocked.xcresult`. Intermediate build-8 run: `.data/native-checks/round14-final.xcresult`; build-9 failure: `.data/native-checks/round14-native-fixed.xcresult`. Final device evidence: `.data/native-checks/round14-build10-signed.xcresult` contains the five successful playback/media checks; `.data/native-checks/round14-island-release.xcresult` contains the successful repeated island check on the clean release. Final island captures are in `.data/previews/round14/island-release-captures/`. The warm-cache reproduction and fix are recorded in `native-queue-warm.log` and `native-queue-warm-fixed.log`.

Source regression checks: `server/tests/player-response.test.mjs`, `tests/player-response.spec.ts`, `tests/native/AudioQueueCore.swift`, and `tests/native/PlaybackChecks.swift`. Run the native queue harness with `npm run test:ios-queue`.

The queue patch is tied to the installed Expo audio implementation and fails on missing source anchors during prebuild. Recheck it and run its native harness before upgrading Expo. Keeping large logical queues separate from the bounded native playback queue prevents catalog growth from adding startup work again.
