# Daily creator follower counts

The approved December $5 credit is shared with automatic Reel imports through the same spending ledger and expiry. See [automatic Reel sync](automatic-reel-sync.md#usage-and-controls); it is not a separate $5 allowance for each service.

Coverlane previously saved the follower count at import time. A separate cloud job now checks public Instagram profiles every 24 hours and patches the existing catalog. Creators do not need to connect or sign in to Instagram. This job downloads no songs, videos, or artwork and does not change names, bios, banners, owner overrides, track order, or publication decisions.

The existing app receives updated `followers` values during its foreground catalog refresh (normally every 30 seconds). Follower changes alter the catalog ETag. The website reads the same catalog. No app release or website deployment is required for subsequent count updates.

## Operation

- Supabase Cron wakes `follower-refresh` every five minutes **only when work is due**. A successful creator check is next due 24 hours later. The five-minute interval is for resuming a remote batch, not scraping every creator every five minutes.
- Newly imported, public Instagram creators join automatically. Deleted, review-only, disabled, and non-Instagram profiles are excluded. The current live catalog has 41 eligible Instagram creators and no published TikTok creators.
- The function uses the existing Apify public-profile service with `includeAboutSection: false`, at most 100 handles per batch, and an explicit maximum charge. Each batch starts once, saves its run ID, and resumes that same run on later invocations.
- Exact `followersCount`, the existing compact `followers` string, and `followersUpdatedAt` are stored together. Real decreases, including zero, are accepted. Missing, private, malformed, duplicate, or mismatched results retain the previous count and its original freshness timestamp.
- Individual failures retry after two hours, then back off up to seven days. No failed check sets a count to zero. The remaining valid profiles in a batch still update.
- Profile updates take a row lock and patch only follower metadata. Creator deletion and owner edits made during a check remain intact. An uncertain paid start pauses for reconciliation instead of silently starting a second charged run.

## Budget

The provider currently charges $0.0026 per profile on its Free plan. At 41 profiles, one complete check costs approximately $0.1066; 30 daily checks cost approximately **$3.20**, excluding retries and other provider work. The reservation for the current batch is $0.12 to allow a small margin, with optional paid add-ons disabled.

The existing whole-account $4.50 free-credit safeguard is preserved, alongside the shared `cl_sync_config.monthly_provider_usd` limit. Follower jobs reserve in the same `cl_sync_spend` ledger as Reel imports. Unknown or late cost information retains the full reservation. The job does not upgrade any account or change spending limits. Provider credit resets, budget availability, and access to public Instagram data determine whether a scheduled check can complete.

### Additional credit authorized December 2

Matthew added **$5** of Apify credit and explicitly authorized using it. The authenticated provider limits API confirmed a **$10 total usage limit** for December, with approximately $4.66468 already used. `node scripts/follower-refresh.mjs credit 5` records that approval and gives both workers a **$9.50 effective account ceiling**, preserving a $0.50 buffer. Migration `20261203072000` subsequently connected Reel imports to that same allowance. Both services reserve against one shared ledger; the credit is not duplicated.

This is a one-time allowance, expiring at **2026-12-31 23:59:59.999 UTC**, the end of the provider's current billing cycle. Afterwards, the normal $4.50 account safeguard and $4 shared monthly budget apply automatically. No subscription or payment was purchased by the agent. Database regressions cover authorized, expired, and exhausted additional credit. The authorization and first live run are recorded in `.data/follower-refresh/credit-authorization.json` and `live-provider-run.json`.

At initial deployment, the provider account had used about **$4.67 of its $5 monthly credit** and was already above the existing $4.50 safeguard. The first check therefore paused without a charge. The additional-credit authorization above resolves this for the current cycle. The existing Supabase project supports this feature; no additional database is needed.

## Commands

```sh
npm run followers:status        # Last success/error and next check for every creator
npm run followers:check         # Process due work or resume an existing batch; respects limits
npm run followers:test-db       # Real PostgreSQL regression tests, rolled back
node --test server/tests/follower-refresh.test.mjs
```

Deployment is idempotent:

```sh
node scripts/follower-refresh.mjs deploy
node scripts/follower-refresh.mjs schedule
```

The Edge Function permits only `health` and `tick`, authenticated by the private worker credential. PostgreSQL tables/RPCs are service-only. The provider token is an Edge secret; the cron credential is in Supabase Vault, and queue tables do not allow public/anonymous/listener access. No credential enters the app, website, source bundle, or public API.

For a `needs_review` status, inspect the provider's recent runs and match the original input usernames and start timestamp before associating the existing run with the stored job. Do not clear its reservation or retry the paid POST blindly. A confirmed existing run can be resumed by an operator setting that job's `runId`/`phase` and keeping its original reservation. A missing start requires explicit reconciliation before releasing the reservation.

## Verification

- Real PostgreSQL tests cover permissions, whole-account and shared budgets, single reservation/concurrent ticks, daily cadence, zero/decreased counts, partial failures, retry timing, concurrent owner edits, removed creators, newly added creators, duplicate completion, and ambiguous starts. All fixture changes roll back.
- Worker tests cover validation, provider charge caps, disabled paid extras, missing/private/foreign counts, continuation without a second charge, unavailable credit readings, credential boundaries, and unchanged values on errors.
- A catalog regression checks that follower-only changes invalidate the mobile ETag and appear in the web catalog.
- The full application suite, lint, and TypeScript checks passed. No mobile source or binary was changed.

Initial deployment verification on December 2: **243 application tests passed**, database regressions passed both before and after deployment (rolled back), and lint/typecheck passed. The deployed function recognizes 41 creators and rejects unauthenticated requests with HTTP 401. A real Supabase Cron invocation through `pg_net` and Vault returned HTTP 200 with `budget_paused`, preserving the spending safeguard. The public catalog remained HTTP 200 with 41 creators and no fixture rows.

After the additional-credit authorization, live run `NOz6Aqh1HHuV2xbXL` completed at a provider charge of **$0.1066**. All **41/41** counts matched the provider dataset and were published on December 2 at 20:02:59 UTC; no profiles failed or were skipped. Thirty compact display values changed. All unrelated profile data hashes (including songs and owner edits) are unchanged. The next per-creator checks are due after December 3 at 20:02:59 UTC. The additional-credit DB regressions, all ten follower worker tests, lint, and typecheck passed. Evidence is saved in `.data/follower-refresh/`, including the provider counts, publication receipt, and before/after comparisons.

Final live mobile API and `https://coverlane.app/api/catalog` verification returned HTTP 200 with 41 creators and **zero follower-count mismatches**. Provider account usage was approximately $4.77147 against its $10 allowance, leaving approximately $5.22853 within that limit. The follower safeguard remains lower at $9.50 total usage.

Primary references: [Apify Instagram Profile Scraper](https://apify.com/apify/instagram-profile-scraper), [Apify Actor run API](https://docs.apify.com/api/v2/actors-runs-post), and [Supabase scheduled Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions).
