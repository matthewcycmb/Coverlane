# Wyatt's full music import — December 13, 2026

Matthew requested `wyattsvay`, then explicitly requested all songs after being
informed that the profile was hidden by his December 9 administrative keep list.
This is a scoped restoration of Wyatt only. The reviewed pre-restriction backup
shows no earlier removal tombstone for Wyatt. Other creator restrictions remain
unchanged. The existing sent outreach and reply thread are preserved.

A fresh public-browser scan found 170 unique public music Reels, with matching
owner identity, source dates, titles and media URLs. Seven performances were
already hosted. The previous import had 159 pending engagement exclusions and
four measured-duration exclusions. The new canonical all-music exception accepts
positive measured audio up to four hours, including low/hidden likes and short
performances. It does not override hidden/deleted song status or creator identity.

Migration `20261214001000_wyattsvay_all_music.sql` patches the current Instagram
eligibility predicates and the two duration branches in sync observation. It
preserves direct-upload wrappers, verified-view rules and existing exceptions.
Rollback integration tests passed before application. Six current Edge Function
bundles were downloaded, backed up, and changed only in their all-Reels creator
predicate; their authentication settings and other deployed changes were retained.
This catalog operation does not require a website or mobile release.

The expansion uses a separate checkpoint under
`.data/outreach/wyattsvay/full-import-dec13/`. Existing published/hidden candidates
are preserved. Previously filtered candidates must be re-observed against the
new policy: the normal initial-import script skips already observed candidates
and cannot by itself expand an existing filtered catalog. The first restore-only
attempt is retained in the operation history. Completion now requires exact
coverage of all requested source IDs.

An Instagram CDN HTTP 429 interrupted downloads after 11 additions. The candidate
failure and original `media-failed` event are retained. After a five-minute
cooldown, the same media returned HTTP 200. The resumed operation uses paced
single-request transfers with bounded disk usage, rather than parallel byte
ranges. A repeated rate limit stops the transfer; it is not bypassed or silently
retried. Apify's actual account usage was above its approved spending stop, so no
provider run or budget increase was started. Its recurring schedule is unchanged.

The import completed with 170 songs: 163 additions and the original seven
preserved unchanged. All 511 hosted media files passed verification. The public
profile, website catalog and mobile catalog match the fresh scan's exact 170
source IDs. Connected Chrome displayed the updated profile, and mobile-browser
playback checks passed for a newly added low-like song and a short song. Both
fresh profile and playlist previews were visually reviewed. The original
rate-limit failure event and existing outreach history remain intact.

Validation passed: 15 policy/upload checks, 19 outreach checks, rollback database
integration checks, six deployed-function variant checks, bounded downloader
checks, lint and typecheck. Final receipts are recorded in the private operation
checkpoint; no Apify job or additional outreach was started.
