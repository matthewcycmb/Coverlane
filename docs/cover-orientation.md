# Cover orientation

The November 30 report reproduced on iPhone 16e after returning from the background. The playing video was upright; the fallback Instagram grid thumbnail was rotated 90 degrees. Track changes and foreground changes recreate the video view and expose that different image. The captured sideways cover matched the imported JPEG (SSIM 0.983). No rotation transform or rotated video metadata was responsible in the reproduction.

Imports now generate a square poster by decoding a frame from the same video with FFmpeg's normal orientation handling. They use the same center crop as the player. The poster has a versioned URL (`-poster-v1.jpg`) so old cached thumbnails are not reused. Refreshes and video backfills preserve this contract. If frame decoding fails, the import uses the neutral artwork placeholder rather than an unrelated, potentially rotated thumbnail.

The playing track, cover component, recent searches, and listening history resolve current catalog artwork instead of retaining an obsolete URL. Audio files and the order/position of an existing queue are unchanged by this metadata resolution.

For an existing local catalog, stop the import worker, run `node scripts/repair-cover-posters.mjs`, then restart it. The script backs up the catalog, writes new poster files, and retains the original images and videos. The normal publisher uploads the new files before switching the hosted catalog. Do not run a second writer against `library.json` while the worker is active.

Regression coverage includes a real FFmpeg import with a deliberately sideways thumbnail, refresh preservation, cached queue/search/history references, browser playback and metadata refresh, and an iPhone comparison against all four image orientations. This prevents a thumbnail change from being misdiagnosed as a native rotation problem.

The migration covers all 90 retained AIBEL tracks. DJ Natron's 300 Reels were imported with matching posters, audio, and silent video; 273 were automatically published and 27 held by the existing song-review policy. All 308 currently published tracks across the two profiles have video-derived covers in the hosted catalog. Publication decisions and creator ownership were preserved.

Build 1.0.0 (3) passed the four targeted tests on the physical iPhone 16e with zero failures. The orientation check compared three consecutive songs before and after returning from the background, then after turning the device. The other checks verified background audio, system controls/metadata, and playback from the imported DJ Natron profile. Screenshots and results are retained locally under `.data/previews/orientation/after` and `.data/native-checks/round10-final.xcresult`.
