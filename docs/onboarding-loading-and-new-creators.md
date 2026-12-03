# Onboarding transitions and new creators

- [x] Keep onboarding action labels and button geometry stable while saving; block duplicate submissions.
- [x] Remove the intermediate “Opening your account…” page; fade into Home after account data is ready, preserving error recovery.
- [x] Verify slow responses, failures, successful onboarding, accessibility and the installed mobile build.
- [ ] Finish TikTok @votientai91. One verified remix is extracted and published; the full catalog is pending TikTok access.
- [x] Complete imports for chandchendz, mattmusiccc, liambrandon__, dee.viiinnn, e.yrds and avelinmymood.
- [ ] Finish Decembx's remaining Reels after Instagram's HTTP 429 limit clears; 1,196 tracks are saved and published.
- [x] Verify all saved eligible tracks against the hosted catalog, sampled audio/video, like ranking, top-15 recommendations and creator URLs.

Continue the existing rule: at least 1,000 verified likes, sorted descending; Home recommendations use each creator's top 15. Do not change published creator ownership or remove existing media. Keep laptop audio muted. The user authorized both platforms to proceed independently. TikTok's normal browser access now returns 403; no challenge was bypassed.

## Verification

- `scripts/verify-onboarding-transitions.mjs`: all eight checks pass, including delayed saves, duplicate-tap prevention, error/retry, an actual intermediate fade, and Reduce Motion. Temporary test accounts are removed.
- The onboarding cloud build was installed and its completed-onboarding/foreground transition verified before the user put their phone away. Subsequent Home changes use simulator verification only.
- `server/tests/tiktok.test.mjs`: platform identity, verified likes and the 1,000-like rule pass.
- `server/tests/cloud-media.test.mjs`: verified hosted audio/video caching preserves authorized range playback and hides removed media.
- Low-space imports now stop before extraction and retain their catalog; a regression verifies a successful resume. The resumable batch also retries dropped local connections.
- The archived-media index is cached by file revision instead of reparsed for every uploaded file. Replacement/removal invalidates it; the regression verifies this. A 6,021-file lookup took 31 ms locally.
- Publishing reproduced an `UND_ERR_SOCKET` connection closure during uploads. The same file succeeded on a fresh request. Bounded retries now recover transient connection/gateway failures, preserve upload checkpoints and stop on permanent denials. Regression tests exercise recovery, complete file bodies, catalog publication ordering and a persistent outage.
- Chrome's browser-rendered HTTP 429/403 pages are now detected before URL/loading checks. Both Reel loading and profile discovery stop immediately instead of attempting more navigation. The real error was reproduced and covered by regression tests.
- Lint, typecheck and all 106 automated checks pass after the publishing and browser-error fixes.
- Evidence: `.data/onboarding-loading/`, with no credentials in public documentation.

## Catalog delivery

| Creator | Published eligible tracks | Import status | Profile |
| --- | ---: | --- | --- |
| chandchendz | 119 | Complete; 143 Reels checked | https://coverlane.app/artist/chandchendz/ |
| mattmusiccc | 18 | Complete; 52 Reels checked | https://coverlane.app/artist/mattmusiccc/ |
| liambrandon__ | 157 | Complete; 300 Reels checked | https://coverlane.app/artist/liambrandon__/ |
| dee.viiinnn | 224 | Complete; 290 Reels checked | https://coverlane.app/artist/dee.viiinnn/ |
| e.yrds | 15 | Complete; 144 Reels checked | https://coverlane.app/artist/e.yrds/ |
| avelinmymood | 124 | Complete; 138 Reels checked | https://coverlane.app/artist/avelinmymood/ |
| decembx | 1,196 | Partial; Instagram HTTP 429 stopped the full import | https://coverlane.app/artist/decembx/ |
| votientai91 (TikTok) | 1 | Partial; remaining catalog blocked by HTTP 403 | https://coverlane.app/artist/votientai91/ |

The TikTok track has 3,054 verified likes. Its actual extracted audio, upright silent video, poster and avatar are hosted. This is not a completed import of the account's 557 videos.

Hosted verification compares the website catalog with the streaming API, checks descending verified likes, and exercises audio/video byte ranges plus artwork and creator links. Results are recorded in `.data/onboarding-loading/hosted-creators-verified.json`.

## Remaining source access

Decembx's full discovery found 1,408 Reels; 1,212 were checked before the rate limit. One was below 1,000 verified likes, and one was confirmed by Instagram to have `has_audio: false`. Fourteen interrupted items need retry and 196 remain unchecked. Nothing was presented as a successfully imported song without extracted media.

One full resume attempt is queued after a one-hour cooldown, with ordinary creator synchronization deferred for two hours to leave that queue clear. It stops if Instagram still restricts access. The worker also verifies the published catalog after a successful import. This requires the Mac, import service and connected Kimi browser to remain running. Schedule: `.data/onboarding-loading/import-resume.json`; live outcome: `.data/onboarding-loading/autoresume-result.json`; log: `.data/onboarding-loading/autoresume.log`.

TikTok remains separately blocked by HTTP 403. Its single saved remix is usable, but the remaining account catalog is not complete. Routine checks are deferred for 24 hours. No login challenge, request limit or access denial was bypassed.
