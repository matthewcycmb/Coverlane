# Coverlane hosted deployment

Deployed November 29, 2026. The public playback service is independent of the Mac; Instagram ingestion still runs through the developer's Mac and connected browser.

| Component | Configuration |
| --- | --- |
| Project | Coverlane · `ouofneypzbgrshoeaofx` · Free/Nano · Oregon |
| Dashboard | https://supabase.com/dashboard/project/ouofneypzbgrshoeaofx |
| Mobile API | https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify |
| Health | `/health` |
| Catalog | Live creator catalog; public tracks require publication approval and at least 1,000 verified likes |
| Media | Private `songify-media` Storage; resumable publishing of audio, silent video, posters, and profile images |
| Database | Creators, hashed credentials, monthly listeners, rate limits, reports, deletion tombstones |

## Access and retention

All application tables have RLS enabled and no anonymous/authenticated grants. Service-only Postgres functions are callable only by the Edge Function/operator. Anonymous direct-table and RPC requests were verified denied. The public API returns published tracks with at least 1,000 verified likes only; hidden media requires that creator's session. Media requests redirect to five-minute Storage links and support byte ranges. Public creator playlists contain only eligible, published songs belonging to that creator.

Creator invitations are consumed atomically and expire in seven days. Hashed sessions expire in 30 days. Owner identity comes from the session, never a client-provided username. The separate private demonstration account has a reusable, expiring review credential; it does not appear in listener catalogs or grant access to another creator. Review credentials are stored privately and in App Store Connect, never in this repository's tracked files.

Creator deletion revokes access, removes the profile and associated records, and purges media not shared by another creator. A hashed username tombstone prevents re-import. Listener identifiers are salted/hashed; hourly cleanup removes records older than 30 days, expired credentials/rate limits, and reports resolved more than 90 days ago. Hosting logs/backups have their provider retention settings.

## Deployment and ingestion

- Versioned schema: `supabase/migrations/`.
- API and private Storage adapter: `supabase/functions/songify/`.
- Deploy schema with `supabase db push --linked` and API with `supabase functions deploy songify --project-ref ouofneypzbgrshoeaofx --no-verify-jwt`. JWT verification is intentionally delegated to the API's public/owner/operator authorization, not omitted for private operations.
- `node scripts/publish-catalog.mjs` uploads changed files and synchronizes catalog metadata. A private checkpoint skips unchanged media. Owner edits and explicit publication decisions survive synchronization.
- Media authorization uses the service-only `sf_media_candidates` function to retrieve references to one file. It preserves the shared publication/owner rules without repeatedly transferring the full catalog for each cover image. Deploy `20261201020000_media_lookup.sql` before the corresponding Edge Function update.
- `npm run server` starts hourly Instagram checks and a catalog publisher when the local Supabase credential file exists. Published changes are checked every minute. The developer Mac, import service, and signed-in browser must remain available for new-post ingestion; listeners do not need them for existing hosted songs.
- `node scripts/publish-catalog.mjs --watch` is a standalone alternative; do not run it alongside the integrated publisher.
- For large imports, run `node scripts/archive-media.mjs --watch` alongside the service. When free space is below 4 GiB, it reclaims local video duplicates only after checking hosted publication, the successful upload checkpoint, and the remote file size. Audio, posters, private media, and catalog metadata stay local. An atomic recovery ledger is written before each removal; a lock prevents overlapping cleanup runs. Local playback retains authorization and byte ranges through the hosted copy, and poster regeneration can restore the original video. Stop the watcher normally so its current verification can finish.
- The importer reuses video metadata from Instagram's profile listing, with author, Reel ID, privacy, and media-host checks. Full discovery still uses the Reels list; videos absent from the profile grid fall back to their individual Reel page. Saved tracks avoid this extra loading, and hourly checks bound the supplementary listing pass to two pages.
- The individual-page fallback reads the requested Reel's hydration data when the older metadata endpoint redirects to Instagram's homepage. `SONGIFY_REEL_SOURCE=page` selects that fallback directly. Actual login/challenge and rate-limit responses still stop the import.
- Deletion tombstones stop subsequent publishing; a deletion racing a publish removes newly uploaded, unreferenced files.
- Per-song deletion records survive imports that omit the song and later include it again. Creator profile overrides, curated playlist names/order, and review decisions also survive synchronization.
- The Vercel website reads this same catalog for its directory, profile pages, and sitemap. Removed profiles and unavailable song/playlist links return 404 without a website redeployment.

Private credentials remain in ignored `.data/private/` files with restricted permissions. Move operational credentials to the owner's password manager. Never put service keys or operator credentials in `EXPO_PUBLIC_*` variables. No existing Supabase project was deleted or paused.

## Verified

- Public catalog loads and ranks published tracks by likes; private fields are omitted.
- Audio, silent video, and artwork requests return HTTP 206 with valid byte ranges/content types.
- Live isolated-account checks passed: invitation claim/replay rejection, edits, moderation, owner-only media, cross-owner deletion rejection, account/media deletion, and session revocation.
- Extended live checks passed for owner image uploads, ordered public playlists, rename/delete, cross-owner song rejection, and deleted-song retention across partial and full reimports.
- Demonstration sign-in works repeatedly and remains isolated.
- App build 1.0.0 (2) embeds the public HTTPS endpoint and contains no local pairing token.

The catalog accepts Reels with at least 1,000 verified likes without music classification. This popularity rule is not content moderation or a rights check. Matthew confirmed permission from the creator alone; broader music/source rights and release territories remain unresolved. Do not mark Apple's all-rights certification complete based on this technical deployment.
