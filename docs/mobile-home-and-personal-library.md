# Home and personal library

- [x] Keep Liked Songs as the first, top-left playlist shortcut, with square heart artwork.
- [x] Remove the large recommendation player card from Home.
- [x] Add square song cards under **Trending Songs**, connected to the persistent player and song-save menu.
- [x] Add square public creator playlist cards under **Popular Playlists**.
- [x] Rename Your artists to **Popular Artists**, retaining three artists per row.
- [x] Remove automatic creator listings from Your Library; retain personal playlists and Liked Songs. The user confirmed this scope.
- [x] Verify creation, playback, liking, adding/removing songs, and persistence end to end.
- [x] Verify responsive layout, ranking, navigation, and onboarding transitions.
- [x] Build and test on the iOS simulator; leave the sleeping user's physical phone alone.

Use Coverlane's black/blue palette and native glass controls. Popular lists use verified source likes; the December 1 update refreshes their Home presentation order each session while creator playlists retain descending like order. Do not invent listener or save counts. Home's playback pool remains restricted to the top 15 eligible songs per creator. Keep laptop audio muted. Reclaim only safe caches or media whose hosted copy has been verified.

## Verification

- `scripts/verify-home-library.mjs`: eight end-to-end checks pass against isolated real backend accounts. Covers creating a playlist, adding songs, playing/pausing actual audio with laptop output muted, liking from Trending, renaming/removing songs, deduplication and a fresh authenticated session.
- The small-screen check verifies three artist columns at 320px. Native iOS uses the existing system Liquid Glass controls.
- `server/tests/home-feed.test.mjs` verifies source-like ranking, each creator's top-15 recommendation cap, eligible public collections and unchanged source data.
- Production iOS simulator build: `2937b677-7d81-4a93-9a37-be78abf4f1c4` (EAS `simulator-verification`).
- Native `testHomePersonalLibraryOnSimulator` passes: Home layout, a personal-only Library, create/add/play/pause, app relaunch, and reopening the same playlist with both songs retained. The test handles iOS's password-save prompt separately from app navigation. Result: `.data/home-library/simulator-verified.xcresult`.
- Lint, typecheck and all 106 automated checks pass. The temporary QA account and simulator were removed after verification.
- Evidence: `.data/home-library/`. No personal playlists were deleted.
