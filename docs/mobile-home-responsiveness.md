# Playlist responsiveness and Home card refinements

December 1, 2026. Supersedes the Home section labels and Library-tab retention behavior in earlier task notes.

## Diagnosis and implementation

Opening a personal playlist synchronously rebuilt recommendation features for the entire catalog, roughly 4,150 songs, during the destination's first render. Every newly mounted playlist repeated this work. The profiler identified the feature extraction and recommendation catalog builder as the main-thread bottleneck. The destination also began behind an opaque reveal layer with a 50 ms delay and 360 ms fade.

The library now warms one shared recommendation index for each catalog snapshot. Indexing runs in bounded idle slices instead of inside screen rendering. Playlist screens subscribe to that index, render immediately, and receive suggestions when indexing completes. Catalog replacements, including removals, get a fresh index. Indexed candidates keep the full original creator playlist for playback. Regression checks compare features, frequencies and suggestion order with the original synchronous implementation.

Playlist reveal now starts with content visible through a 35% covering layer and fades over 220 ms without a start delay. The animation still fades an overlay rather than the screen itself, preserving native Liquid Glass visibility. Reduce Motion remains respected.

## Home and navigation

- Personal playlist shortcuts remain first, including Liked Songs. The restored random-song player appears before **To get you started**, **Your favorite covers**, and **Popular artists**.
- The random-song queue uses only the top fifteen eligible tracks per creator and the existing 1,000-like rule. Playback, pause, next, previous, shuffle, seek and saving use the existing global player and collection system. Browsing the preview does not start audio; tracks advance automatically at the end. Artwork and metadata occupy fixed-size slots across songs. Offscreen video previews stop rendering.
- Both mix shelves use the same square artwork component, full-height title shading and an absolute four-point blue edge. The edge is drawn last, so the artwork cannot bleed across it. The old layout border plus full-height image caused the unwanted strip.
- Popular artists contains every public creator, three per row. The former bottom first-listen song list remains removed.
- Library tab presses return to the Library root from either Home's or Library's playlist stack. Repeated presses at the Library root do nothing. Native controls retain UIKit Liquid Glass.

## Verification

- TypeScript and Expo lint passed.
- All 120 automated tests passed, including the two new incremental-index regressions.
- The release web export succeeded. Five grouped real-account browser checks passed: section/card geometry, stable random preview, muted real playback and automatic next, saving to Liked Songs, and Library navigation/recommendations. Temporary test accounts were deleted afterward; laptop audio stayed muted.
- In the same browser harness with 4× CPU throttling, first playlist paint improved from 1,647 ms to 405 ms. Two repeat openings improved from 447/406 ms to 122/137 ms. These are local browser measurements, not claims about every phone or network. Evidence and CPU profiles are in `.data/home-performance/`.
- EAS iPhone build `da642770-6b2b-47cf-a186-dd9d974eb452` completed, passed signature/native-queue verification and was installed in place on iPhone 16e. The existing account and playlists were preserved.
- Physical tests passed for repeated playlist opening, random-preview skipping without playback, stable card geometry, all artists in three columns, Library reset from both Home's and Library's playlists, and repeated Library presses at the root. Screenshots confirm the square artwork/blue edge and native Liquid Glass controls. Results: `.data/home-performance/native-after.xcresult` and `native-home-scroll.xcresult`; screenshots: `native-final-screens/`. Initial harness failures were an immediate destination assertion and treating the React Native ScrollView wrapper as a native ScrollView; correcting the test locators/wait resolved them without changing the installed app.
- Native XCTest tap-to-accessibility checks measured 0.75–0.82 seconds before and 0.84–0.94 seconds after. These include XCTest idle waits and accessibility queries and did not demonstrate a native timing improvement. Only the browser paint/profile measurement above supports the measured speedup; the native checks establish correct navigation and visual behavior. No numerical phone speedup is claimed.

Final native verification completed December 1 at 08:16 Pacific. No provider sign-in, onboarding or App Store submission was repeated for this scoped update.
