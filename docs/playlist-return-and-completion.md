# Playlist return and end-of-queue fixes — December 4, 2026

The reported Library → Home → Library transition now retains the open personal
playlist. A completed final song can be replayed, and manual Next returns to the
first song without requiring Repeat All. A deliberately paused queue remains
paused when skipped; a completed queue starts playing when Next is pressed.

## Reproduced causes

- Both tab implementations explicitly dismissed Home/Library to their root after
  selecting the tab. On iOS this ran on the next animation frame, briefly exposing
  the retained playlist before swiping it away. Removing that extra navigation
  lets the existing tab stacks and `disablePopToTop` setting preserve the screen.
- After the last item ended, AVQueuePlayer removed its current item but retained
  an AVPlayerItem at the end timestamp. Our bounded queue reused that item on
  replay, causing another immediate end. Only unplayed items at time zero are now
  reusable. Completed status retains the final duration/time and stops buffering;
  artwork returns to its poster instead of mounting an exhausted video surface.
- Native Next only wrapped in Repeat All, and three player surfaces disabled Next
  at the end. Manual Next now wraps independently of automatic repeat. The app
  also restores the playlist's original order after turning shuffle off, so the
  new cycle starts at the actual first row.

Automatic Repeat Off still stops after the final song. Repeat One and Repeat All
retain their automatic behavior. The native patch is applied through
`withResponsiveAudioQueue`, not by editing generated iOS project files.

## Verification

- `npm run lint` and `npm run typecheck` pass.
- `npm test`: 297 passed, one skipped, zero failures.
- New tab-handler regressions failed on the original code (unexpected dismiss
  actions) and pass for both iOS and web.
- Player-provider checks cover Next while playing, paused, completed, and after
  disabling shuffle. The end-wrap checks failed before the fix.
- Real AVQueuePlayer regression: the original replay remained at 0.975 seconds
  (the end of the fixture); the fixed replay began at 0.065 seconds and advanced.
  Native checks also cover lock-screen/manual Next, Repeat One/All, bounded long
  queues, prepared source identity, expiration and recovery.
- `node scripts/verify-playlist-return-and-replay.mjs` runs the exported app in a
  mobile browser with local-only account fixtures and real four-second PCM audio.
  It checks retained playlist navigation, stable completion time, enabled Next,
  replay progression, wrapping, and absence of JavaScript errors. It does not
  contact the production backend.
- Slow-network audio checks pass at 34 KB/s, 500 ms latency, and a two-second
  interruption, including cancelling a pending start and recovering a rejected
  request.

Logs and before/after screenshots are in `.data/dec4-playlist-fixes/` (ignored).
Build 26 contained the native queue fix, but disassembly revealed that its
JavaScript bundle still included the obsolete tab-reset callbacks. Build 27
replaces that bundle with a fresh production export. Its compiled JavaScript was
checked for the removed callbacks before upload, and it was installed through
the private TestFlight group. Library collection/profile links now explicitly
target the Library tab's shared routes. Installation and compiled-bundle evidence
are in `.data/dec4-video-fix/`.

The installed build 27 passes both repeated Home/Library switching and
reselecting Library while its playlist is open. On the iPhone 16e, the last saved
song (`self aware - temper city`) stopped at 0:26, replayed from the beginning,
and Next returned to the first saved song (`timeless`) with Repeat Off. These
checks passed in `build27-completion.xcresult`.

## Direct Apple release configuration

Local App Store Connect builds must set `SONGIFY_RELEASE_CHANNEL=production` for
both Expo configuration generation and `xcodebuild`, together with the production
HTTPS API URL and an empty prototype API token. This activates `app.config.js`'s
release settings even when EAS is not used. Fresh native configuration also needs
React Native's normal CocoaPods post-install configuration (`RCTNewArchEnabled`).
The package verifier checks the compiled audio object, runtime flag, production
endpoint, removal of development network permissions, bundle version, icons,
symbol UUIDs, distribution entitlements, and signature before upload.
