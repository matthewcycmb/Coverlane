# 1,000-like catalog and top-15 Home recommendations

## Implemented and verified

- Imports, public catalogs, media authorization, creator publication, and creator playlists now require an exact integer like count of at least 1,000. Unknown/hidden counts do not qualify. Explicit owner hides/deletions remain private; automatic music classification stays disabled.
- Main creator playlists keep descending like order. Home independently ranks each creator, takes up to 15 eligible unique tracks, then shuffles their combined pool. Full catalogs are not truncated. Custom creator playlists retain their intentional order.
- The Supabase database migration and Edge Function have been deployed. Live private-fixture checks accepted 1,000 likes and rejected 999, verified creator ownership and retained deletion behavior, then removed the fixture and its photo.
- Imports now load Instagram’s Reels route first so the Reel query is initialized. Grid-only fallback is still reported as partial. Pagination detects repeated cursors and reports any discovery limit.
- Two media extractions can overlap while Instagram metadata requests remain serialized and paced. Request-limit responses stop new work and preserve completed tracks. Downloads validate byte ranges, limit concurrency, retry temporary connection failures, and reject truncated files. Upload checkpoints are saved atomically after every file; failed batches wait for all active workers before retrying, and large uploads receive a ten-minute transfer allowance.
- Reuse verified video metadata from Instagram's profile listing instead of reopening every Reel. The complete Reels list remains authoritative, so videos hidden from the profile grid still use their individual page. Saved and below-threshold tracks do not trigger redundant metadata loading; hourly checks limit this extra listing pass to two pages. A live K.ancho_0 check found all 15 Reels and reused media for all 13 eligible tracks, with author validation intact.
- Import tabs mute media and maintain that setting as new elements appear. Browser tests launch Chrome with audio muted. No test intentionally plays laptop audio.

## Validation

- TypeScript and Expo lint pass.
- All 62 server tests pass, including minimum-like boundaries, hidden/removed content, top-15 pool and queue eligibility, bounded import concurrency, request-limit handling, video orientation/synchronization, exact range downloads, verified video archival/recovery, listing metadata reuse, normal Reel-page loading, targeted media authorization, and bounded website retries.
- Mobile browser test passes: 30 Home previews and the actual play queue contain exactly the top 15 from each of two 23-track fixture creators. Their full playlists still contain all 23 songs in descending like order.
- Build 1.0.0 (6) is installed on iPhone 16e. The unchanged native application was reused with a fresh Expo/Hermes bundle, original development signing identity and entitlements, and a verified code signature. Public API configuration and absence of developer secrets were checked.
- Both physical iPhone checks passed: live recommendations belong to the top 15 per creator; Library keeps its playlist and scroll position across tab changes. Screenshot inspected. Test runner removed and standalone Songify relaunched. These checks do not start audio.
- Final desktop and mobile website checks pass across all 17 hosted creators: directory entries, profile names, artwork, track totals, playlist links, narrow-screen layout, and removed-profile/song 404s. Each requested creator's production page, top audio/video byte ranges, avatar, and track link were also checked.

## Import status

All 15 requested profiles were fully scanned and published with 2,346 playable tracks. CountertopDJ and DJ Amplitude were also fully refreshed, bringing the full catalog to 2,629 tracks across 17 creators. Home contains exactly 245 eligible recommendations, at most 15 from each creator, verified against the real hosted catalog with multiple shuffle seeds and the playback queue. Full creator catalogs remain intact.

One Chr1ssjaa Reel (`DcPfQ_4TsMp`) still reports no downloadable audio after retrying its normal Reel page; its 201 other qualifying tracks are published. All other full scans completed without unavailable Reels. Per-creator counts, scanned totals, and personal URLs are in [creator links](creator-links.md).

The final audit confirmed local/hosted track IDs and order match, every public track has at least 1,000 likes, and all 7,887 audio/video/artwork references have valid local files or verified hosted-video records. Upload signatures match the catalog. Hourly checks are restored for all 17 creators; the Mac service and connected Instagram browser must remain available.

Canonical handles use Matthew’s confirmed original `_aaibelll__`, `b._.hyeon_7`, and `nanda.adiputra_`. The repeated list omitted their underscores; the first two alternate handles were unavailable and the third belonged to a different account.

## Import recovery and disk space

- Instagram's older per-Reel endpoint began redirecting to its homepage while the browser remained signed in. Imports were paused and the response checked. The normal Reel page contained the requested public media data; the importer now reads it with author/code checks and preserves stops for explicit access restrictions. Zach's previously failed Reel was recovered; his completed catalog now has 160 tracks.
- The local service supports a verified cloud video cache. Live verification archived one already-published video, confirmed matching 128-byte ranges through local and public APIs, and confirmed unauthenticated local access still returns 401. Publisher checkpoints retain archived references rather than uploading or extracting the same video again.
- Rebuildable developer caches were cleared. Matthew additionally approved deletion of 34 older Konvo IPA/APK/AAB packages, reclaiming 1.98 GiB; builds 436–438, Xcode archives, source, screenshots, logs, and simulator data were retained. Separate verified video-cache cleanup reclaimed additional space while retaining the hosted media.

## Media loading at the larger catalog size

- Final browser checks exposed 503 responses and blocked images during concurrent media loads. Each media request previously fetched the entire catalog, including all captions and listener totals. A 17-image reproduction failed 15 requests at the 12-second timeout. Separate component checks confirmed full-catalog reads were the bottleneck; Storage signing succeeded for all 17 requests.
- Added a service-only Postgres lookup returning only profiles and track fields referencing the requested file. The existing authorization rules still decide access, with no cached permission decisions. The migration and Edge Function are deployed.
- A live transaction verified the 1,000-like boundary, hidden/deleted tracks, owner isolation, shared assets, profile overrides, review-account privacy, and immediate deletion behavior; fixtures were rolled back. Anonymous and authenticated roles cannot execute the lookup directly.
- All 17 targeted database reads completed in 1.1–1.2 seconds, returning at most 201 bytes each. The deployed public media endpoint then passed all 17 concurrent requests in 479–934 ms. Final mobile and desktop browser checks passed after this fix.
- The website retries one transient catalog request failure while retaining immediate 404 behavior and avoiding stale-profile fallbacks. The production deployment is live, and the final verification passed all 17 production profile/track links and their media checks. Mobile/desktop captures were inspected after all playlist artwork loaded. Lint, app typecheck, and website typecheck pass.
