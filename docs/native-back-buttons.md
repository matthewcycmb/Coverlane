# Native back-button responsiveness — December 6, 2026

The shared back arrow had a 44-point touch target with no tolerance beyond its
visible bounds. On the iPhone simulator, a single tap six points to the left of
the creator-playlist back button did nothing. Taps inside the circle registered;
the isolated glass-control probe did not establish glass interception as the
cause.

Adding a touch margin exposed a second limitation: nested header rows in padded
screens clipped that margin. The first settings regression still failed on a
left-edge tap after the button change alone. Giving those rows additional bounds
while preserving their content padding resolved that case.

## Changes

- `IconButton` now has an eight-point `hitSlop`, with an optional override. The
  visible circle and glyph keep their existing dimensions.
- Theme and app-icon pickers give their separate back buttons the same margin.
- Settings, saved playlists and creator-management headers use `navigationRow`.
  Its negative horizontal margin and equal padding preserve visible alignment
  while accommodating the button's touch area. Mix headers use the same layout.
- Navigation remains on `onPress`, so dragging away or scrolling can cancel a
  touch. Routing, transition durations, playback, and access checks are unchanged.

## Verification

`tests/native/BackButtonChecks.swift` checks actual coordinate taps in the iPhone
17e simulator on iOS 26.5, using the existing isolated QA app and local media.
It covers creator/profile playlists, saved playlists during playback, cancelled
drags, settings, theme/icon pickers, creator-management screens, and mix headers.
No live account is modified. The test runner disables global animation-idle
waiting for continuous playback, then waits for each target's frame to settle
before issuing its single tap. The settings test also waits for the destination
picker to appear, so a shared "Back" label cannot target the previous screen.

All four scenarios passed against the final app code: playlist/profile, playback
and drag cancellation, and creator/mix checks in `stable-navigation.xcresult`;
settings/theme/icon checks in `settings-verified.xcresult`. The first run's
settings failure returned to Home because the test selected Settings' Back
before the theme page had opened; the corrected destination wait passed.

The pre-fix regression is recorded in
`.data/dec6-back-buttons/edges-before-retry.log`; the header-clipping regression is
in `after.log`. Test fixtures, bundles and simulator results are in the same
folder. Root lint and TypeScript checks pass. This source change requires a new
native release; it does not update an already installed TestFlight build.
