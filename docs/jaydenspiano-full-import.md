# Jayden's full music import — December 6, 2026

Matthew requested all music for `https://coverlane.app/artist/jaydenspiano/`.
The previous completed scan found 52 Reels but published six because of the
normal 1,000-like and 20-second eligibility rules. A fresh public-browser scan
found 53 Reels and retained a separate audit without replacing the old history.

The existing creator-specific all-Reels policy now also includes `jaydenspiano`.
It accepts verified positive audio duration, including short performances and
lower/hidden like counts. Actual likes are retained for ordering. Canonical
creator identity controls the exception; hidden, deleted, and pending songs
remain protected. Other creators retain their existing rules.

Migration `20261206150000_jaydenspiano_all_music.sql` passed the rolled-back
duration, sync-publication, isolation, and listening integrations before applying.
Five existing Edge Functions were downloaded and backed up, then changed only
in their all-Reels creator predicate. Their deployed source variants, including
the web player's additional view-count policies, and authentication settings
were preserved. No website or native build was required for the live catalog.

All 47 missing performances were imported through the normal lease, observation,
asset-upload, and publication API. One bounded transfer ran at a time, retaining
the 512 MiB disk reserve and deleting temporary media after each transfer.
The six original songs and creator profile settings were preserved. All 53
Reels are published, and all 160 hosted audio/video/poster/avatar files passed
content-type, signature, and byte-range checks. No paid provider job was started.

The application suite passed 343 tests with one existing skip; lint, typecheck,
and the isolated deployed-source policy checks passed. Final live checks matched
all 53 source IDs across public, website, and mobile catalogs. Anonymous previews
worked for a 15-second performance and the 45-like performance. Muted mobile
Chrome playback advanced with readyState 4, and profile/playlist screenshots were
visually reviewed. The connected Chrome browser also showed all 53 rows.
Private import, catalog, browser, and playback receipts are in
`.data/outreach/jaydenspiano/full-import-dec6/`. The original Gmail draft,
message, and attachments are preserved; this operation is import-only.
