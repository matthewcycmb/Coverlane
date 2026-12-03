# Coverlane website analytics

PostHog organization: **Coverlane**. Project: **Coverlane Web**, ID `785781`, US cloud, America/Vancouver reporting timezone.

- [Web overview dashboard](https://us.posthog.com/project/785781/dashboard/2447728)
- [Session recordings](https://us.posthog.com/project/785781/replay)
- [Traffic analysis](https://us.posthog.com/project/785781/web)

The dashboard tracks unique visitors, visits, page views, daily visitors, returning visitors, traffic sources, countries, devices, top pages, popular creators, audio starts, playback failures and play-start latency. Funnels measure visit → playback within one hour, and completed preview → signup prompt → authentication started → authentication completed within 24 hours. Completed authentication includes both new and existing accounts; an email confirmation request is a separate event, not proof of a new account. Cross-browser handoffs can create a separate anonymous journey until identification.

Data begins at deployment; past traffic cannot be reconstructed. Visitors mean distinct browser IDs merged with account UUIDs after sign-in, not a guaranteed count of individual people. Opt-outs, blockers and bot filters affect totals. New retention cohorts need time to mature. Test events (`is_test=true`) are excluded from the dashboard.

## Implementation

`website/src/analytics.ts` queues bounded commands and loads `analytics.js` after the first paint. The PostHog SDK is outside `player.js`. Missing configuration, blocked requests and SDK failures do not block loading, authentication or playback. `POSTHOG_PROJECT_TOKEN` is the public ingestion token; `POSTHOG_HOST=https://us.i.posthog.com`. Set both in Vercel production; `.env.local` is gitignored and excluded from deployment. Never put a personal PostHog API key in a website bundle.

Manual pageviews follow SPA navigation, excluding search text, OAuth parameters and private playlist/share IDs. One `playback_started` is emitted per selected audio source after `audio.play()` resolves; pause/resume does not inflate it. Completion and failure events are separate. Library save/follow/create events occur after successful database responses. Server catalog errors use the Node SDK with a bounded flush after the HTTP response, and do not count as visits.

## Public monthly listeners

Creator profiles use the operational Supabase `sf_listeners` counter, independently of optional PostHog collection. A successful `audio.play()` sends the server-issued song/browser receipt to `web-player/listen`. Page visits, media preparation, next-song prefetch, canceled playback and failed playback do not count. Guest previews and signed-in playback from profiles, playlists and discovery all count. The original mobile counter and authenticated website counter share the same account hash; existing records are preserved.

The rolling total is the number of unique listener hashes with a play in the last 30 days, not the number of clicks or songs. Signed-in accounts deduplicate across devices. Guest browsers retain a random local UUID; their recent rows merge into the verified account when they next listen signed in. The alias also prevents a pending guest request or subsequent signout from recreating a duplicate. Different accounts on a shared browser remain separate. Unidentified visitors on multiple browsers, cleared storage and private browsing can represent the same person more than once; this is not a guaranteed count of humans.

`cl_record_web_listener` and `cl_web_listener_count` are service-only RPCs. The edge verifies the account token, a one-hour HMAC media receipt, current publication eligibility and an IP rate limit. It never trusts a client-supplied account ID. Public responses contain only the aggregate and its observation time. The profile updates after a listen is acknowledged, every 30 seconds while visible, and on return to the tab; older poll responses cannot overwrite newer counts. Recording failure retries once without blocking audio. Both listener activity and inactive guest/account aliases expire after 30 days, with hourly cleanup. PostHog's optional visitors/plays may differ because of opt-outs, blockers, bot filtering and different windows.

Regression checks: `server/tests/web-listeners.test.mjs`, `website/tests/monthly-listeners.spec.ts` (Chrome and WebKit), and `node scripts/test-web-monthly-listeners-db.mjs --deployed` (transactional QA with rollback).

The production rollout passed 14 Chrome monthly-listener cases and 27 WebKit listener/preview/playback cases (one desktop-only exclusion of a mobile dock test). Backend playback/import/listener checks passed 25 tests; the existing optional AAC-generation integration case was skipped. Lint, app/website typechecks and the production build passed. `scripts/verify-live-monthly-listeners.mjs` passed 18 checks against the deployed edge/database, including simultaneous repeated acknowledgements, guest/signup merging, cross-device account deduplication, expiry/renewal, publication changes and access denial. The script removed its temporary creator, listener account, listener rows and aliases. Production `sf_listeners` rows were preserved.

Production deployment `dpl_HmCb8khAQXibe6A91yQ5qB4afLp9` is aliased to `https://coverlane.app`. Fresh Chrome mobile and desktop checks confirmed the displayed profile total matches the live endpoint with optional analytics disabled and no page errors. Automated WebKit requests to the production domain hit Vercel's Security Checkpoint, so Safari-engine verification used the local test suite; no physical iPhone verification is claimed. Non-sensitive check results and screenshots are in `.data/listeners/`.

## Recording and privacy

Session replay reconstructs public-page interactions; it does not record the visitor's device screen outside Coverlane. All form inputs are masked. Audio/video, private library shortcuts, profile identity controls, sidebars and dialogs are blocked or masked. Authentication, search, private library/account, shared playlists and creator/admin editing routes do not record. Recording stops before SPA navigation into these screens. Unknown routes default to no recording. Console/network payload recording is disabled, and snapshot page URLs are sanitized. Recordings retain for 30 days. IP anonymization is enabled in PostHog. No email, password, listener display name, private playlist title or search text is intentionally included in events.

The privacy page explains analytics and has a per-browser opt-out. Do Not Track and Global Privacy Control also disable it. Local and preview hosts do not collect analytics. For deliberate live verification set `localStorage.setItem('coverlane-analytics-test','1')` before refreshing; this marks real interactions as test traffic. Remove the key after verification if this browser should count normally.

Browser tests intercept analytics ingestion and use a test-only bot-filter override; production preserves PostHog bot filtering. They verify actual SDK events, once-only playback starts, preview completion, URL sanitization, private-route recorder shutdown, opt-out and playback when analytics is blocked.

Public artwork uses five-minute Storage URLs on the live page. Before sending
recordings, `analytics-replay.ts` rewrites image attributes to the existing public
media route, including compressed full snapshots and incremental mutations. The
route rechecks publication and signs a fresh URL when a replay is viewed. Live
image loading still uses the prepared URLs. Older recordings keep their original
expired URLs; this change applies to recordings captured after deployment.

The visit-to-first-play funnel includes an intermediate `playback_requested`
step to distinguish browsing without playback from a failed playback attempt.
Authentication returns restore the selected song paused and ready for a user tap;
they do not count as playback requests. Playback requests, starts and failures
continue to be recorded for actual playback attempts.

## Production verification, December 2, 2026

Coverlane Web project **785781** lives in the separate **Coverlane** organization.
The primary dashboard is https://us.posthog.com/project/785781/dashboard/2447728
and session recordings are at https://us.posthog.com/project/785781/replay.
All 15 dashboard queries executed successfully. Real pageviews and real browser
recordings arrived after deployment; recording retention is 30 days. Recording
console logs and network performance capture are disabled in both SDK and project
settings. `/creator` and `/creator/access`, including all nested editor routes, are
excluded by the recording route allowlist and have an extra `data-private` block.

The browser tests verify emitted `$snapshot` events using the real PostHog recorder,
not just the recording-enabled flag. Test transport is intercepted; fake events and
form inputs are never sent to production. A separate browser check confirms playback
works when analytics is blocked. Internal verification visits carry `is_test=true`
and are excluded from the dashboard.
