# Fresh Home shelves and playlist recommendations

- [x] Diagnose and resume the accessible TikTok page; verify audio, video, likes and hosted publication.
- [ ] Finish @votientai91’s remaining pages after TikTok restores normal access.
- [x] Refresh Trending Songs and Popular Playlists on cold launch and after returning from the background. Keep tab navigation stable and ongoing playback unchanged.
- [x] Keep the Home song pool limited to each creator's top 15 eligible songs, with at least 1,000 verified likes.
- [x] Recommend different artists with a related musical theme using the playlist's name, songs, and available musical metadata.
- [x] Use the same recommendations in the new-playlist footer and Add Songs, with full-catalog search still available.
- [x] Verify duplicate exclusion, artist variety, changing themes, launch/foreground behavior, and playlist add/play actions.
- [x] Run lint, typecheck, regression tests, and a mobile build check.

Initial reproduction: Home returned identical arrays on repeated launches. The new-playlist footer took the first eight catalog tracks, all `_aaibelll__`, without considering musical similarity or artist diversity. The TikTok record contained one saved track and an earlier HTTP 403; its public profile became accessible during this investigation and now reports 558 videos.

Keep laptop audio muted. Preserve personal playlists and existing imported songs.

## Implementation

The library owns a persisted Home session counter. A cold launch or a background-to-active transition advances it; inactive/active system-sheet transitions and tab visits do not. Both shelves rotate their lead item and shuffle the remainder, with songs interleaved across creators. The playing queue is a separate snapshot and is not replaced by a Home refresh. Full creator playlists retain descending like order.

Recommendations use playlist names, existing tracks, instrument/genre/mood metadata and hashtags. An unnamed empty playlist can use Liked Songs/follows, otherwise a diverse popular mix. Recommendations exclude already-added tracks, unpublished/unplayable songs and tracks below 1,000 verified likes, then select across matching artists before repeating an artist. This is metadata similarity, not audio genre analysis. Missing metadata uses the available catalog rather than inventing matches.

## TikTok result

One additional eligible track (`7646607641996758273`, 7,244 likes) was imported and published, taking `votientai91` from one to **two** tracks. The initial page supplied 16 videos; 15 were below the 1,000-like rule. The full account reports 558 videos, but subsequent normal browser access returned HTTP 403. Those unexamined videos are not counted as imported or rejected. The complete account import remains blocked by TikTok access.

Hosted audio/video byte-range playback and the website's two-track catalog are verified in `.data/recommendations/tiktok-hosted.json`. The importer now identifies Chrome's TikTok 403/429 error pages immediately, preserving saved tracks.

## Verification

- 114 automated tests pass, including session lifecycle, unchanged top-15 eligibility, related-artist variety, renamed themes, saved-song exclusion, source-qualified IDs and TikTok access errors.
- Lint and typecheck pass.
- `scripts/verify-recommendations.mjs` passes five real-account UI checks: consecutive launches, stable tab switching, diverse/themed suggestions, add/search/persistence and actual muted audio playback. Temporary test users are deleted afterward.
- EAS native simulator build `0c52d522-54eb-4b17-adfc-a3570296b911` finished successfully. `testDiscoveryRefreshAndRecommendationsOnSimulator` passes on an isolated iPhone 16e / iOS 26.5 simulator: real sign-in, stable tabs, muted playback, foreground/cold-launch refresh, retained selected song, themed playlist creation, adding a recommendation and multiple artists in Add Songs. Screenshots were inspected.
- Initial native harness attempts tapped before the opening fade or dropped characters during automated bulk typing. Waiting for the opening overlay to disappear and entering test credentials one character at a time resolved the harness failures; no authentication behavior was changed.
- Temporary QA accounts and the isolated test simulator are deleted; the native screenshots and passing result bundle are retained. The import service is restored with normal periodic sync; TikTok retains its access-error cooldown. The physical iPhone was not changed in this round.
- Native result: `.data/recommendations/native-discovery.xcresult`; exported screenshots: `.data/recommendations/native-verified-attachments/`.
- Evidence: `.data/recommendations/`.
