# Song Stories with music and moving covers

Song sharing previously exported Blue and Midnight cards as PNGs. Only the Reel-background style prepared a movie, so the cover-only styles could never carry audio. The square inside the card was always a still poster.

The iOS song share panel now offers **Cover + music** and, when the song has a Reel, **Video + music**. Both work with Artwork, Blue, Midnight, and Transparent backgrounds (Transparent requires the updated native exporter described below). A missing Reel leaves Cover + music available. Reduce Motion defaults to the still cover and stops the animated preview; it does not strip sound from the shared clip.

The selected card is captured at 1080 × 1920. The actual cover view is measured relative to that canvas, including title-dependent vertical placement. The native exporter composites upright, aspect-filled video into those bounds with rounded corners, then muxes the selected song's audio. Other card elements stay still. Clips start at the beginning and last up to 15 seconds, bounded by the available song/video duration. Failed media preparation returns an error; it never silently substitutes a silent image.

Instagram's [Sharing to Stories API](https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories/) accepts video as a background and images as stickers. Opaque song styles are exported as one full-screen H.264 movie, with no additional still sticker covering it. The existing copied song URL and Link-sticker instructions remain in place. More uses a video/mp4 system share item for those styles; the transparent movie format is described below. Profile and playlist shares retain their existing image flow.

`StoryCardVideoExporter.swift` renders frames on a serial worker queue. It does not create an audio player or change the app audio session. Only the selected song is downloaded, on request. Capture files and completed/failed temporary movies are cleaned up. The native capability check keeps unsupported platforms and older app binaries on their existing image controls.

iOS view-shot can return a bare absolute path. The bridge normalizes it to a `file://` URL before sending it to AVFoundation; a regression check covers both bare paths and existing file URLs.

Verification commands:

```sh
node scripts/test-ios-song-story.mjs
node --experimental-strip-types --test server/tests/story-share.test.mjs server/tests/playlist-sharing.test.mjs server/tests/app-localization.test.mjs
npm run typecheck
npm run lint
```

The AVFoundation test checks dimensions, duration, orientation, audible selected-song audio, motion inside the card, still text outside the cover, short audio, absent audio, invalid bounds, and cleanup. The iPhone simulator suite is `tests/native/SongStoryVideoChecks.swift`; its receiver inspects the actual native movie and URL without posting to Instagram.

Verified December 6, 2026:

- Native Release simulator build succeeded with the new exporter compiled into the app.
- On iPhone 17e / iOS 26.5, both media choices passed the native Stories handoff for all three backgrounds. A song without a Reel also produced a movie with music. A failed audio download showed a recoverable error and did not send a silent Story.
- All six received movies were 1080 × 1920, 15 seconds, with audible selected-song audio. Independent decoded-frame checks confirmed motion inside video covers and stationary titles/branding; cover-only movies stayed still.
- Cancelling the Instagram guide re-enabled sharing. More exposed the system Save Video action; swiping that sheet down returned to the still-open, responsive Coverlane panel. The final system-sheet run is `ui-tests-7.xcresult`; it corrects iOS 26 test selectors and waits for UIKit's alert animation before tapping Cancel.
- The native AVFoundation checks, 23 focused JavaScript tests, TypeScript check, and Expo lint passed.

Simulator runs use an isolated in-memory test account and a local receiver registered for Instagram's URL scheme. They exercise the real capture, exporter, pasteboard, and native handoff. They do not verify publishing or playback in the real Instagram app. Logs and sample exports are under `.data/dec6-song-story-video/`.

A new native iOS build is required because this adds a module method. An already-installed TestFlight binary cannot receive the native exporter through a JavaScript-only update.

Delivered in **TestFlight 1.0.0 (35)** on December 7, 2026. Apple approved the build and reports it available in **Coverlane Device Testing**. The signed release contains the native exporter and current production bundle; all 185 bundled project source files were checked against the release snapshot. See [TestFlight delivery](app-store/TESTFLIGHT.md).

## Transparent song cards — December 7

The fourth song background removes the entire outer backdrop and retains an opaque black card, cover/video, title, artist, and branding. It is available in both media modes. A checkerboard indicates transparency in the editor and swatch; it is a sibling of the captured view, so it is excluded from the export. Profile and playlist backgrounds are unchanged. Carousel bounds now use the actual style count, including the fourth page.

Transparent exports use [HEVC with alpha](https://developer.apple.com/documentation/avfoundation/avvideocodectype/hevcwithalpha) in a QuickTime `.mov`, with the selected song's audio muxed without re-encoding the video. More shares `video/quicktime`. The existing opaque styles still use H.264 MP4. A separate native capability check prevents older TestFlight binaries from showing a transparent preview they cannot export. This requires a new native build and is **not included in build 36**.

Instagram accepts a video background, but its documented sticker layer is image-only and does not promise HEVC alpha compositing. The app hands off the alpha movie without supplying background colours or a still sticker over the moving card. It explains, before sharing, that Instagram may fill the transparent area and that More saves the transparent file for compatible apps. This does not claim support for movable animated Instagram stickers.

The native export test now decodes start/middle/end frames of both transparent modes, checking zero alpha outside the opaque card after audio muxing. It also independently checks audible selected-song audio, moving versus still covers, and unchanged text. Evidence for this work is in `.data/dec7-transparent-story/` and `.data/dec7-transparent-export.log`.

Verification for the Transparent option:

- The native Release simulator app built successfully with the new Swift method. The installed native sources and bundled sharing components were checked against the working source.
- Two focused UI tests passed on iPhone 17e / iOS 26.5: Cover + music through the native Stories receiver, and Video + music through the fourth carousel page, expanded preview, and system Save Video sheet. Switching back to Blue was also checked. The successful result is `ui-tests-final.xcresult`; earlier attempts were interrupted by simulator encoding timeouts and exhausted Mac disk space.
- Independent Apple-framework decoding of both delivered movies confirmed 1080 × 1920, 15 seconds, transparent outer pixels at the start/middle/end, and an opaque black frame. Cover frames stayed still; the video cover moved. Both files contain audible music (measured RMS 0.1752). The completed movies and inspection reports are retained in `simulator-exports/`.
- Native export regression checks, 23 focused JavaScript tests, TypeScript, and Expo lint passed. Simulator software encoding times are not measurements of iPhone export performance.

These checks do not publish a Story or establish how the Instagram app composites the movie. Delivered in **TestFlight 1.0.0 (37)** on December 7, 2026. Apple approved it and reports it available in **Coverlane Device Testing**. The fresh native archive and production bundle were verified against the tested source. See [TestFlight delivery](app-store/TESTFLIGHT.md).
