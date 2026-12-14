# Creator catalogue restriction — December 9, 2026

Matthew requested that only the creators identified in three supplied screenshots remain public, and confirmed the Loisse and Tony account mappings. The catalogue was reduced from 179 public creator profiles to 27. This is a global production restriction for app and website visitors, not a reviewer-specific catalogue.

152 formerly public profiles were unpublished. Another 101 already-private imported/staged profiles were also restricted from future automatic publication. The 27 retained profiles were preserved unchanged. The separate private `songify_review` synthetic demo profile was preserved for review access; it is not part of the public catalogue.

This is reversible unpublishing, not deletion of listener accounts or permanent media erasure. Restricted rows use the existing private visibility flag and have sync disabled. Existing removal tombstones block re-import; these tombstones record Matthew's administrative removal decision, not a claim that every affected creator personally opted out. Background source leases were cleared and source jobs disabled for the excluded profiles. Existing schedules and retained creators' settings were left unchanged.

The private operation record is `.data/creator-permissions-dec9/`:

- `plan.json`: exact keep/remove lists, confirmed aliases and screenshot hashes.
- `catalog-before.json` and `transaction-backup-apply.json`: recovery data, including previous source settings and tombstones.
- `check-result.json`: successful database verification rolled back before production changes.
- `apply-result.json`: committed transaction receipt and invariant checks.
- `live-verification.json`: completed live app, website and media checks.

Keep these records private and out of Git/build artifacts. Do not remove these restrictions or automatically restore profiles in an import/refactor. Restoration needs an explicit updated creator list and a reviewed publication decision. Restoring only a tombstone is insufficient: visibility and sync state are separately restricted.

The screenshots identify accounts. Matthew states that these creators granted permission; the messages or agreements defining that permission were not provided here. This operation does not certify rights to recordings, underlying compositions, collaborators' work, artwork or Instagram downloading/conversion. It does not authorize such uses on a rightsholder's or platform's behalf. See `docs/legal-implementation.md` for the outstanding rights assessment.

New public profile/media requests enforce current visibility. Previously issued private-storage URLs have a short expiry, and already downloaded device/browser media cannot be remotely erased. Existing app sessions may need a catalogue refresh to remove saved display data. No App Store resubmission or new binary was produced by this operation.

Verification passed: both public catalogue APIs contain exactly 27 creators and 1,705 songs; all 152 removed public profile routes return 404; sampled removed audio, web previews and web profile endpoints return 404; retained media remains available. Actual `coverlane.app` pages returned 200 for Jayden/Loisse and 404 for the removed Austin Lam/pianogawd profiles. All retained profiles and the demo profile matched the transaction backup. Fourteen catalogue/website tests, lint and typecheck passed.
