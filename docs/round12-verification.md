# Loading, video startup, playlist fade, and Reel eligibility

## Diagnosis

The supplied Spotify startup recording shows a branded splash, a usable navigation shell, gray content placeholders, then loaded content. Songify used an ActivityIndicator and hard image replacement. The reference playlist entry combines a horizontal native push with a roughly 0.4-second content fade; Songify's content entered fully opaque.

The Reel cover had three compounding startup costs: each mounted cover allocated a decoder, opening the expanded player waited until its 480 ms presentation completed before loading video, and every 250 ms audio tick could initiate another seek if video lagged by 0.3 seconds. Those seeks could continually interrupt a still-buffering decoder. A failing regression reproduced the repeated-seek behavior before the fix.

Christian's previous automatic music classification kept most eligible imported Reels private. Import discovery and publication are separate steps; the old three-track public profile did not represent every imported Reel.

## Changes

- Native Songify splash fades into layout-sized gray placeholders. Navigation stays available during loading; content and loaded artwork fade in. No artificial network delay is introduced. The screen reveal fades a covering layer instead of changing its parent opacity, so native Apple glass retains full opacity.
- Playlist content fades over 360 ms alongside the existing native push. Retained tab screens do not reanimate on focus. Reduce Motion skips the fade.
- Native video decoders are shared across cover surfaces and retained briefly during handoff. Only one surface owns each decoder, including on Android. Current/next videos preload and use Expo's video cache; expanded-player preparation begins during presentation.
- Buffering audio ticks coalesce into one alignment when video becomes ready. Normal playback tolerates small decoder drift, explicit seeks align immediately, and correction seeks have a cooldown. Silent video keeps music's audio-session and Now Playing ownership.
- Every Reel with an integer like count of at least 9,000 is eligible, regardless of genre, caption, or old automatic classification. Explicit manual hides/deletions and selected manual-review mode remain respected. Missing like counts still cannot satisfy the rule.

## Verified catalog

| Creator | Published Reels | Lowest verified likes |
| --- | ---: | ---: |
| Christian Little Guitar | 31 | 9,329 |
| CountertopDJ | 12 | 12,533 |
| DJ Amplitude Mixes | 210 | 9,374 |
| AIBEL | 61 | 9,368 |

All four hosted profiles and website links returned 200 with matching tracks. Removed DJ Natron returned 404. Discovery completed the profiles' available grid listings; Christian, CountertopDJ, and DJ Amplitude report partial discovery because Instagram's separate grid-hidden Reels could not be enumerated. No media extraction failed in this pass. AIBEL's 90-Reel discovery completed; 61 meet the public rule.

## Validation

- TypeScript and Expo lint pass.
- 43 server tests pass, including 8,999/9,000/unknown-like boundaries, automatic classification migration, manual deletion retention, video synchronization, decoder reuse/release, orientation, and range downloads.
- Browser checks pass for loading placeholders, usable navigation, entry opacity progression, tab restoration, Reduce Motion, creator editing, and Christian's expanded live catalog.
- Hosted private-fixture checks pass for creator authorization, 9,000-like playlist inclusion, rejection at 8,999, profile/photo edits, playlist lifecycle, and persistent song deletion. Temporary QA data was removed.
- Mobile and desktop website catalog tests pass.
- Real-media browser playback, pause/resume, seeking, automatic advancement, and stale-artwork replacement tests pass (three checks).

Six physical iPhone 16e checks passed on build 5: background audio (2 → 9 seconds while backgrounded), exact Library playlist/scroll restoration, video movement on Home/expanded/next, playback for all three imported creators, system playback controls, and upright covers across skips/resume/device rotation. All 15 sampled video-frame pairs showed movement. Captures were inspected.

Screenshot inspection then caught native Home glass suppressed by an animated ancestor. The final correction uses an overlay reveal, retains the original Apple GlassView, and adds a pixel-contrast assertion for the play surface. Its browser checks, lint, and typecheck pass. The unchanged native build was reused with a fresh Expo/Hermes UI bundle, its original signing identity/entitlements, and a verified code signature. Final artifact: `.data/builds/Songify-1.0.0-5-final.xcarchive`. The corrected build is installed. Final physical rechecks passed for retained Library navigation and moving video on Home, expanded playback, and next-song playback. All 15 additional frame pairs showed movement. Native play-surface brightness increased from 29/255 (failed opacity fade) to 184/255 with the overlay fade. Final captures were inspected, the test runner removed, and standalone Songify relaunched.

Browser checks cannot establish native decoding performance; uncached media still depend on network delivery.

Native glass constraint: [Expo SDK 58 GlassEffect documentation](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/#opacity-animation-workaround) explains why a faded ancestor can suppress the UIKit effect. The final approach avoids changing that ancestor opacity entirely.
