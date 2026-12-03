# Playlist tap areas, island continuity, and creator changes

## Diagnosis

The playlist screenshot and November 30 13:54 recording were inspected without playing laptop audio. Two targeted browser reproductions failed before changes. The physical iPhone build 10 also failed the count-area regression: the coordinate beside Options was outside the song button’s frame.

- Tapping the like-count label did not create a playback selection. The count was a sibling of the song Pressable, so only the artwork/title area handled playback.
- Switching from Home to Library disconnected the existing island element. Its pathname key destroyed and recreated the island, restarting artwork fades and playback-meter animation on every tab/stack transition. The recorded capsule's position was stable; its contents restarted.

The like count now belongs to the existing play/select Pressable, including its surrounding row space. Options remains a separate control. The island retains one component instance across browsing routes; full-player/modal routes still hide it. No navigation animation or audio instance was added.

## Software verification

All 64 server tests pass. Expo lint and TypeScript pass. Five focused browser checks pass: the two original island scenarios (including small-screen Reduce Motion), buffering/cancel/resume behavior, count-tap playback/selection with independent Options, and island identity/geometry across all tabs and retained playlist navigation.

## Catalog

Arjav Jain is `theguitark1d`. The developer removal endpoint deleted the creator, revoked creator access, stopped sync, and recorded a permanent removal marker. The publisher removed the hosted profile and its unshared media. Home recommendations use the current catalog and no longer include that creator.

`xnxvyn` was fully scanned: 70 Reels discovered, 63 qualifying tracks imported, seven below the 1,000-like threshold, no failed Reels. All 63 are published in descending like order; Home uses only the creator's top 15. Hourly refresh is enabled while the Mac import service and connected browser remain available. Personal link: https://songify-profile.vercel.app/artist/xnxvyn/.

Live checks passed for the production directory, profile, 63-track count, top-15 recommendation set, removed profile/API 404s, and ten audio/video/artwork byte ranges. The public profile screenshot was visually inspected.

## Build/device verification

EAS build 1.0.0 (11), `e71d556b-31fb-4ac8-87e9-c436ecea7194`, finished successfully and is installed on iPhone 16e. Its compiled native queue marker, production HTTPS endpoint, absence of the developer token/diagnostic overlay, and code signature were verified. The existing development signature was reused without a new Apple login.

Both physical-device checks pass (96 seconds, zero failures): numeric-area song selection, the expected player title and play state, stable island geometry across Home/Library/Search/Profile and the retained playlist, and island expand/collapse, pause/resume, four consecutive Next actions, full-player presentation, and Search. The count-area check failed on the old build 10 and passes on build 11. Compact, expanded, and selected-playlist captures were visually inspected. Laptop checks remained muted. The App Store/TestFlight builds and review notes were not changed.

Evidence is retained in `.data/previews/round15/`; targeted tests are `tests/playlist-taps-and-island-tabs.spec.ts` and `testPhonePlaylistCountAndIslandTabs` in `tests/native/PlaybackChecks.swift`.
