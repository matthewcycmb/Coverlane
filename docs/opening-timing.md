# Short opening and progressive Home loading

Delivered Coverlane 1.0.0 (20) to Matthew's iPhone 16e on December 1, 2026. Installed in place; the account, playlists and onboarding state were retained.

## Reproduction and cause

Reference: `ScreenRecording_12-01-2026 20-37-01_1.MP4`. The logo is visible from approximately 1.08–1.65 seconds (about 580 ms). Home/navigation appears next, followed by placeholders and artwork filling in. This is a measurement of that recording, not a claim about Spotify's private implementation or every launch.

Coverlane's old component deliberately chained a 600 ms logo fade, a 650 ms JavaScript delay and a 720 ms reveal: 1,970 ms in addition to operating-system launch. The reveal also required a JS animation completion callback, a React state change and another effect. Busy catalog/render work could delay those stages. The accessibility-preference promise gated the entire animation and had no failure handler.

The actual browser UI reproduced 1,783–1,910 ms of visible overlay across signed-out, cached, delayed-account, offline-catalog and empty-catalog launches. The new timing regression failed before the fix. The native-clock component harness also reproduced an indefinitely visible overlay when accessibility never answered or native animation completion callbacks were held on the JS thread. Delaying account/catalog requests did not explain the long overlay for cached users.

## Changes

- One 600 ms native animation: logo visible immediately, 400 ms hold, 200 ms fade into the destination. The hold is an interpolation in the same native clock; there is no `Animated.delay`, chained animation, stage callback or data-readiness dependency.
- Accessibility lookup runs independently. Reduce Motion removes the hold; a missing/failed response cannot block launch. Native splash hiding still waits for the rendered layout.
- A completed but not-yet-unmounted transparent overlay cannot intercept taps. Repeated layouts, tab navigation and foregrounding do not restart the opening.
- Home displays its cached account/catalog content. With no catalog yet, the random-player placeholder has the same dimensions as the real card, with mix shelves and three-column artist placeholders below. Responses fill the page in place instead of extending/replaying the launch screen.

The 600 ms budget applies to Coverlane's animation after its first layout. Operating-system process startup and remote artwork arrival remain separate; neither is an intentional extra logo hold.

## Verification

- `npm test`: 213 passing checks, including five opening regressions exercising the real component with independent native and JS clocks.
- `npm run lint` and `npm run typecheck`: passed.
- `scripts/verify-opening-timing.mjs`: all five cases passed the 850 ms browser visibility budget. Observed 663–819 ms, including browser scheduling (the browser uses JS animation rather than the iOS native driver). Home was already mounted at reveal in all authenticated cases. A 5-second catalog delay showed in-page placeholders; the response did not replay the opening.
- `scripts/verify-network-polish.mjs`: cached account with a delayed cloud response, failed catalog request, expired token with offline refresh, and menu regression all passed.
- Native Release compilation and code signing passed. Build 20 installed successfully.
- Physical iPhone 16e `testOpeningTimingAndResume` passed three cold launches, Library → Home, and background → foreground. Home was usable, and no launch overlay reappeared after tabs/resume. Actual screenshots were inspected. XCTest's reported launch-to-check intervals include its idle waits and are not presented as animation measurements.
- All browser playback was muted. Temporary QA users were deleted in `finally` blocks.

Evidence: `.data/opening-timing/before.json`, `after.json`, frame samples/contact sheet, reference timing data, native `phone.xcresult`, exported screenshots, signed app, and install receipt. Offline checks: `.data/network-polish/browser-opening.json`.
