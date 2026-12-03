# Coverlane now-playing island

Coverlane adapts the MIT-licensed [islandcn](https://github.com/opencoredev/islandcn) now-playing preset inside the app. It works on iPhone 16e, Android, and web; it does not create Apple's system Dynamic Island or a Live Activity.

The upstream checkout is `.data/vendor/islandcn`, pinned to `d9ed4d24a79a8eac05f4550976442d9781532f92`. The native adaptation uses the upstream capsule dimensions, expanded artwork/text geometry, and SwiftUI spring parameters. React Native Animated replaces the DOM renderer. No new npm dependency or audio player is added.

## Interaction

- Starting a song reveals its artwork and playback indicator in the compact capsule.
- Tap or hold the capsule to expand the real player's previous, play/pause, and next controls, plus current title, artist, and progress.
- Tap the title/artwork to open the existing full player. Collapse, tap outside, use accessibility escape, or press Android Back to close the island.
- Browsing screens reserve a constant 48-point dock, including before playback, so starting a song and expanding/collapsing the island do not move the page.
- The island hides on modal screens and behind the profile drawer. It suspends its animated activity indicator in the background and honors both system and app Reduce Motion settings.

`src/components/NowPlayingIsland.tsx` owns presentation only. `src/lib/player.tsx` remains the single source of truth for playback intent, queue, progress, metadata, and errors. The animated bars indicate playback activity; they are not an audio-level measurement.

`src/lib/islandcn.ts` records the upstream source and includes the full MIT notice, also available in Settings → Open-source licenses in the distributed app.

## Verification

`tests/island.spec.ts` drives actual shared playback with silent WAV fixtures on 390×844 and 320×700 viewports, including Reduce Motion. It checks transport synchronization, next-track metadata, fixed page geometry, full-player presentation, outside dismissal, search navigation, and selecting another song. Chrome is launched with `--mute-audio`.

`tests/native/PlaybackChecks.swift` includes `testPhoneIslandControls` for the physical iPhone's touch controls, safe-area layout, playback state, and player presentation. The clean 1.0.0 (10) release passes the physical iPhone check, including four consecutive track changes while expanded. Device results are recorded in `docs/round14-verification.md`.
