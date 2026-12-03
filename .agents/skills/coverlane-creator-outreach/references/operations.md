# Operations

For a new workstation, read [the Mac mini handoff](../../../../docs/mac-mini-outreach.md) and run `npm run outreach:doctor`. Preserve private checkpoints and Gmail receipts when moving machines; only one Mac should actively write outreach state.

The portable browser/local fallback uses `outreach -- prepare-profile <URL>`, `outreach:browser-discover -- <URL>`, and `outreach:browser-import -- HANDLE`. The first stages identity without paid Reel discovery/media; the others use real complete browser evidence and bounded local processing. Ordinary `prepare` verifies the completed public profile afterward. Existing audits/errors/cancellations are preserved. The importer uses one transfer at a time and a 512 MiB free-space reserve. Import-only requests skip Gmail.

The agent orchestrates one submitted link. This is a Codex workflow with persistent CLI checkpoints, not an unattended mass-email service. Gmail mutations run through Matthew's connected account; no mailbox credentials are stored in the repository. Reels discovery/media processing uses the existing private cloud worker and Supabase catalog. The Mac only stores small previews, progress and email artifacts.

## Import path

- `server/outreach-hosted.mjs`: reuses existing public profiles. New profiles use the public profile provider, save avatar/bio, remain hidden during full-history discovery/media processing, and become public after verification. Owner overrides and tombstones remain authoritative.
- `cl_outreach_reserve` (migration `20261203040000_creator_outreach_backfill.sql`) is service-only and serializes reservations with scheduled sync's monthly budget. The public-profile lookup is capped at $0.02, initial 500-Reel discovery at $1.35, and each cloud media batch at $0.10. No paid plan or budget increase is automatic. Capped/incomplete discovery stops before drafting and needs an explicit operator review of the remaining budget and next scan.
- Manual imports read the same backend-authorized, expiring credit allowance as Reel and follower refreshes (`20261203073000_outreach_shared_credit.sql`). Provider usage, outstanding reservations, the shared ledger and $0.50 account headroom are checked before new runs. A local `creditApproval` checkpoint cannot increase that allowance.
- `workerStarting`/`profileStarting` with no run ID means a start response was lost. Inspect Apify's recent runs and input to recover the matching ID; do not start a duplicate. Keep the reservation and mark the recovered `profileRun`/`workerRun` in state before resuming.
- An active source lease means another cloud worker owns the profile; wait rather than overwrite it. Failed media is retried by the existing scheduled worker. Check status and resume after resolution; never remove error history to assert success.
- No public contact means the import can finish but the email stage remains `needs_contact`. Never guess an address or use unrelated people's contacts.

## Artifacts

`.data/outreach/<username>/state.json` contains stage, run IDs, contact evidence, selected cover, verification, attachment hashes, draft intent and final Gmail receipt. Writes are atomic; a process lock prevents overlapping CLI work. The directory is ignored by Git and uses private file permissions. `email.txt`, `email.html`, real screenshot files and Gmail search/read-back records are kept alongside it. Set `COVERLANE_OUTREACH_DIR` only for isolated testing.

## Validation

Run `npm run outreach:test`, `npm test`, `npm run lint`, `npm run typecheck`. `tests/creator-outreach.sql` runs with the migration in a rolled-back transaction and checks private access, duplicate reservations, owner mismatch and the shared budget. Browser previews must be visually inspected; silent media-range checks do not claim a human listened to every track.

Google's [draft guide](https://developers.google.com/workspace/gmail/api/guides/drafts) explains draft/message ID behavior; the connector returns both. A Gmail create has no application idempotency key, so persisted intent + actual mailbox reconciliation is required after a timeout. [Apify's run API](https://docs.apify.com/api/v2/actors-runs-post) and [dataset API](https://docs.apify.com/api/v2/dataset-items-get) provide the durable run/dataset records used by imports.
