# Coverlane website analytics

Project: **Coverlane Web**, ID `785781`, US PostHog cloud, reporting timezone America/Vancouver.

- [Website traffic dashboard](https://us.posthog.com/project/785781/dashboard/2447728)
- [Web analytics explorer](https://us.posthog.com/project/785781/web)

## Current collection — December 14, 2026

Production deployment: `dpl_Ck4cWdJJyqzePKptL6LBHejMSSjv`, aliased to https://coverlane.app.

Pageviews run automatically, without a consent popup or an opt-in prerequisite. PostHog uses `cookieless_mode: 'always'`, memory-only persistence, and `person_profiles: 'never'`. Project `cookieless_server_hash_mode` is enabled (2). No account ID is sent and no new session recordings are made. Old PostHog cookies/storage are cleared without touching sign-in or library storage.

A landing is queued before React/player rendering in `website/src/main.tsx`. The SDK loads asynchronously immediately, rather than waiting for requestAnimationFrame (which can stall in hidden tabs). Pageviews send immediately instead of waiting for the regular event batch.

The route observer counts subsequent SPA navigation. Reloads and back/forward-cache returns also count. Re-renders, unchanged privacy preferences and tracking-only query changes do not add views. Different private playlists count separately, but their identifiers stay only in the in-memory deduplication key; URLs sent to PostHog are redacted.

Saved refusals, the privacy-page opt-out, Do Not Track and Global Privacy Control remain respected. Local/preview domains, bot filtering, blockers, disabled JavaScript and network failures can prevent capture. Do not promise 100% of human visits. SDK opt-out methods are ignored in cookieless always mode, so Coverlane enforces its own check before loading and in `before_send`.

The Privacy choices footer control opens a permanent setting at [/privacy/#analytics](https://coverlane.app/privacy/#analytics); it never opens a popup. The privacy/cookie notices were updated December 14 without changing the terms acceptance version.

## Dashboard definitions

There are 16 insights. Auto refresh while on page is enabled in the connected browser at the shortest offered interval (15 minutes); the Refresh button requests an update sooner. Top counters:

- **[Pageviews + estimate](https://us.posthog.com/project/785781/insights/j4Fsmvnl)** totals recorded pageviews plus the selected share of the 4,100 estimated missing pageviews. The standalone card opens on the last 30 days. On the dashboard it follows the dashboard date range.
- **Creator profile views:** those pageviews where `page_type = artist`; insight `15476584`.
- **Visits (sessions):** distinct PostHog sessions with a pageview.
- **Visitor identities (estimated):** distinct analytics identities, not a census of people.

All insights filter to `app=coverlane_web`, `environment=production`, `$host=coverlane.app`, exclude `is_test=true`, and apply the existing internal/test-account filter. Percentage comparisons were removed across the collection change.

Cookieless server identifiers rotate daily. They may group people sharing network/browser characteristics; multi-day visitor totals are not unique people. Cross-day retention is therefore replaced by daily pageviews. The country card is replaced by pageviews by collection method because cookieless mode does not collect geography. Referrer/device cards count pageviews, and conversion funnels are explicitly labelled estimates.

A playback start counts only after audio actually begins; pause/resume does not add another start. Sign-in completion requires successful authenticated access, not merely requesting a confirmation email.

## Historical collection gap and recovery audit

The December 7 privacy change made analytics opt-in-only; removing its automatic popup left new visitors unmeasured. Before the December 14 fix, the last-seven-days dashboard reconciled exactly with its stored data: **768 pageviews, 293 sessions, 230 visitor identities**. These are recorded totals, not the actual total traffic.

Recorded daily pageviews fell from 705 on December 7 to 43 on December 8 and then single digits. The dashboard prominently marks December 7–14 as an incomplete measurement period; zero events must not be interpreted as zero traffic.

Recovery checks:

- A raw project-wide query found no extra pageviews excluded by the app/domain/environment dashboard filters.
- All 178 recorded page-leave events and all 2,818 recorded playback starts in the affected pre-fix interval already had a corresponding recorded pageview ID. They provide no additional missing pageviews to restore.
- Vercel Web Analytics showed zero visitors/pageviews and an SDK setup prompt for the missing period. Enabling the Vercel feature had not supplied an independent pageview dataset.
- Hosting/CDN request counts include assets, bots and retries; they are not interchangeable with browser pageviews.

No historical events were deleted, fabricated or backfilled from estimates. No reliable source of additional historical pageviews was found. Private API snapshots, before/after dashboard definitions and verification evidence are stored in gitignored `.data/posthog-audit-dec14/`; do not publish this directory because it contains authenticated diagnostic material.

### Estimated traffic during the gap

The original model suggests **about 3,400 missed pageviews** (rough range 2,600–4,100). About 2,300 of those views were on creator profiles. The same method suggests about 1,100 missed sessions. One person can start multiple sessions.

Matthew chose the upper estimate of **4,100** for the top-left Pageviews + estimate card (insight 14955530, tile 16719958). The 105 observed views during the gap bring the estimated total for those hours to 4,205. Only that card includes the adjustment. Daily pageviews, breakdowns, creator profiles, sessions, visitors and funnels still use recorded events.

The card calculates the adjustment in PostHog SQL without ingesting events. Allocate 4,205 across the affected hours in proportion to the filtered Vercel counts below, subtract each project day's recorded views during the gap, and distribute rounding remainders to keep the total at 4,100. The additions for December 7 through 14 in project time are 244, 869, 665, 416, 488, 521, 561 and 336 respectively. For partial days, the card spreads each addition evenly across the affected hours. Only the share within the selected window contributes. Use this card for sitewide totals. Filters that exclude recorded production views suppress the adjustment, but when there are no recorded views to filter, the model cannot tell which segment the missing traffic belongs to.

The production domain switched to opt-in measurement at 23:45 UTC on December 7 and to cookieless measurement at 15:23 UTC on December 14. PostHog recorded 105 pageviews, 75 creator profile views and 44 sessions within that interval. The earlier 768 figure above includes traffic before the switch on December 7.

Vercel Observability provides a proxy for browser loads. Count production GET requests to `coverlane.app/player.js` with HTTP 200 or 304 and `coverlane.app` as the referring host. Exclude requests with a bot category or a prefetch flag. Sum hourly buckets and prorate the five-minute buckets at both deployment boundaries. This gives approximately 1,646 qualifying requests during the gap. A player load can support multiple pageviews.

| Full UTC day in 2026 | Filtered player requests | Recorded pageviews | Creator profile views | Sessions |
| --- | ---: | ---: | ---: | ---: |
| Dec 3 | 242 | 410 | 288 | 159 |
| Dec 4 | 217 | 391 | 264 | 130 |
| Dec 5 | 900 | 2,224 | 1,382 | 657 |
| Dec 6 | 1,263 | 3,178 | 2,251 | 1,009 |

For each metric, average the four daily ratios to player requests, giving each day equal weight so the weekend spike does not dominate. Multiply by the estimated requests in the gap, subtract the observed count and round to hundreds. For pageviews, 2.12 views per request implies about 3,500 total views including the 105 recorded. Applying the lowest and highest daily ratios (1.69–2.52) and rounding the limits outward gives the range above. It shows how much the result varies with the day chosen. Browsing habits, browser caching, test traffic and undetected bots can move the actual total outside that range.

## Verification

- 28 final mobile/desktop Chrome analytics checks passed, including no-consent first visits, exact navigation/reload counts, no animation frames, no persistent identifiers, URL redaction, legacy-identifier cleanup, preserved sign-in, opt-out/signals, and playback with analytics blocked.
- Four Chrome legal-page checks passed for the updated notices, links, layout and JavaScript-disabled accessibility.
- Root lint/typecheck and website lint/typecheck passed.
- Production creator-profile landings and a reload each emitted exactly one `$pageview` with the correct profile path, cookieless marker and project token; PostHog returned HTTP 200. QA visits were flagged `is_test=true`, and the browser's original preference was restored afterward.
- New non-test cookieless traffic and playback were independently observed in PostHog. All saved dashboard queries ran successfully; the new creator counter was checked against production data.
- Production bundles match the tested local build apart from esbuild's local-only leading `"use strict";` directive.
- The installed Playwright WebKit executable is unavailable, so Safari automation did not run. No Safari or physical-iPhone verification is claimed.

## Operations

`POSTHOG_PROJECT_TOKEN` is the public ingestion token; `POSTHOG_HOST=https://us.i.posthog.com`. Keep secret/personal API keys out of browser bundles. Keep server-side cookieless ingestion enabled before deploying SDK cookieless mode.

For intentional live QA, set `localStorage.setItem('coverlane-analytics-test','1')` before loading the page, and restore its previous value afterward. Automated tests intercept ingestion and use a test-only bot-filter override; production preserves bot filtering.

Creator monthly-listener totals use the separate operational Supabase counter. Its existing persistent listener measurement still requires the legacy explicit optional-analytics choice; automatic cookieless pageviews do not grant that permission. Changing website traffic collection does not change those service counters.

Historical session recordings remain available only for their existing retention period. New collection does not create recordings, identify signed-in users, or capture input text.
