# Native video playback repair — December 4, 2026

The recording identifies `sxminh0/DfaBJdJyn5O`, “I really Want to Stay at Your
House.” Its MP4 contained VP9. AVFoundation rejected it with errors -11869 and
-12430, while the next creator's H.264 video decoded successfully. The file
extension alone was not a reliable compatibility check.

## Changes

- `retainVideo` probes the video stream. Compatible H.264 is copied without
  recompression; incompatible streams become silent H.264/yuv420p at their
  original resolution, with fast-start metadata and a versioned URL. The private
  scheduled import worker has been rebuilt successfully with this change.
- `repair-native-videos.mjs` audits bounded MP4 headers, repairs incompatible
  files, and changes only a track's video reference with a database
  compare-and-swap. Originals remain in storage. Its resumable ledger is under
  `.data/video-repairs/`; local catalog and archive receipts are updated to match.
  No importer should run against the local catalog during this operation.
  `--reuse-uploaded` can recover a completed upload whose catalog update failed;
  it compares decoded frames against the source (SSIM at least 0.98) and checks
  codec, dimensions, duration and frame rate before accepting that existing file.
- Local backfills can opt into `--hardware` on macOS. The measured VideoToolbox
  quality setting achieved SSIM 0.9943 on a real 1080×1920/60 fps source and
  decoded successfully in AVFoundation. Every output is checked for codec,
  resolution, frame rate, duration and storage size before publication. Normal
  cloud imports continue using libx264 CRF 18.
- Media authorization previously scanned every creator's JSON. A GIN index of
  referenced filenames now narrows candidates before the existing publication
  and ownership checks. The migration preserves the deployed engagement and
  view-receipt projection; it does not cache authorization decisions.
- Visible native video surfaces retry transient errors at most twice. They
  reuse the shared player, discard failed cache entries on reload, and realign
  with the latest audio time. Hidden or released surfaces never start a retry.

## Verification

- The exact reported video fails Apple's decoder before repair and passes
  afterward at 1920×1080.
- The live catalog audit inspected 11,876 video references and found 160 VP9
  files. All 160 are now repaired. A fresh audit reports zero incompatible or
  unknown formats, and independent storage checks pass for all 160 replacement
  files, including their codec, byte count and original dimensions. Evidence is
  in `catalog-final-audit.log`, `storage-verification.log` and
  `verified-storage.json` under `.data/dec4-video-fix/`.
- Full-range H.264 (`yuvj420p`) is accepted alongside `yuv420p`; an actual Apple
  decode verifies this color-range case. One 93.93-second reel exceeded the
  storage object limit with the default hardware quality setting. Its verified
  replacement uses a bounded bitrate at the same 1080×1920 resolution and frame
  rate, passes Apple decoding, and measures full-resolution SSIM
  0.9846–0.9878 at three sampled times. It was uploaded without overwriting the
  original and published through the same content-verified recovery path.
- The database lookup fell from 291.524 ms to 3.370 ms. A live media redirect
  measured 0.59 seconds after the fix, compared with earlier 5–7 second requests.
- Database regression checks compare 32 old/new candidate results, exercise
  immediate updates/removals, and verify service-role-only access.
- Real encoded video tests check VP9 conversion, original dimensions and frame
  rate, silent output, fast-start metadata, and bit-identical H.264 packet copying.
- Retry tests cover a failed shared surface, current audio alignment, one-owner
  behavior, bounded attempts, and cancellation when hidden or released.
- The application suite has 306 passes, one skip and no failures. Lint and
  TypeScript checks pass. Evidence is in `.data/dec4-video-fix/`.
- On the iPhone 16e running TestFlight build 27, the reported video changed in
  all 12 sampled frames. The same device passes Library → Home → Library state
  retention and completed-song replay/Next wrapping. Device test evidence is in
  `build27-verified.xcresult` (video and navigation) and
  `build27-completion.xcresult` (navigation, replay and Next). The first combined
  run's completion check used the wrong XCTest element type for the native
  slider; the corrected check uses its observed accessible wrapper and passes.

## Release

Build 27 was uploaded directly to App Store Connect and installed through the
existing private Coverlane Device Testing group. The compiled Hermes bundle was
disassembled and checked for the new video retry and removal of obsolete
tab-reset callbacks. Its SHA-256 is
`5b62de32c2cc5158553b64724319a5047bcb769756d3285ee38b8c7ee3672aa1`.
The native binary and native inputs were verified against build 26 before reuse.
The public App Store submission and wider TestFlight group remain unchanged.
