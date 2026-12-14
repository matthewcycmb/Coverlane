# Coverlane outreach workstation handoff

Current operating guide, prepared December 3, 2026. This is the entry point for a new Mac mini or Codex session. The system imports creators and prepares **unsent Gmail drafts** with operator assistance. It is not an unattended email sender. Existing cloud Reel/follower sync continues independently of either Mac.

## Source of truth

- Repository: https://github.com/matthewcycmb/Coverlane (currently public).
- Profiles: https://coverlane.app/artist/HANDLE/
- Production API: https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify
- The existing Supabase project holds the catalog, media, ownership, visibility, deletion decisions and sync leases. Do not create a new database or copy the music library to run outreach.
- Private local checkpoints, evidence, screenshots and Gmail receipts live in .data/outreach/HANDLE/. Transfer them separately before new outreach.
- Read AGENTS.md, the repository's coverlane-creator-outreach SKILL.md and its references/operations.md. Older README/prototype sections and dated verification notes are historical; this guide and the actual implementation describe current operation.
- Vercel's existing project must keep Root Directory set to `website`. The repository contains both mobile and web source. Do not reset this setting or deploy from the nested website directory; see website/README.md. The root guard blocks accidental empty deployments. Creator imports need no website deployment.

## Set up the Mac mini

Install Git, Node.js **24 or newer**, FFmpeg/FFprobe, Chrome, Codex, and Kimi WebBridge with its Chrome extension. Import operations do not require Xcode, Expo Go, a simulator or a mobile development server.

    git clone https://github.com/matthewcycmb/Coverlane.git
    cd Coverlane
    npm ci
    npm run outreach:doctor

Install/start Kimi using https://kimi.com/features/webbridge and the installed kimi-webbridge skill. Its status command is:

    ~/.kimi-webbridge/bin/kimi-webbridge status

Both running and extension_connected must be true. Instagram may require the operator to sign in or complete a challenge directly in Chrome. Never request artists' credentials, export browser cookies or bypass a challenge. Connect Codex's Gmail app to **matthewchan071010@gmail.com** on this Mac. Verify that account before any draft mutation. A Git clone cannot transfer browser/Gmail sign-in sessions.

### Restore private configuration and history

Matthew's original Mac prepares a separate owner-readable archive under .data/handoff/. Transfer it by AirDrop or another encrypted channel. It contains production credentials; **never upload it to GitHub, build artifacts, an issue, chat or the website**. It is deliberately ignored by Git.

Restore into a fresh clone before outreach. Compare the archive SHA-256 with its accompanying manifest, list the entries, then extract from the cloned repository root:

    tar -tzf /absolute/path/to/coverlane-mac-mini-private.tar.gz
    tar -xzf /absolute/path/to/coverlane-mac-mini-private.tar.gz
    chmod 700 .data/private
    chmod 600 .data/private/*
    npm run outreach:doctor -- --live

The archive contains only the private files below, outreach history and the excluded launch/contact documents. Do not extract over newer active state. Live lock/tmp files are excluded. Keep only **one Mac actively writing outreach state**: cloud leases protect catalog operations, but Gmail draft intents are not a cross-machine lock. Reconcile/copy the Mac mini's newer private state before switching back.

| Private file | Purpose |
| --- | --- |
| .data/private/songify-supabase-keys.json | Existing Supabase key array; hostedClient selects the service_role entry. Operator-only. |
| .data/private/coverlane-apify-token | Existing provider account access for bounded lookups/cloud imports. |
| .data/private/coverlane-sync-worker-token | Dedicated credential for the existing creator-sync gateway. |
| .data/private/coverlane-sync-deployment.json | Existing Actor ID/deployment identifiers. |
| .data/private/cloud-reel-sync.enabled | Suppresses duplicate legacy automatic Instagram imports on a local server. |
| .data/outreach/ | Creator state, cancellations, evidence, real previews, draft intents and Gmail receipts. |

Do not generate replacement production credentials. Do not copy old development .env.local values or start another service to perform hosted imports. Apple signing material, database passwords and media archives are unnecessary for this job.

Some checkpoints contain paths from the original Mac. The doctor reports missing absolute attachment paths. Verify the copied file's SHA-256 against the saved attachment digest, then change **only its local path** to the corresponding file in the new clone. Preserve filenames, byte counts, digests, message bodies, drafts, draft intents and Gmail receipts. Absolute audit/recovery receipt paths may likewise point to the same verified copied file. Never rewrite source evidence or fabricate new hashes. Completed drafts must not be recreated just because an old attachment path changed.

## Workflow for a submitted public Instagram link

1. Normalize the handle with parseProfile; strip tracking parameters. Inspect saved status and the hosted profile before starting anything. Reuse existing work.
2. Respect creator removal tombstones, hidden/deleted songs, owner edits, private staging, running leases, cancellations and ambiguous provider/draft starts. **derindegildevin remains cancelled** unless Matthew explicitly requests restoration.
3. Create/reuse the name, avatar and bio. New profiles stay private (reviewOnly) until complete discovery and media verification succeed.
4. Discover the full public Reel history and retain exact likes/source ownership. An incomplete or capped scan is not success.
5. Require **1,000 verified likes and 20 seconds of measured audio**, inclusive. Unknown/hidden likes do not qualify. Do not classify away eligible Reels merely because captions resemble edits/tutorials. **_bloodydrums_** has the views-only/no-like-minimum exception and still requires 20 seconds. Matthew explicitly requested **all of loo_pp10's Reels** and **jaydenspiano's full music catalog** on December 6, and **wyattsvay's full music catalog** on December 13. These three creators accept positive measured audio duration without a like minimum, keep verified-like ordering, and retain all moderation/deletion checks. Canonical creator policy controls these exceptions; never copy a track flag onto another creator. Jayden's completed expansion audit is retained separately at `.data/outreach/jaydenspiano/full-import-dec6/`; preserve the original outreach draft and import history. Wyatt's restoration/expansion audit is separate at `.data/outreach/wyattsvay/full-import-dec13/`; preserve the seven original songs, sent outreach thread and previous administrative restriction evidence. See [Wyatt's full import](wyattsvay-full-import.md).
6. Use bounded temporary downloads and FFmpeg to extract audio, an upright silent video and JPEG artwork. Upload all files before atomic publication through the sync API. Preserve stable song IDs and clean temporary media.
7. Rank the main playlist by likes (verified views for the exception), verify every hosted asset and expose the completed profile.
8. Verify the real Kimi page and shared app catalog. New profiles/songs appear in existing mobile and web clients without a new app build or website deployment.
9. For outreach, verify a genuine public email and real screenshots, then prepare/reuse an unsent Gmail draft. For import-only requests, finish after verified availability.

Keep **all workstation audio muted**. Use silent byte-range requests and FFprobe for media checks; do not play music aloud.

## Import commands

Start with saved state and current health:

    npm run outreach -- status https://www.instagram.com/HANDLE/
    npm run sync:status

### Hosted path

    npm run outreach -- prepare https://www.instagram.com/HANDLE/

This reuses public profiles or starts bounded Apify profile lookup, full-history discovery and cloud media batches. It persists provider run IDs before polling. The actual account limit, backend credit ledger and pending reservations are authoritative. Do not hard-code a historical remaining-credit amount or increase the allowance automatically.

### Browser discovery and local media path

This is the bounded fallback used for the latest December 3 imports. It avoids paid full-history discovery/cloud media runs; prepare-profile still uses a bounded provider profile lookup for a new identity. If even that reservation cannot fit the credit cap, report it; do not override the cap.

    npm run outreach -- prepare-profile https://www.instagram.com/HANDLE/
    npm run outreach:browser-discover -- https://www.instagram.com/HANDLE/
    npm run outreach:browser-import -- HANDLE
    npm run outreach -- prepare https://www.instagram.com/HANDLE/
    npm run outreach:previews -- HANDLE

The scripts serialize browser scans and media import jobs on this workstation and honor database leases. Independent discovery can run while an existing media job finishes. Media defaults to one transfer at a time, bounded working space and a 512 MiB reserve; aim for at least 2 GiB free. For a larger operator batch, COVERLANE_OUTREACH_CONCURRENCY=2 enables the existing bounded worker pool; each transfer still reserves working space before downloading and waits when the disk budget cannot fit it. Never start two media import jobs against the same source. Historical one-off scripts under .data are not required for a new successful import.

If Matthew explicitly requests a smaller selection, record that request and `import.selection.maximumTracks` in the creator checkpoint before starting or safely resuming the importer. Song slots are reserved across concurrent transfers, and short clips release their slots for the next candidate by verified likes. The remaining backlog is held by disabling that creator's sync source once the selection is complete; the profile's separate sync setting is preserved. Never apply an unsolicited cap or describe an interrupted full import as a completed selection.

New profile lookups retain the verified numeric Instagram user ID in the private checkpoint. Browser discovery uses it when the Posts grid is empty, because Reels can be hidden from that grid; a zero-post count does not prove there are no Reels. For older checkpoints, resolve the ID from the existing completed profile lookup and retain that evidence before resuming.

For an explicitly approved full-catalog expansion, retain a separate checkpoint and re-evaluate existing pending/duration-excluded candidates under the canonical creator policy. The initial-import script skips already observed candidates. Preserve published/hidden songs and original failures, and require exact requested source-ID coverage before marking an expansion complete.

Existing browser-discovery.json files are never overwritten automatically. Inspect incomplete audits, retain the original errors, obtain fresh public evidence and account for every discovered code before resuming. Source-silent exclusion requires matching public owner evidence explicitly reporting no audio; server/outreach-browser-audit.mjs validates its file/hash. A network failure does not prove silence.

For failed media, inspect the real candidate, original event, source availability and staged track. Reconcile publication after an ambiguous response before retrying. Otherwise retry stable upload filenames through normal publication, preserve the original failure event and verify the result. Never clear errors, mark an incomplete import complete, invent provider IDs or erase reservations to pass a gate. Do not replay historical recovery scripts as a cron queue.

prepare refuses existing draft/draftIntent checkpoints. Inspect/reconcile those in Gmail instead of deleting state. prepare and prepare-profile also honor saved cancellations.

## Verification and Gmail

The coverlane-creator-outreach skill contains the exact connector sequence. The approved pitch in server/creator-outreach.mjs is authoritative; preserve Matthew's supplied wording and marketing claims. The December 4 format uses `<creator name>, I made a playlist for you`, Arial at 16 px in regular weight, the beta invitation, and a reply-by-email request. Personalize the verified full display name and `state.artistType` (a verified plural such as `cellists` or `guitarists`; otherwise use `cover artists`). Keep the verified Reel and Coverlane URL in the checkpoint; this email format refers to the attached previews without adding those links to the body. Existing drafts retain their text unless Matthew explicitly requests an edit.

- outreach:previews uses installed Chrome through Playwright in an isolated, muted browser to capture actual public pages at 1280 × 1000. This excludes Kimi’s blue automation outline and personal browser UI. The first image shows the profile banner and top songs; the second starts at the play/follow controls with more songs. It waits for fonts, banner and visible artwork, saves preview-capture.json, and closes its browser. **View both images** and confirm identity/avatar/artwork/song list; generated mockups are not evidence. Kimi remains the interactive profile/Reel verification tool.
- No public email: keep the imported profile complete and retain needs_contact so Matthew can DM. Never guess an email. Multiple genuine addresses require choosing with Matthew.
- Search **drafts and sent mail** by exact Coverlane URL, recipient and subject. Reuse existing drafts without overwriting edits. If already sent, do not automatically create a follow-up.
- attach prepares the approved message; begin-draft persists intent after a fresh real empty Gmail search; the connector creates a draft; record-draft requires real read-back matching recipient, subject, body hash, DRAFT-not-SENT and every attachment.
- When Matthew explicitly says he will add screenshots himself, use `compose-manual HANDLE 'Verified name'` instead of attaching previews. This records the exception for that creator only, writes an attachment-free draft with `Hey, Name`, and preserves the approved attachment sentence for Matthew's later additions. Verify the personal or artist name from public evidence; never derive it from an email address. The Gmail read-back must contain zero attachments. Existing draft and duplicate protections still apply.
- After an ambiguous create failure, search again and use reconcile only with the required real evidence. Never blindly retry.
- Never send/schedule emails, DM, grant creator access, delete profiles or enlarge paid usage without the applicable explicit instruction.

    npm run outreach -- attach HANDLE /absolute/profile.png /absolute/playlist.png
    npm run outreach -- payload HANDLE
    npm run outreach -- begin-draft HANDLE /absolute/gmail-check.json
    npm run outreach -- record-draft HANDLE /absolute/gmail-receipt.json

The last two commands require actual Gmail evidence, never fabricated JSON.

## Creator access and scheduled updates

Imported public profiles do not establish ownership. After Matthew verifies the owner, use the existing hosted invite/revoke flow described in docs/creator-accounts.md and scripts/admin.mjs. Owners can edit their profile/banner/bio, curate playlists and hide/delete songs. Their decisions survive refreshes. Never issue access just because someone knows a handle.

The existing cloud worker already checks new Reels and due follower counts. See docs/automatic-reel-sync.md and docs/daily-follower-refresh.md. An hourly worker handles due jobs; discovery is normally due every six hours, with candidate rechecks/backoff. This is polling, not an instant webhook or a guarantee when provider credits/access are unavailable. Cloning does not require a new cron, Actor, database, deployment or schedule.

    npm run outreach:doctor -- --live
    npm run sync:status
    npm run followers:status

Check current shared credit/reservations before paid work. The December top-up is shared and expires; historical numbers are not new spending authorization. Do not run migrations/deploy scripts during basic workstation setup: they target production.

## Code map and validation

| Area | Entry points |
| --- | --- |
| Agent workflow/pitch | .agents/skills/coverlane-creator-outreach/, scripts/creator-outreach.mjs, server/creator-outreach.mjs |
| Hosted profile/media verification | server/outreach-hosted.mjs |
| Browser discovery | scripts/outreach-browser-discover.mjs, server/instagram.mjs, server/outreach-browser-audit.mjs |
| Bounded operator media | scripts/outreach-browser-import.mjs, server/outreach-media-budget.mjs, server/media.mjs |
| Cloud worker/provider | server/cloud-sync-worker.mjs, server/public-reel-provider.mjs, cloud/reel-sync/ |
| Catalog/permissions/leases | supabase/functions/creator-sync/, supabase/functions/songify/, supabase/migrations/ |
| Website/mobile | website/, src/ |
| History | TASKS.md; private per-creator verification and Gmail receipts |

    npm run outreach:test
    npm test
    npm run lint
    npm run typecheck

Use mocked/isolated tests for changes. Read-only live checks can verify existing public profiles without new provider purchases. Report blockers honestly and only claim completion after actual verification.
