# Automatic public-profile Reel sync

## Agreed behavior

Creators provide a public Instagram profile URL only. Coverlane must not ask for their Instagram login, cookies, or an OAuth connection. Import only Reels with an exact, visible like count of at least 1,000. Keep most-liked-first ordering, owner edits, hidden/deleted songs, creator removals, and the existing top-15 recommendation pool.

## Findings

The installed app already reads the hosted Supabase catalog and refreshes while active and on returning to the foreground. The website reads the same catalog. Publishing a song is a backend operation; it does not need an app build.

The existing hourly importer runs on the Mac and depends on its browser session. Its incremental scan stops after two pages, and partial discovery is incorrectly recorded as a successful check. A stale full catalog upload can also discard tracks added by a different worker.

Meta Business Discovery can inspect other public professional accounts from an operator account, but it does not cover all public accounts or reliably expose the media needed here. Meta omits some licensed/copyrighted media URLs and respects Reel download restrictions. Its documented webhook fields do not provide a general new-Reel notification. Public discovery therefore requires scheduled polling, not an instantaneous push guarantee.

Sources checked: [Meta Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery), [Meta webhook fields](https://developers.facebook.com/documentation/instagram-platform/webhooks/fields), [Apify Reel importer](https://apify.com/apify/instagram-reel-scraper), [Apify scheduling](https://docs.apify.com/actors/running/schedules), [Supabase Edge limits](https://supabase.com/docs/guides/functions/limits).

## Implementation plan

1. Verify Apify's maintained public Reel importer against an existing creator using a bounded free-credit test. Disable optional transcription/share-count/video-download charges. Do not purchase a plan.
2. Store sync sources, discovered candidates, leases, retry times, and health in Supabase. Recheck below-threshold candidates so they can qualify later. Preserve discovery progress after interruption; never label truncated discovery as complete.
3. Run a private cloud worker on a schedule. Use the existing FFmpeg pipeline to create playable audio, upright square posters, and silent video. Limit concurrency, run time, downloads, and provider charges. No dependency on the Mac remaining awake.
4. Give the worker a dedicated sync credential and restricted backend operations. Keep database/service-role keys out of provider input, logs, mobile bundles, and third-party scraper runs.
5. Upload verified media before an atomic, idempotent catalog merge. Check removal tombstones and lease validity at publication time. Preserve newer cloud tracks when an older Mac snapshot arrives.
6. Refresh existing app/web catalog responses without a binary update. Surface failed/overdue checks to the operator and retry with bounded backoff rather than silently claiming the catalog is current.
7. Verify threshold boundaries, later qualification, duplicate/overlapping runs, interrupted discovery, upload failures, deletion races, stale snapshots, permissions, and a real cloud canary. Run repository lint/typecheck/tests.

## Operating constraints

Public Instagram access and media availability can fail or be delayed. Do not bypass private profiles, login challenges, or disabled media access. Existing songs remain playable during sync failures. Provider credits and storage/egress are finite; recurring operation must stay within an explicit usage cap and report when it pauses. Discovery cadence and cost will be recorded after the bounded live test.

## Deployed design

- Supabase holds source cursors, pending Reels, per-creator leases, retries, usage reservations, and a private event log. These tables and the sync RPC are inaccessible to anonymous and listener accounts.
- The private Apify Actor `coverlane-public-reel-sync` runs FFmpeg in the cloud. Its child discovery Actor receives public profile/Reel URLs only, with limited permissions. Neither receives Instagram credentials. The child never receives Coverlane's sync credential. The private worker uses a narrow Edge gateway; Supabase's service-role key stays in that gateway.
- An hourly queue checks for work due. Each creator's discovery is due six hours after completion, so normal detection takes up to roughly seven hours plus processing. This is polling, not an Instagram push notification.
- Public Reels below 1,000 likes are revisited every six hours in their first week, daily through day 30, then weekly. Hidden/unavailable like counts never satisfy the threshold. Old candidates do not expire just because they have not qualified yet.
- A date-filtered empty response requires a second public latest-Reel check before the cursor can advance. Result/cost limits and incomplete responses retain the cursor. Saved provider run IDs allow recovery after an interrupted worker without paying to start the same request again.
- Reels with separate audio/video streams are supported. Source-muted media remains unpublished. All three processed files must exist in private Storage before an atomic catalog publication. The worker cleans its temporary files afterward.
- Publication rechecks creator existence, lease validity, exact likes, and song deletion/visibility. Existing creator edits and deletion decisions win over automatic updates. Older Mac catalog snapshots merge additively rather than erasing newly published songs.
- Newly imported Instagram creators enroll automatically; removing a creator removes its source/candidates. TikTok is outside this Instagram change and keeps its existing import behavior.
- The existing mobile app refreshes the hosted catalog every 30 seconds while active and on returning to the foreground. The web player uses the same catalog. No new binary is needed for new songs.

## Usage and controls

This deployment uses the existing Apify **Free** account; no paid plan was purchased. Each discovery run is capped at $0.35. The base shared database budget is $4/calendar month and the base whole-account stop is $4.50, leaving headroom under the normal $5 provider allowance. Provider charges can settle after a run finishes, so account usage and outstanding reservations are checked before every new discovery, recheck, or empty-result probe. A saved run ID remains resumable without purchasing the scrape again.

On December 2 Matthew added and authorized **$5 of credit**; Apify confirmed the account allowance increased to **$10**. Migration `20261203072000` lets Reel imports use that same allowance as daily follower checks. This is **one shared top-up**, not $5 per worker. The effective ledger ceiling is $9 and the whole-account stop is $9.50 (also bounded by the provider's real account limit minus $0.50). The authorization expires at the current billing cycle's end, **December 31, 2026, 23:59:59.999 UTC**, and then the original limits return automatically. Actor input cannot enlarge the allowance. The cloud worker obtains it from the authenticated backend; both jobs reserve against `cl_sync_spend`.

Free credits are a capped trial, not a guarantee of continuous service for all creators throughout the month. The worker pauses at the cap and can resume with the next month's credits. A larger recurring budget requires an explicit operator decision. Availability also depends on Instagram, the provider, and Supabase storage/egress.

Operator checks:

```sh
npm run sync:status
node scripts/public-reel-sync-status.mjs --events
node scripts/deploy-public-reel-sync.mjs status
node scripts/test-public-reel-sync-db.mjs --deployed --credit
```

`sync:status` reports last complete discovery, retry dates, errors, candidates, and recorded charges/reservations. Media-specific errors appear in the event log. Provider failures retain existing playable songs and back off; they never mark the catalog as successfully refreshed.

To pause all automatic work, disable the Apify schedule and set `public.cl_sync_config.enabled=false` through an authenticated operator database session. To pause one creator, set its `cl_sync_sources.enabled=false`. To resume, restore the relevant flag/schedule. The private worker credential can be rotated by replacing `.data/private/coverlane-sync-worker-token`, redeploying the gateway and worker, and waiting for the new build to succeed. Credentials are ignored by Git and are never bundled into the app.

The local `.data/private/cloud-reel-sync.enabled` marker disables legacy browser-dependent automatic Instagram imports. Manual operator imports remain available. The cloud worker continues when this Mac is asleep or disconnected.

## Verification

- 137 Node regression tests pass, including provider caps/errors, durable run resumption, permission checks, no publication before uploads, and separate-stream audio extraction.
- Expo lint and TypeScript checks pass.
- Transactional database tests roll back every fixture and cover 999/1,000/unknown likes, qualifying on recheck, retry backoff, actual failed-run charges, duplicate workers, stale leases/snapshots, deletion races, ranking, and private tables/RPCs.
- A private live fixture completed real FFmpeg processing, signed uploads, file-hash verification, atomic publication and duplicate prevention. Its profile was never public and all its uploaded files were removed afterward.
- The complete cloud check succeeded for all 22 Instagram creators with no remaining source errors or eligible-media failures. Six below-threshold/unavailable-count candidates remain queued for later checks.
- Five real Reels were published: c1isk3 `DgZkZ7mRcKv` (1,044 likes), chr1ssjaa `DgZ7iTTps6U` (2,453), decembx `DgaCDGWTZUa` (2,909), harrison.saltzman `DgRc0gWB1Wc` (3,342), and xnxvyn `DgZ1IV0S6KX` (1,361). Public audio/video/artwork byte ranges returned HTTP 206. Their existing website pages contained the new songs without rebuilding. Decembx's separately supplied audio was also downloaded silently and verified with FFprobe (54.1 seconds, valid audio stream).
- The cloud schedule `paMCeTrHPDH8oazqQ` is enabled and exclusive, using `17 * * * *` UTC. Its next execution at enablement was December 1, 2026, 18:17 UTC. The local browser-import suppression marker is installed.
- No media was played aloud on the laptop. Range requests and FFprobe were used for playback-file verification.

Live verification artifacts are stored under the ignored `.data/automatic-sync/` directory. Deployment identifiers are in `.data/private/coverlane-sync-deployment.json`.

## December 2 credit catch-up

Worker build `gMhgJNSwvVneBeivi` reads the approved shared ceiling from the authenticated backend before every new provider request. Runs `JipdjKGOazINKIFDX` and `ERAP32HHayH6Zl0AQ` both succeeded. Together they completed all **34 due creator discovery checks** and subsequent due rechecks; seven other creators had already been checked within the six-hour window. They observed 156 results over 35 creator jobs (one creator needed a second recheck batch), published **11 songs**, and refreshed popularity counts on **59 existing songs**.

The new songs belong to `avelinmymood` (1), `chr1ssjaa` (2), `jacemsc` (1), `chandchendz` (1), `decembx` (1), `lgrxl_ar` (1), `drumvibes.1` (2), `frankocean10000` (1), and `_bloodydrums_` (1). Every new song passes the 20-second duration rule and the 1,000-like rule, except the previously authorized views-only Bloody Drums policy. Both live catalogs contain all 11 songs, and all 33 audio/video/poster assets returned valid byte ranges. Existing profile fields, song content, visibility/owner decisions, and song IDs were preserved; refreshed profiles remain sorted by their approved popularity metric.

No discovery checks were overdue and there were no source or eligible-media errors after completion. The hourly schedule remains enabled; its next run at verification was **2026-12-02 21:17 UTC**. Whole-account usage was **$5.291 / $10**, with **$4.209** remaining before Coverlane's shared $9.50 stop. The app and website receive future eligible songs from the same catalog, without binary or website rebuilds. Public availability, credit limits, and the polling interval still apply.

Verification: 248 application tests, all three transactional SQL suites (Reel sync, followers, shared-credit safeguards), lint and TypeScript checks pass. The command-line website verifier encountered Vercel's browser checkpoint, so the final website check used the user's Chrome through Kimi and returned HTTP 200. No protection setting was changed and no music was played aloud. Final evidence: `reel-catchup-final.json`, `reel-catchup-preservation.json`, per-run output JSON, and `shared-credit-db-tests.log` under `.data/automatic-sync/`.
