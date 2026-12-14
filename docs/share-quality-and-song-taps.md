# Sharing quality and song taps — December 4, 2026

The supplied recordings show the native app's song-sharing sheet and a saved
playlist, rather than the website. The fixes are shared across creators.

## Findings and changes

- The sharing sheet displayed an extra spinner below the theme controls during
  export. It now keeps the layout steady and shows “Preparing…” on the selected
  share destination until preparation finishes.
- Story snapshots were rendered from a small carousel preview, and the video
  exporter produced 720 × 1280 output. The card now renders at a full-size layout
  chosen for the device density, with only the preview wrapper scaled down. PNG
  backgrounds and videos
  target 1080 × 1920; transparent stickers target 1080 pixels wide. Image
  downsampling is disabled for these captures. Capture dimensions account for
  iOS points versus Android pixels.
- Reel imports selected the smallest available video variant. New imports now
  select the largest available variant and retain that video without another
  video compression pass. New posters preserve up to 1080 square pixels from the
  source, instead of being limited to 600 pixels. Small sources are not enlarged
  during poster generation.
- Finishing one song could trigger recommendation ranking over the full catalog
  while the next song was being selected. With 9,218 songs, the original repeated
  sorting took roughly 209–272 ms on the development Mac. Selecting each winner
  with a linear scan reduced the same calculation to roughly 16–27 ms. Ranking
  retains its previous scoring, diversity and exploration results.
- Listening history now affects saved-playlist recommendations on the next visit,
  rather than reranking after each song switch. Explicit playlist and preference
  edits still update recommendations immediately. The first two creators in a
  mixed playlist are prepared in the background, and song-row vertical padding is
  included in the tap target. Playback still begins on a completed tap, preserving
  scrolling gestures.

## Verification

- TypeScript and Expo lint pass. The production iOS Hermes JavaScript export
  succeeds.
- Full Node suite: 286 passed, one skipped, no failures, including the new poster
  quality check and the existing streaming/audio/orientation regressions.
- Regression coverage checks source resolution, recommendation output, history
  updates versus revisits/edits, and platform-specific capture pixel dimensions.
- Mobile browser checks use the recorded three-song playlist and real catalog
  metadata with isolated account/media fixtures: twelve alternating taps at row
  edges select the intended song; share themes, expansion, link copying and
  controls at 320 × 568 work without JavaScript errors. These checks do not measure
  physical-device audio startup time.
- Native audio harnesses pass queue switching, shuffle, automatic advancement,
  bounded preparation, expired-media recovery, slow networking and interrupted
  requests. No analytics or live accounts are used by those checks.
- The actual Swift exporter passes a generated-media check: upright 1080 × 1920
  output, a maximum 15-second clip, and the selected audio track.
- A paired iPhone 16e runs the actual card layout and native capture helper with
  bundled artwork in an isolated QA app. The captured canvas/background are
  1080 × 1920 and the transparent sticker is 1080 pixels wide. Both image outputs
  were visually inspected. Production app data and Instagram were not used.

## Source and release limits

The recorded “Just Give me a Reason” Reel currently has a 636 × 358 retained
source. The public progressive sources inspected for that same Reel have the
same resolution. A larger export improves card/text rendering and avoids another
resolution reduction, but cannot reconstruct source detail that was never stored.
Existing catalog media has not been bulk reimported or upscaled. The import
quality changes apply when new media is imported or a poster is regenerated.

The Swift exporter requires a new native app build; a JavaScript-only update
cannot deliver that change. No production release or TestFlight upload was made
as part of this fix.
