# Playlist choices and playback recovery — December 1, 2026

## Requested behavior

- The large “Add to this playlist” section appears only in an empty personal/Liked playlist. Adding the first song removes it; removing the last song restores it. The options menu retains Add songs, and recommended rows retain their plus buttons.
- The onboarding first-playlist list uses the current artist/style draft directly. It takes up to three songs per selected artist: selected cover styles first, then descending popularity. If an artist has fewer than three matching songs, their other popular songs fill the remaining slots. Each artist gets one row before their second/third. Removed artists, duplicate IDs and ineligible tracks are excluded; no unrelated Home feed/cloud results replace the selection. The existing views-only exception for Bloodydrums is retained.

## Playback findings

The supplied recording shows xnxvyn's first and second songs selected while the elapsed time remains 0:00. Both public audio files returned 200 and decoded successfully. Repeated iPhone selections worked on build 18, which already contained the preceding media-URL optimization; the recording itself predates that build.

A fault-injection test against the actual SDK 58 native queue reproduced a further freeze deterministically: after an HTTP 403, AVQueuePlayer removed the failed item. Replacing that item and restoring the server produced a ready item, rate 1 and time 0.0. Resetting the underlying player, while retaining the logical queue/volume/mute/loop state, made playback advance again. This is distinct from merely showing a Play/Pause icon.

Changes:

- Recovery resets the failed/stalled AVQueuePlayer, drops the selected prepared URL and retries its authorized canonical URL. Failed items removed by AVQueuePlayer still expose their error. Selecting a different row/catalog after failure also resets the failed engine.
- A forward-progress watchdog detects a loaded player with a frozen clock (8 seconds); startup buffering has a 15-second allowance. Repeated updates at the same time do not postpone recovery. Explicit failures retry promptly; retries are bounded and produce an actionable error if the network stays unavailable.
- Native statuses identify their source, so a late status from the previous track cannot mark a new selection healthy.
- Play after queue completion recreates the drained item. End-of-queue completion stops the watchdog instead of silently replaying the final song. Row taps always reach native Play, even if a stale flag says Playing.
- Artist profiles now prepare their audio URLs and first two tracks on focus, as playlist screens already did.

## Verification

- `npm test`: 208 passing checks; lint and TypeScript pass.
- `scripts/test-ios-audio-queue.mjs`: exact patched SDK class, real AVQueuePlayer, 452 logical tracks with two native items; navigation, shuffle, automatic advancement, replay after completion, prepared URLs and retry invalidation.
- `scripts/test-ios-audio-network.mjs`: real muted native playback at 34 KB/s with 500 ms latency and a two-second interruption; pending-start Pause and recovery from a rejected media request. Evidence in `.data/playlist-playback/` includes the failing same-player retry and passing fresh-player retry.
- `scripts/verify-playlist-playback.mjs`: actual mobile React UI with a disposable authenticated account, add/remove/menu behavior, exact nine-song selection from three chosen artists and styles, selecting three enables Continue; zero browser errors. The test account is deleted in cleanup.
- Signed build 19 installed in place on iPhone 16e. Physical checks passed for the exact artist-profile entry point and both recorded songs, four repeated playlist selections/player reopening, plus pause/resume without elapsed-time drift. The initial artist automation attempted to scroll from the bottom dock; correcting the test gesture into the scrollable content passed without changing product code.

Offline playback of uncached songs still requires a connection. These changes fix the reproduced failure and add bounded recovery; they do not promise that an unavailable network can stream audio.
