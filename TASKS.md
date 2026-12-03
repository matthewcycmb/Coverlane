# Songify UI and playback update

## Seven-creator import — December 3

- [x] Import `ash___x1`, `pulsedrums_`, `tom_brambora`, `zxnvu4`, `ky._sxg10`, `kkko0ng`, and `_ouo.gt` using the existing 1,000-like / 20-second rules and descending likes.
- [x] Verify complete discovery, all hosted media, public profiles, shared app catalog, and automatic-sync registration.
- [x] Inspect real Kimi previews; complete tests, lint, and typecheck. Import-only: no Gmail drafts or app build. Keep `derindegildevin` cancelled.

| Creator | Published songs |
| --- | ---: |
| [Ash — ash___x1](https://coverlane.app/artist/ash___x1/) | 64 |
| [Jaxon Bruce — pulsedrums_](https://coverlane.app/artist/pulsedrums_/) | 115 |
| [tommy brambora — tom_brambora](https://coverlane.app/artist/tom_brambora/) | 25 |
| [진 우 — zxnvu4](https://coverlane.app/artist/zxnvu4/) | 90 |
| [강예성 — ky._sxg10](https://coverlane.app/artist/ky._sxg10/) | 103 |
| [kkko0ng](https://coverlane.app/artist/kkko0ng/) | 8 |
| [잉 — _ouo.gt](https://coverlane.app/artist/_ouo.gt/) | 80 |

Complete public-browser scans account for **851 Reels: 485 published songs, 334 pending the like threshold, 31 excluded by duration, and one independently confirmed silent Reel**. All **1,462 audio/video/artwork/avatar files** passed range, MIME, and format checks. Both live Kimi previews were visually inspected for every creator. Every song ID and descending-like order match the shared mobile catalog; sync is enabled for all seven with no remaining eligible candidates or media errors. These profiles are available without a new app build.

Bounded local transfers preserved progress across disk pauses and five interrupted media transfers. Each failed transfer was inspected, retried through normal publication, and verified while retaining its original failure event and evidence. Final uploads used fresh connections. Only old unused Chrome HTTP/code cache and an unused Playwright WebKit installation cache were removed; all temporary media was cleaned up. No paid discovery run, cloud media worker, credit increase, Gmail draft, or app build was introduced. `derindegildevin` remains cancelled and absent from the public catalog.

**259 application tests passed (one skipped), all 15 outreach tests passed, and lint/typecheck passed.** Final evidence: `.data/outreach/seven-dec3-verification.json`, `seven-dec3-runtime.json`, and per-creator browser audits, media/recovery checkpoints, live previews, and visual-verification receipts.

## drimmusic.1 import; derindegildevin cancelled — December 3

- [x] Import `drimmusic.1` using the 1,000-like and 20-second measured-audio minimums, ranked by likes.
- [x] Verify complete discovery, hosted media, live profile, matching app catalog, and sync registration.
- [x] Inspect live browser previews and complete tests/lint/typecheck. Import-only; no Gmail drafts or app build.
- [x] Stop `derindegildevin` at Matthew's explicit cancellation; keep the staged profile hidden and disable automatic importing.

Completed: [Drim_Music (`drimmusic.1`)](https://coverlane.app/artist/drimmusic.1/) has **90 songs** from a complete **138-Reel** scan. **45** remain below the like threshold and **3** were excluded by measured duration. All **271 media/avatar files** passed range, format, and MIME checks. Both live previews were visually inspected, and every song ID and descending-like order match the shared mobile catalog. No new app build is needed.

Matthew cancelled `derindegildevin` during media processing. Its process was stopped, lease released, automatic sync disabled, and temporary media removed. Its staged profile remains private: the public profile API returns **404**, and the creator is absent from the app catalog. The partial import and original event history are retained privately; no completion or public availability is claimed. Cancellation evidence: `.data/outreach/derindegildevin/cancellation-dec3.json`.

Public-browser discovery and bounded local transfers avoided additional paid discovery/media runs or credit increases. A scheduled provider-budget refusal was resolved only after a complete independent browser discovery, preserving the original failure event and recovery receipt. Only old unused Chrome HTTP/code cache files were cleared. **259 application tests passed (one skipped), all 15 outreach tests and 7 disk-reservation checks passed, and lint/typecheck passed.** Evidence: `.data/outreach/duo-late-dec3-verification.json`, `duo-late-dec3-runtime.json`, per-creator checkpoints, previews, and visual-verification receipts.

## Five-creator extraction — December 3

- [x] Import `theguitark1d`, `povstickinsect`, `joshuawsg`, `bad_druming`, and `k_goon.19` using the 1,000-like / 20-second rules and descending likes.
- [x] Verify complete discovery, hosted media, public profiles, app catalog, and sync registration.
- [x] Inspect real browser previews and complete tests/lint/typecheck. Import-only; no Gmail drafts or app build.

Completed: [Arjav Jain (`theguitark1d`)](https://coverlane.app/artist/theguitark1d/) has **138 songs** from **310 Reels**; [Sam Joseph (`povstickinsect`)](https://coverlane.app/artist/povstickinsect/) has **108 songs** from **156 Reels**; [joshua (`joshuawsg`)](https://coverlane.app/artist/joshuawsg/) has **56 songs** from **63 Reels**; [Bad_Drums (`bad_druming`)](https://coverlane.app/artist/bad_druming/) has **167 songs** from **222 Reels**; [안나린 (`k_goon.19`)](https://coverlane.app/artist/k_goon.19/) has **11 songs** from **20 Reels**.

The complete **771-Reel** scans account for **480 published songs**, **144 pending the engagement threshold**, **144 excluded by duration**, and **3 independently confirmed silent source Reels**. The original discovery failures were retained and resolved with fresh public-source evidence; they were not erased or replaced with fabricated provider jobs. All **1,445 audio/video/artwork/avatar files** passed range, format, and MIME checks. Both live browser previews were visually inspected for each creator. Every song ID and descending-like ordering match the shared app catalog, and sync is enabled for all five with no remaining eligible candidates or media errors.

Matthew's new extraction request explicitly restores `theguitark1d` (Arjav Jain), previously removed at his request on November 30. The exact local and hosted removal markers were archived before clearing only this creator's markers; revoked creator credentials remain revoked. Restoration evidence: `.data/outreach/theguitark1d/restore-authorization.json` and the `operator-restored` sync event. Other creator removals remain authoritative. Browser discovery and local media processing conserve the existing Apify allowance.

No paid discovery run, cloud media worker, budget increase, Gmail draft, or app build was introduced. A disk safeguard paused `bad_druming` after 122 songs; all progress was retained and the remaining 45 resumed after unused browser cache cleanup. Old unpacked build copies were retained in byte-, permission-, and symlink-verified ZIP backups; their logical size reductions are not reported as physical space recovered on APFS. Single-transfer processing uses bounded source downloads and a 512 MiB pre-transfer reserve. One oversized video was compressed with its full duration and extracted audio verified unchanged. All temporary media and task locks were removed.

**259 application tests passed (one skipped), all 15 outreach tests passed, and lint/typecheck passed.** Final evidence: `.data/outreach/five-dec3-verification.json`, `five-dec3-runtime.json`, per-creator discovery/source-exclusion evidence, media checkpoints, live previews, and visual-verification receipts. Disk recovery and retained backups are recorded in `bad_druming/disk-recovery-dec3.json` and `five-dec3-build-compression.json`.

## minyno9, 0ubiny, and y._.vvn imports — December 3

- [x] Import all three public creators with the 1,000-like and 20-second measured-audio minimums; rank songs by likes.
- [x] Audit complete discovery and verify hosted media, live profiles, matching app catalog, and sync registration.
- [x] Inspect live previews in Kimi and run required checks. Import-only, without Gmail drafts or an app build.

Completed: [민 (`minyno9`)](https://coverlane.app/artist/minyno9/) has **7 songs** from **8 Reels**; [우빈 (`0ubiny`)](https://coverlane.app/artist/0ubiny/) has **28 songs** from **67 Reels**; [빈예 (`y._.vvn`)](https://coverlane.app/artist/y._.vvn/) has **40 songs** from **47 Reels**. The complete scans account for **75 published songs**, **38 pending the engagement threshold**, and **9 excluded by duration**. All **228 audio/video/artwork/avatar files** passed range, format, and MIME checks. Live profiles and playlists were visually inspected in Kimi, and every song ID and descending-like ordering match the shared app catalog. Sync is enabled for all three, with no pending eligible candidates or media errors.

The initial default paid discovery reservation exceeded the existing provider allowance and was safely blocked. Complete public-browser scans and bounded local processing finished the imports; only the profile lookups used Apify. No extra provider scan, cloud media worker, budget increase, Gmail draft, or app build was introduced. Temporary media was removed. **259 application tests passed (one skipped), all 15 outreach tests passed, and lint/typecheck passed.** Evidence: `.data/outreach/trio-dec3-verification.json`, `trio-dec3-runtime.json`, and per-creator discovery, media checkpoints, live previews, and visual-verification receipts.

## matthiasrhee_ import — December 3

- [x] Import the public creator using the 1,000-like and 20-second measured-audio minimums, ranked by likes.
- [x] Verify complete discovery, hosted media, live profile, matching app catalog, and sync registration.
- [x] Inspect live previews in Kimi and complete lint/typecheck. Import-only; no Gmail draft or app build.

Completed: [소망 (`matthiasrhee_`)](https://coverlane.app/artist/matthiasrhee_/) has **51 songs** from a complete **52-Reel** scan. One Reel remains below the like threshold; all 51 eligible recordings exceed 20 seconds. All **154 audio/video/artwork/avatar files** passed range, format, and MIME checks. The live profile and playlist were visually inspected in Kimi; every song ID and descending-like order match the app catalog. Automatic sync is enabled, with no remaining eligible candidates or media errors.

Used public-browser Reel discovery and bounded local processing; only the profile lookup went through Apify. No additional provider scan, cloud media worker, budget increase, app build, or Gmail draft. Temporary media was removed. **259 application tests passed (one skipped), all 15 outreach tests passed, and lint/typecheck passed.** Evidence: `.data/outreach/matthias-dec3-verification.json`, `matthias-dec3-runtime.json`, and per-creator discovery/checkpoint/live-preview files.

## mikaelgtr_ and myra_.wav imports — December 3

- [x] Import both public creators using the 1,000-like and 20-second measured-audio minimums, ranked by likes.
- [x] Audit complete Reel discovery and verify every published media file, live profile, shared app catalog, and sync registration.
- [x] Inspect live previews in Kimi; run tests, lint, and typecheck. Import-only, without Gmail drafts or an app rebuild.

Completed: [`mikaelgtr_`](https://coverlane.app/artist/mikaelgtr_/) has **43 songs** from **206 Reels**; [`myra_.wav`](https://coverlane.app/artist/myra_.wav/) has **125 songs** from **137 Reels**. The complete scans account for **168 published songs**, **169 below the engagement threshold**, and **6 excluded by duration**. All **506 media/avatar files** passed range, format, and MIME checks. Live profiles and playlists were visually inspected in Kimi, every song ID and descending-like ordering match the mobile catalog, and automatic sync is enabled. No app build or Gmail draft was needed.

Public-browser discovery evidence is recorded separately from paid provider runs; no extra provider scan or credit increase was introduced. Media processing used at most two disposable directories with a disk reserve; all temporary media was removed. Disk pauses retained all progress. Unused download/install caches were cleared, and old unpacked builds were compressed into byte-verified backups while preserving their original IPA packages. A transient catalog 503 recovered on the next read; the final complete verification passed. **259 application tests passed (one skipped), all 15 outreach tests passed, and lint/typecheck passed.** Evidence: `.data/outreach/two-creators-dec3-verification.json`, `two-creators-dec3-runtime.json`, per-creator browser audits, media checkpoints, live screenshots, and cleanup/test receipts.

## hyoxxok_0931 import — December 2

- [x] Import the public creator using the existing 1,000-like / 20-second minimums and shared credit allowance.
- [x] Verify complete discovery, media, live profile, app catalog, and automatic sync registration.
- [x] Inspect the live profile in Kimi and complete required checks. Import-only; no Gmail draft.

Completed: [공구사밀 (`hyoxxok_0931`)](https://coverlane.app/artist/hyoxxok_0931/) has **147 songs** from a complete **184-Reel** scan. **32** Reels remain below the engagement threshold and **5** were excluded by duration. All **442 audio/video/artwork/avatar files** passed range, MIME, and format checks; all song IDs and descending-like order match the shared mobile catalog. The profile and song list were visually inspected in Kimi. Automatic syncing is enabled, with no app build or Gmail draft needed.

The initial default worker reservation exceeded the remaining account headroom; an authenticated budget check permitted a smaller **$0.04 worker cap** using the existing allowance and discovery reservation. Completed discovery was reused for bounded local transfers, with no extra provider scan or credit increase. One 250.47-second video exceeded the 50 MB upload limit; it was re-encoded from **61,126,683 to 41,892,484 bytes**, retaining exactly the same video duration, upright orientation, and an unchanged extracted-audio hash. Its original failure event is preserved, and the subsequent publication is verified. Temporary media was removed. **259 tests passed (one skipped), with lint and typecheck passing.** Evidence: `.data/outreach/hyoxxok-dec2-verification.json`, `hyoxxok-dec2-runtime.json`, per-creator checkpoints/previews, and test/recovery logs.

## drum_minwoo and arsid_dy_ imports — December 2

- [x] Import both public creators with at least 1,000 verified likes and 20 seconds of measured audio; rank songs by likes.
- [x] Verify complete discovery, hosted media, live profiles, matching app catalog, and automatic sync registration.
- [x] Inspect live previews in Kimi and run the required checks. This request is import-only; no Gmail drafts.

Completed: [`drum_minwoo`](https://coverlane.app/artist/drum_minwoo/) has **54 songs** from **189 Reels**, and [`arsid_dy_`](https://coverlane.app/artist/arsid_dy_/) has **28 songs** from **78 Reels**. All **267** discovered Reels are accounted for: **82 published**, **161 pending the engagement rule**, and **24 excluded by duration**. All **248 hosted media/avatar files** passed range, MIME, and format checks. Live profiles and playlist previews were visually inspected in Kimi; every song ID and its popularity ordering matches the mobile catalog. Automatic sync is enabled for both creators. No app build or Gmail draft was needed.

The completed cloud discovery runs were reused; after their active media batches finished, the remaining files were processed with two bounded local transfers at a time and disposable temporary files. No failed jobs, eligibility overrides, new provider scans, or extra credit grants were introduced. Temporary media was removed. **259 application tests passed (one skipped), with lint and typecheck passing.** Evidence: `.data/outreach/two-creators-dec2-verification.json`, `two-creators-dec2-runtime.json`, per-creator checkpoints/previews, and test logs.

## Three-creator import — December 2

- [x] Import `woixws`: 67 eligible songs from a complete 96-Reel scan.
- [x] Import `_teenstick`: 56 eligible songs from a complete 69-Reel scan.
- [x] Import `neulb0m_g`: 167 eligible songs from a complete 276-Reel scan, using the current 1,000-like / 20-second minimums.
- [x] Make manual-import credit checks and atomic reservations use the existing authorized, expiring shared allowance; verify safeguards without granting more credit.
- [x] Verify hosted media, popularity ordering, and matching live mobile/website profiles; inspect previews in Kimi.
- [x] Run outreach/application tests, lint, and typecheck. Gmail drafts are explicitly excluded from this request.

Completed: [주완 (`woixws`)](https://coverlane.app/artist/woixws/) has **67 songs**, [`_teenstick`](https://coverlane.app/artist/_teenstick/) has **56**, and [늘봄 (`neulb0m_g`)](https://coverlane.app/artist/neulb0m_g/) has **167**. All **441** discovered Reels are accounted for: **290 published**, **138 pending the engagement rule**, and **13 excluded by measured duration**. All **873 audio/video/artwork/avatar files** passed media checks; the shared mobile catalog matches every song ID and its popularity order. Live Kimi profile and playlist screenshots were inspected for all three. All three sources are enabled for automatic refresh. No mobile build or Gmail draft was needed.

The manual importer's obsolete credit ceiling was aligned with the existing authenticated, expiring shared allowance, including atomic database reservations and the provider's $0.50 headroom. No new allowance was granted. **15 outreach tests, 254 application tests (one skipped), transactional database checks, lint, and typecheck passed.** One provider output-write failure was resumed after its completed batch was verified. One video failed twice from the cloud but passed direct source probes and was recovered through bounded local processing; subsequent transfers completed without errors, and temporary media was removed. Failure events and discovery run IDs remain recorded. Cleared npm/React Native download caches and an inactive downloaded DevTools copy after local disk pressure; source files, user content and build archives were preserved. Evidence: `.data/outreach/three-creators-dec2-verification.json`, per-creator checkpoints/previews, and `three-creators-dec2-*.log`.

## Website Library split — December 2

- [x] Keep Liked Songs and personal playlists above a divider; list the live creator catalog under “More playlists.”
- [x] Apply the grouping to mobile/desktop Library and the desktop sidebar, with square creator playlist artwork and full-playlist links.
- [x] Verify grouping, routing, responsive layout, empty states, and the existing personal-playlist flow; run lint, typecheck and build.
- [x] Deploy and verify the live website.

Delivered on `coverlane.app/library`, deployment `dpl_CucwpnxH28FjD1i2szYmtKP1PCCw`. Liked Songs and personal playlists remain first; a full list-width divider introduces all creator playlists, with square artwork and full-playlist links. The same grouping applies to the desktop sidebar. Four Chrome/WebKit mobile/desktop runs passed grouping, routing to full 18-track creator playlists, liked/personal navigation, creation, empty states, and geometry/overflow checks; root and website lint/typecheck and the production build passed. Kimi confirms two personal rows and 41 unique creator playlists in both live desktop lists, plus real creator playlist navigation. Existing saved counts are preserved. The release retains the latest concurrent website deployment and includes the complete tested Library component. Evidence: `.data/library-split/`.

## Instagram Google button feedback — December 2

- [x] Inspect the supplied recording and identify the instant button/panel replacement.
- [x] Add immediate press feedback, a brief tap acknowledgement, and smooth panel expansion/fade on the embedded-browser Google button.
- [x] Put “in Safari” on its own left-aligned line; preserve normal Google OAuth and explicit browser-opening gestures.
- [x] Verify login/signup, handoff destination, cancellation while navigating away, mobile layout and Reduced Motion in Chrome and WebKit; pass lint/typecheck and website build.
- [x] Publish the isolated two-file update and verify the live website.

Live on `coverlane.app`, deployment `dpl_56YH6fgadCMLnGbhhACYhu4iWqrW`. Kimi confirms the correct heading, alignment, transition timings and Instagram → Safari destination in production. The cloud bundle matches the tested code (apart from the inherited local strict-mode prefix).

The release is based on the current deployed source, with only `src/auth.tsx` and `src/styles.css` changed, to avoid publishing concurrent unfinished web-player changes. Measured press feedback and intermediate expansion frames pass in both engines. Initial Chrome auth/navigation suite: 26 passed. A later broad WebKit run overlapped another test run and changing preview fixtures; those results are not counted as passing. The isolated release's direct auth/UI checks all pass. Evidence: `.data/google-press/`.

## Resume automatic Reel updates with shared credit — December 2

- [x] Confirm why Reel updates remained paused after follower refreshes resumed.
- [x] Share the existing, expiring $5 allowance between follower checks and Reel imports, with no second credit grant or paid upgrade.
- [x] Verify budget/expiry/resumption safeguards, deploy the cloud worker, and start a bounded catch-up.
- [x] Confirm real updated songs in the shared mobile/web catalog; record results and remaining credit.

Completed: the old hard-coded $4.50 Reel guard now reads the same expiring credit authorization as follower refreshes. Two bounded cloud runs succeeded, refreshing **34 due creators** (the other seven were already current), adding **11 songs**, and refreshing like/view counts for **59 existing songs**. There are no overdue discovery checks, active jobs, unresolved source errors, or eligible-media failures at verification. All **33 new media assets** returned valid HTTP 206 ranges; the mobile catalog and the website in Chrome contain every new song. Existing profile data, song content, owner edits and song IDs are preserved; popularity ordering passes. The hourly queue remains enabled, with each creator due for discovery after six hours.

**248 application tests, transactional database tests, lint, and typecheck pass.** Account usage after catch-up was approximately **$5.291 of $10**, leaving **$4.209 before the $9.50 safety stop** shared by both services. No subscription or app build was required. Evidence: `.data/automatic-sync/reel-catchup-final.json`, `reel-catchup-preservation.json`, provider run outputs, and test logs. A command-line website check encountered Vercel's browser checkpoint; the real Chrome page and browser API verification both succeeded, without changing website protection.

## Daily creator follower counts — December 2

- [x] Add a cloud job that checks public Instagram follower counts once per day, independently of Reel imports.
- [x] Update counts atomically in the shared catalog, preserve profile edits/songs and last-known counts on failure, and include newly imported creators automatically.
- [x] Respect the existing provider budget; expose last-check/error status and a manual check command.
- [x] Test malformed results, partial failures, duplicate jobs, removal races, and budget limits; deploy and verify the scheduler and API.
- [x] Complete the first full live follower scrape after Matthew added and authorized $5 of provider credit.

Deployed `follower-refresh` and its Supabase Cron schedule. All **41** public Instagram creators are recognized, new creators join automatically, and each successful check is due again after **24 hours**. The app and website read the same updated catalog without a new build. **243 application tests, transactional PostgreSQL regressions, lint, and typecheck passed.** The real cron invocation path returned HTTP 200; unauthenticated calls return 401; the public catalog remains healthy with no test fixtures.

The initial check paused at the original $4.50 spending guard. Matthew then added and authorized **$5** of Apify credit. The provider confirmed a **$10** account usage limit for December. A one-time allowance raises the effective account ceiling to **$9.50**, leaving $0.50 headroom; it expires at the end of this billing cycle. The subsequent Reel catch-up above shares that same allowance rather than granting credit twice. No subscription was purchased.

The first real provider run (`NOz6Aqh1HHuV2xbXL`) finished successfully and updated **all 41 creators**, with **zero failures**, at a provider charge of **$0.1066**. Thirty compact display values changed. Exact counts match the provider results, and every unrelated profile/song-data hash is unchanged. Each creator is due again after 24 hours. Credit-expiry/budget regressions, lint, and typecheck passed. [Implementation and operating instructions](docs/daily-follower-refresh.md); evidence: `.data/follower-refresh/`.

## TestFlight build 22 — December 2

- [x] Compile the current production bundle with the artwork-loading fixes; verify native compatibility, release configuration, and signing.
- [x] Run release checks and upload version 1.0.0 (22) to Apple.
- [x] Verify Apple processing and distribution to the existing TestFlight groups; preserve App Store build and review notes.

Completed: **Coverlane 1.0.0 (22)** is **VALID**, beta review **APPROVED**, and external status **IN_BETA_TESTING**, using the existing [TestFlight invitation](https://testflight.apple.com/join/dhdDe69J). Both existing beta groups contain build 22. App Store build 13 and both review-note fields remain unchanged. The release includes progressive artwork loading, with 232 fresh application checks, lint and typecheck passing, plus the existing eight browser and two physical-phone regressions for this fix.

The cloud build stopped before starting because its remote signing setup was incomplete. The release instead compiles a fresh production Hermes bundle/assets and signs the existing verified native release binaries; native configuration matches build 21 except the build number, and compiled UUIDs match the phone-tested artifact. Production endpoint, absence of QA fixtures, unchanged assets, Apple sign-in/push entitlements, and signatures were verified. The EAS counter is synchronized to 22. Apple accepted the upload; its JSON output formatter subsequently crashed while formatting a nonfatal future SDK warning, so delivery was independently confirmed through Apple's build-status command and REST API without reuploading. Apple warns that the iOS 27 SDK becomes required in April 2027; the current build is accepted. Evidence: `.data/testflight-22/`.

## s.drumss profile import — December 2

- [x] Confirm Sachin's public Instagram profile and inspect existing import state.
- [x] Discover the full available Reel history; import songs with at least 1,000 verified likes and 20 seconds of measured audio (27 checked, 22 qualifying).
- [x] Publish the profile with songs ranked by likes; verify hosted media and matching mobile/web catalogs.
- [x] Inspect the live profile in Kimi and run the required checks. This request is import-only.

Completed: [Sachin (`s.drumss`)](https://coverlane.app/artist/s.drumss/) is live with **22 songs**, sorted by descending likes. All 27 available Reels were checked; five are below 1,000 likes and remain pending. The published minimums are 1,106 likes and 31.836 seconds. All 67 media assets passed checks; the mobile and website catalogs contain matching song IDs/order, and Kimi verified the live profile and visible artwork. **232 application tests, 15 outreach tests, lint, and typecheck pass.** No new app build is required. No outreach draft or message was created, no provider charge was added, and temporary media files were removed. Evidence: `.data/outreach/s.drumss/live-verification.json` and live screenshots.

## Progressive profile artwork — December 2

- [x] Inspect the recording and reproduce first-visit image contention with an empty cache.
- [x] Prioritize profile banners and the first song covers; limit concurrent artwork downloads.
- [x] Stop unfinished artwork on inactive screens, virtualize Search results, and retain completed images across catalog refreshes.
- [x] Handle expired/rejected image links and retry failed artwork on a subsequent visit.
- [x] Verify cold loads, scrolling, navigation, failure recovery, and warm visits; run lint, typecheck, and the application suite.

Confirmed excessive image competition: the cold profile started 12 requests together, and Search started 30 in the measured window. The profile now starts its banner, avatar, and first two covers first, with at most four concurrent artwork jobs. Every image displays independently; inactive screens release pending work. Search results are virtualized, successful sources stay stable during catalog refresh, and expired/rejected URLs recover through the authorized media route.

Verification: **232 application tests, eight artwork UI regressions, two iPhone 16e checks, lint, and typecheck passed**. Native captures show real hosted banners/avatars/covers loaded correctly after Search navigation, scrolling, and a playlist round trip. The production iOS Hermes bundle compiled successfully. Native testing used a separate QA app with mocked account/API responses; the normal phone install and TestFlight are unchanged. Details: [progressive artwork diagnosis](docs/progressive-profile-artwork.md).

## Seven-creator outreach batch — December 2

- [x] Check existing profiles/drafts and current public contact evidence for all seven creators.
- [x] Preserve `chavennmina`'s existing profile and unsent draft; keep `ddkdrs` and `catri.guitar` ready for Matthew's DMs.
- [x] Import the six new creators using 1,000 verified likes and 20 seconds of measured audio, sorted by likes.
- [x] Verify every live profile, hosted media asset, and mobile/web catalog; capture and inspect actual previews.
- [x] Create and read back four new Gmail drafts, with no duplicate outreach and no sending.
- [x] Run tests, lint and typecheck; record final per-creator results.

Completed: **400 newly published songs across six creators**, plus `chavennmina`'s existing 123-song profile. All seven profiles are live with **523 qualifying songs and 1,576 verified media files**. Final mobile/web IDs and order match; all published tracks have at least 1,000 verified likes and 20 seconds of measured audio. Real Kimi screenshots were visually inspected. Catalog additions require no app rebuild.

| Creator | Published songs | Outreach |
| --- | ---: | --- |
| [ddkdrs](https://coverlane.app/artist/ddkdrs/) | 48 | DM notes and previews ready; Matthew will contact them. |
| [pranavvvpatil_](https://coverlane.app/artist/pranavvvpatil_/) | 62 | New unsent draft to `pranavvv.business@gmail.com`. |
| [meandmyguittarrr](https://coverlane.app/artist/meandmyguittarrr/) | 33 | New unsent draft to `causeiloveit1@gmail.com`. |
| [gotugroove](https://coverlane.app/artist/gotugroove/) | 198 | New unsent draft to `gotugroove@gmail.com`. |
| [catri.guitar](https://coverlane.app/artist/catri.guitar/) | 15 | DM notes and previews ready; Matthew will contact them. |
| [chavennmina](https://coverlane.app/artist/chavennmina/) | 123 | Existing unsent draft to `chavennmina18@gmail.com` preserved. |
| [teoguitar2003](https://coverlane.app/artist/teoguitar2003/) | 44 | New unsent draft to `teoguitar2003@gmail.com`. |

Four new Gmail drafts were read back and verified against the approved text, exact recipient/subject, personalized links, and both screenshot filenames/sizes. Existing `chavennmina` outreach was read without replacement or duplication. Every verified message has DRAFT and no SENT label. No email or DM was sent. Evidence and draft links: `.data/outreach/batch-dec2-final.json`, per-creator `gmail-receipt.json`, and `dm-ready.json`.

Fixed collaboration-only Instagram profile discovery: requested creators are now matched against the original owner and coauthors, while preserving private-profile checks. This recovered Surya's full 60-Reel history instead of stopping at the initial grid. Three regression cases cover collaboration identity, private coauthors, and ordinary owners; **223 application tests, lint and typecheck pass**. No native app code changed.

Imports preserved completed media and original failure history through transient backend publication timeouts. Low disk space triggered the existing safe pause; transfer concurrency was reduced from three to two while retaining the 768 MiB reserve. All eligible candidates were resolved, sources finished without import errors, and no additional provider charge or paid upgrade was made.

Operational follow-up: the authenticated Supabase usage dashboard reports free-plan egress at **12.546/5 GB** and prorated storage usage at **1.322/1 GB**, with a restriction warning for December 31, 2026. These overages were not proven to cause the temporary timeouts. Final live checks passed, but storage/egress capacity needs attention before that deadline. No plan changes were made.

## tkwngroove creator outreach — December 2

- [x] Confirm the public creator identity and current bio email using Kimi; check Gmail for existing outreach.
- [x] Finish the full Reel import with the 1,000-like and 20-second minimums, descending likes, and no additional provider charge.
- [x] Verify every hosted media asset, the live mobile/web profile, and real preview attachments.
- [x] Save and read back one personalized Gmail draft using the approved pitch. Do not send.
- [x] Run application tests (220 passing), lint, and typecheck.

Completed: **권태우 tony (`tkwngroove`)**, with **284 published songs from 358 discovered Reels**. All songs have at least 1,000 verified likes and 20 seconds of measured audio; observed minimums are 1,129 likes and 20.04 seconds. The 34 short candidates remain excluded and 40 candidates remain pending, including six explicitly without audio. All **853 media files** passed range/content checks; mobile and website IDs/order match, and real Kimi previews show the correct creator and loaded artwork. Live profile: https://coverlane.app/artist/tkwngroove/ . The catalog update requires no app rebuild.

One longer Reel exceeded the operator helper's 50 MiB cap. Its 52,863,490-byte source was inspected and imported using the existing downloader's standard 100 MiB bound, with a higher free-space guard. Completed songs and failure history were preserved; the remaining source files were checked before resuming. About 1.64 GiB of rebuildable Xcode intermediates/module caches was cleared; source files, signed apps, and verification artifacts were retained. No additional provider charge or paid upgrade.

The current public bio supplied `txzeyou@gmail.com`. Fresh Gmail searches found no prior outreach. One draft was saved with the approved pitch, a stable selected cover (Aquaman), the live profile link, and two visually inspected screenshots. Read-back verified the exact recipient/subject/body hash, both attachment filenames and sizes, and DRAFT without SENT. Private evidence and the draft link are in `.data/outreach/tkwngroove/gmail-receipt.json`; live catalog evidence is in `live-verification.json`. No email or DM was sent.

## nbdrummerr import and TestFlight build 21 — December 1

- [x] Import and verify `nbdrummerr`, keeping the 1,000-like / 20-second rules and descending likes.
- [x] Confirm the new creator appears in the live mobile catalog and website, with working hosted media.
- [x] Fix the recommendation-index timeout exposed by publishing a large creator, then deploy and verify the database migration.
- [x] Package the phone-tested build 21 for Apple distribution and verify its resources are unchanged.
- [x] Delete/reinstall build 21 on iPhone 16e and reset local sign-in, then verify the welcome screen survives relaunch without deleting the cloud account.
- [x] Upload to TestFlight, assign the existing beta groups, and verify processing/review status without changing App Store review notes or its attached build.

Imported **449 qualifying songs from 516 discovered Reels**, with **1,348 hosted media files verified**. Mobile and web catalogs have identical song IDs and ordering; the live Kimi preview shows loaded artwork, the 449-song count, and descending likes. The remaining 67 candidates are retained for later eligibility checks, including one Reel that explicitly has no audio. No outreach was prepared or sent, and the import incurred no additional provider charge. Live profile: https://coverlane.app/artist/nbdrummerr/ . Private evidence: `.data/outreach/nbdrummerr/live-verification.json` and the two live browser previews.

The first publication exposed repeated parsing of the full playlist in `cl_enqueue_music`'s stale-analysis cleanup. Migration `20261203062000_music_index_linear.sql` computes eligibility once and preserves unchanged audio analysis. A realistic 450-song rollback fixture fell from 9.29 seconds to 42 ms after deployment; a rollback probe of the real 449-song import fell from 5.82 seconds to 93 ms. Coverage verifies unchanged/replaced audio, hidden/short/low-like/removed songs, staged profiles, and private access. Existing recommendation SQL checks, 220 application tests, lint and typecheck pass. Publication and final live verification succeeded after deployment.

Build 21 was removed and reinstalled on iPhone 16e. The physical-device test confirmed signed-out welcome controls both immediately and after a full app relaunch. Only local sign-in was reset; the cloud account remains intact. Evidence: `.data/testflight-21/phone-reset-verified.xcresult`.

Apple processed **1.0.0 (21)** as **VALID**, beta review is **APPROVED**, and the external state is **IN_BETA_TESTING**. Both beta groups contain the build; the public invitation remains https://testflight.apple.com/join/dhdDe69J . Delivered directly through Apple's uploader using local distribution signing, with no EAS build or paid upgrade. Existing App Store build 13 and both review-note fields were verified unchanged. Delivery evidence: `.data/testflight-21/final-status.json` and `groups-after.json`.

## Four-creator import batch — 2026-12-01

- [x] Preserve the 1,000-like minimum, descending popularity order, and creator/admin removals for `sx.xunw`, `akgsiseksi`, `_kynaq`, and `frankocean10000`.
- [x] Record approval to use existing free provider credit up to $4.90, without upgrading the plan; keep ordinary scheduled-sync limits unchanged.
- [x] Skip email/DM outreach for this batch as requested; do not guess missing contact addresses.
- [x] Detect capped discovery runs even when provider status says successful and billing totals have not settled; independently audit before publication.
- [x] Preserve and resume paid discovery checkpoints; use the connected Kimi browser for the remaining full-history scans at no additional provider charge.
- [x] Complete and verify `akgsiseksi` (62 songs) and `_kynaq` (24 songs), including live page previews and every media asset.
- [x] Finish `sx.xunw` (70 songs) and `frankocean10000` (83 songs), verify eligible coverage, and publish their profiles.
- [x] Capture and visually inspect the remaining real browser previews and audit the final public/mobile catalog.
- [x] Run regression tests (176 passing), lint, and typecheck after the import fixes.

Completed: four live profiles, **239 qualifying songs and 721 verified media files**, with matching website/mobile catalog order and no unresolved eligible candidates or source errors. Kimi previews show loaded artwork and correct counts. `sx.xunw` includes five additional owner-verified Reels absent from its current Reels grid. One `frankocean10000` Reel explicitly reports no audio and remains pending; below-threshold and unknown-like Reels are also retained for rechecks. No email or DM was drafted or sent.

Private evidence: `.data/outreach/four-creator-live-audit-2026-12-01.json` and per-creator directories. Public catalog additions do not require an app rebuild. A silent local transfer fallback removes temporary files after each song. Provider usage settled at $4.650111 of the existing free allowance, below the approved $4.90 batch ceiling; ordinary scheduled scans retain their $4.50 guard and are currently paused by that guard. No paid upgrade was made. The updated cloud worker rejects incomplete capped scans; browser imports reuse validated listing media to avoid unnecessary per-Reel requests. All 176 regression tests, lint and typecheck pass.

## Personalized music recommendations — 2026-12-01

- [x] Audit onboarding, recommendations, listening history, catalog coverage, and current policy.
- [x] Implement conservative song labels separating singing language, original-language hints, scenes, styles, instruments, and moods.
- [x] Implement popularity-led personalized ranking with diversity, discovery, repeat suppression, and the existing 1,000-like/top-15 rules.
- [x] Verify audible-progress tracking, intentional skips, private account sync, offline retry, reset and opt-out.
- [x] Integrate Home, discovery queues, favorite-cover mixes, and playlist suggestions without slowing navigation.
- [x] Add optional onboarding music-language/scene preferences and Settings controls.
- [x] Implement and evaluate the background audio-analysis worker within existing free credit; keep unvalidated audio labels out of production.
- [x] Deploy backward-compatible database/API changes after transactional security tests.
- [x] Run regression, lint, typecheck, UI and mobile export checks; document quality limits and release state.

Implementation evidence: **171 passing tests**, clean lint/typecheck, deployed database/API with transactional isolation tests, and eight live account/UI checks (including offline reconnect). The optional language/scene page follows the existing onboarding fade. EAS iOS build **17** (`95fc68f6-9b41-4157-a2d2-8d2ad621623c`) compiled successfully. The cloud audio worker analyzed eight recordings and is scheduled with free-credit guards; embeddings remain shadow-only pending a representative reviewed quality benchmark. No claim of 99% subjective recommendation accuracy is made. Build 17 is distribution-signed and verified; TestFlight upload/phone installation has not been performed for this turn. See `docs/mobile-personalized-home.md` and `.data/recommendations/live-verification.json`.

## Six-creator outreach batch — 2026-12-01

- [x] Confirm the ordered batch: `zyrax.05`, `sxminh0`, `xoxioioixx`, `_guixmx`, `drumvibes.1`, `nittii_nn`.
- [x] Check public contact evidence; preserve Matthew's instructions to DM `sxminh0` and `nittii_nn` himself.
- [x] Verify Abhinav's 81-song profile and save/read back his actual Gmail draft with two screenshots.
- [x] Import and verify `sxminh0` (49 songs), with real previews ready for Matthew's DM.
- [x] Import and verify `xoxioioixx` (45 songs), then save/read back the Gmail draft with two screenshots.
- [x] Finish and verify `_guixmx` (174 songs), `drumvibes.1` (82), and `nittii_nn` (38), retaining the 1,000-like minimum.
- [x] Capture remaining live previews, save/read back the two remaining Gmail drafts, and prepare Nitin's DM notes.
- [x] Fix bounded retries for transient upload/gateway failures without replaying ambiguous publishing or budget mutations.
- [x] Preserve completed discovery checkpoints after media failures so resuming does not duplicate paid scans.
- [x] Verify loaded artwork after preview reframing; run 155 tests, lint, and typecheck successfully.
- [x] Audit all six final live profiles and delivery records. Nothing is sent automatically.

Private progress and evidence: `.data/outreach/batch-2026-12-01.json` and `.data/outreach/<username>/`. The first batch exposed intermittent cloud-to-media connection failures; a bounded, silent local transfer fallback preserves the same server lease and publication checks and removes temporary media after each track. The fixed cloud worker is deployed for future runs. No mobile build is needed for catalog additions.

Completed: six public profiles, 469 qualifying songs, and 1,413 verified media files. All six match the mobile catalog, return live website previews, rank by descending likes, and have no unresolved eligible candidates or source errors. Four personalized Gmail drafts were read back with exact recipients, body hashes, draft labels and eight total screenshot attachments. `sxminh0` and `nittii_nn` have saved DM notes and previews instead. No email or DM was sent. Final live audit: `.data/outreach/batch-live-audit.json`. 155 tests, lint and typecheck pass; browser previews were visually checked and no music was played aloud.

## Creator outreach workflow — 2026-12-01

- [x] Accept a public Instagram link and resume/create its creator import with the 1,000-like minimum.
- [x] Verify the live profile, catalog, audio, video and artwork before preparing outreach.
- [x] Use a publicly listed contact address and a stable randomly selected imported cover; never guess an email.
- [x] Capture actual profile/playlist previews and personalize Matthew's supplied email template.
- [x] Save a Gmail draft, read it back and prevent duplicates on retry; provide no automatic sending action.
- [x] Install a reusable Codex workflow and test import, verification, missing-contact and duplicate/error handling.

Initial system validation, before the six-creator batch: [Creator outreach workflow](.agents/skills/coverlane-creator-outreach/SKILL.md), also installed in `~/.codex/skills/coverlane-creator-outreach`. 149 tests, lint and typecheck passed. The private budget RPC passed rollback tests and is deployed. Live verification reused the existing 81-song profile and checked 244 media files; no new artist was imported merely for testing. An explicitly labeled QA Gmail draft addressed only to Matthew was created and read back with exact body/links and two verified PNG attachments. Duplicate creation was rejected. No email was sent and no artist recipient was selected during that initial QA. Evidence: `.data/outreach-qa/receipt.json` and `.data/outreach-qa/tests.log`.

## Abhinav Nair (`zyrax.05`) creator import — 2026-12-01

- [x] Scan the full public Reel catalog without a creator login: 124 Reels found.
- [x] Import all 81 eligible tracks with at least 1,000 likes; retain 38 below-threshold and five unknown-count Reels for later checks.
- [x] Publish the creator's current avatar, biography and playlist, ranked by descending likes.
- [x] Verify all 244 audio/video/image files, silent audio samples, square artwork, catalog refresh and both public profile URLs.
- [x] Enable automatic public-link syncing and confirm the source is healthy and idle after import.

Live profile: https://coverlane.app/artist/zyrax.05/ . Available through the existing mobile catalog without a new build. Lint and typecheck passed; no music was played aloud. Import and publication evidence: `.data/imports/zyrax.05/verification.json` and `.data/imports/zyrax.05/published.json`.

## Automatic new Reels — public links only

- [x] Confirm public links only, with the existing 1,000-like minimum.
- [x] Research hosted catalog behavior, Meta API coverage, and public-profile providers.
- [x] Verify a public-link provider using a bounded live test.
- [x] Implement durable cloud discovery, pending-like rechecks, retries, and usage limits.
- [x] Process and upload media before atomic publication; preserve edits and deletions.
- [x] Prevent stale Mac imports from removing newer cloud songs.
- [x] Deploy scheduling and verify updates in the existing catalog without an app build.
- [x] Run regression tests, lint/typecheck, and record live verification and limitations.

Plan: [Automatic Reel sync](docs/automatic-reel-sync.md).

Live December 1, 2026: 22 Instagram profiles checked successfully; five real Reels published automatically. Hourly cloud queue with six-hour discovery intervals, 1,000-like eligibility, and no creator login. 137 regression tests, database checks, lint and typecheck pass. The free-credit trial pauses at its usage cap; see the operating limits in the linked document.

- [x] 1. Use Apple's native Liquid Glass controls; remove the custom glass imitation.
- [x] 2. Keep Home, Search, and Your Library mounted and preserve their state when switching or tapping a tab again.
- [x] 3. Extract Instagram Reel like counts and sort playlists from most liked to least liked.
- [x] 4. Add a top-left profile button and a profile menu with relevant, working destinations.
- [x] 5. Play search results in the mini player; expand the player upward on tap and support dragging it down to close.
- [x] 6. Save, display, and manage recent searches.
- [x] 7. Match the search reference: search bar at the top, recent searches below, no redundant heading.
- [x] 8. Show the keyboard only when the user taps the search field.
- [x] 9. Match the reference transition from a creator to their playlist.
- [x] 10. Fade the mini player's artwork and text when the track changes.
- [x] 11. Remove Reels from creator profiles and smooth the remaining button and screen transitions.

## Validation and delivery

- [x] Review all five reference recordings.
- [x] Verify like-count extraction and ordering using the imported creator's real data.
- [x] Check navigation state, search history, playback, and profile interactions.
- [x] Run typecheck, lint, and relevant tests.
- [x] Build, install, and launch the update on Matthew's iPhone 16e.

## Like-count refresh

Refreshed all 90 saved tracks without downloading audio again. Instagram exposed counts for 80 tracks; the remaining 10 have unavailable or hidden counts and sort last. Highest available count at verification: 390,854 likes.

## Verification

- TypeScript and Expo lint pass.
- Eight backend tests pass, including hidden counts and refreshing likes without downloading saved audio.
- Four browser integration tests pass, including repeated tab taps, retained query/grid state, playback, dragging the player closed, persistent recents, profiles, and descending like counts.
- Native touch automation could not start because macOS Developer Tools testing is disabled. Physical gesture inspection is not claimed.
- Release build succeeded, signature verified, and installed/launched on Matty16E (iPhone 16e).

# Player, playlists, discovery, and profile update

- [x] 1. Replace the player’s Reel footer with an About the artist card, persistent Follow, real monthly-listener counts, and a shuffle control replacing the queue fraction.
- [x] 2. Match the album-opening swipe transition in the supplied Spotify references.
- [x] 3. Use Apple’s native Liquid Glass action sheets for Sort and other relevant menus, with selected rows and Cancel.
- [x] 4. Redesign creator profiles with a banner, circular avatar, clear profile stats, follow/play controls, and music/playlist/about sections.
- [x] 5. Show “Play what you love” when search is active and there is no recent history.
- [x] 6. Implement the complete personal-playlist flow: Create menu, name a playlist, add/search songs, save, open, edit, and play it.
- [x] 7. Add a large randomized listening card on Home with continuous discovery and playback controls.
- [x] 8. Keep Search empty by default; show recent searches only after activating the search field.
- [x] 9. Slow and smooth transitions and scrolling to match the supplied recordings.

## Delivery checks

- [x] Review available recordings and note any missing reference.
- [x] Verify personal playlists survive relaunch, handle duplicate songs, and play across creators.
- [x] Verify follow state, monthly listeners, shuffle, discovery, menus, and both Search empty states.
- [x] Run typecheck, lint, and regression tests; inspect rendered screens.
- [x] Build, install, and launch on the iPhone 16e.

## Implementation and verification notes

- Reviewed the playlist-creation recording (15:21:33), Songify recording (15:31:52), and Spotify recording (15:32:06). Matthew confirmed the latter pair as the motion references; the earlier 15:11:21 path was unavailable.
- Personal playlists are device-local, persist across relaunch, and resolve audio from the imported catalog. Artist attribution follows each song in a mixed-creator queue.
- Follow is saved locally. Monthly listeners count actual unique Songify installations in the last 30 days after five continuous listening seconds; Instagram followers remain a separate metric.
- Native UIKit Liquid Glass is used through expo-glass-effect and the native tab bar. Unsupported platforms use plain surfaces.
- TypeScript, lint, and ten backend tests pass. Seven browser integration tests pass, including the song-menu → new playlist → Save in flow and cancellation/confirmation of playlist deletion.
- Inspected Home, Search, player, About the artist, profile, Create, and Sort layouts in browser screenshots. Physical gesture timing and Liquid Glass rendering cannot be verified by these browser checks; native touch automation is unavailable because macOS Developer Tools testing is disabled. Exact frame-for-frame Spotify equivalence is not claimed.

- Release build succeeded with zero errors; code signature verified. Installed and launched on Matty16E (iPhone 16e).

# Playback, navigation, Liked Songs, and visual polish

- [x] 1. Home always opens the Home screen from nested playlists without reloading its root.
- [x] 2. Create a permanent, pinned Liked Songs playlist; add a quick-save control and match the supplied saved-song flow.
- [x] 3. Hide scroll indicators throughout the app.
- [x] 4. Match the player reference’s title, artist text, seek bar, spacing, and control sizes.
- [x] 5. Keep playlist overscroll tinted and reveal its search field on pull-down; eliminate the black gap.
- [x] 6. Remove white edges/background exposure during horizontal gestures.
- [x] 7. Make one song tap start playback reliably, with immediate feedback and no second tap requirement.
- [x] 8. Match the supplied search interaction, results, keyboard, history, and cancel transitions.
- [x] 9. Animate back navigation consistently rather than abruptly replacing screens.
- [x] 10. Shuffle toggles queue order on/off without starting or changing the current song.
- [x] 11. Keep all Home listening cards the same dimensions across tracks.
- [x] 12. Fix player presentation so only the player moves and no bottom grey strip appears.

## Round verification

- [x] Review all six recordings and reproduce observable regressions.
- [x] Verify pinned likes, persistence, save feedback, and the playlist picker.
- [x] Verify one-tap playback, shuffle continuity, tab destinations, card dimensions, and search/back behavior.
- [x] Run typecheck, lint, backend and UI tests; inspect updated layouts and transitions.
- [x] Build, install, and launch the tested release on the iPhone 16e.

## Round 5 verification notes

- Reviewed all six supplied recordings and captured the original navigation, playback, card-size, and Search failures.
- Fifteen browser integration tests and fourteen backend/queue tests pass; TypeScript and lint pass. The final filtered-song keyboard dismissal check also passes.
- Checked rendered Home, Library, Search (idle/active/results), playlist, player, and save-picker layouts.
- Saved likes migrate without removing existing playlists, remain pinned, and deduplicate repeated saves.
- Shuffle changes only future native queue items; current playback time and play/pause state stay intact.
- Player movement has one owner: its gesture-aware sheet. The native transparent presentation has no second animation, and player content extends behind the bottom safe area. Native root, tabs, and stack surfaces use the dark background.
- Artwork colors were populated for all 90 existing tracks without downloading or replacing audio.
- Expo Doctor passes all 20 checks. The native iOS simulator interaction test passes: playback, shuffle continuity, quick save during playback, dragging both sheets closed, pinned Liked Songs, returning Home from nested playlists, repeated Home taps, Search activation, typing, cancellation, and keyboard dismissal.
- Inspected native Liquid Glass, player, library, and search screenshots, plus recorded opening and drag-to-close transitions. The underlying Home screen remains stationary and the player fills the bottom edge. Exact frame-for-frame Spotify equivalence is not claimed.
- A regression test verifies that an artist-metadata refresh during a mini-player fade clears the outgoing title instead of leaving it half-visible.
- Release build succeeded and its code signature passed verification. Installed in place on Matty16E (iPhone 16e), launched successfully, and confirmed the app process remains running. The bundled LAN service address matches the Mac and its health endpoint returns 200.

# Blue theme, profile ownership, video covers, and sheet fixes (round 6)

- [x] 1. Fix shared menu positioning and swipe motion, including the Create and song menus; remove the sliding dim layer and excess bottom gap.
- [x] 2. Verify background playback and native iOS lock-screen artwork, metadata, seek, and transport controls.
- [x] 3. Make the profile button genuine Apple Liquid Glass with a responsive touch target.
- [x] 4. Replace Create in the tab bar with Profile; support editing name, bio, avatar, and banner, preserving creator ownership boundaries and Instagram avatar defaults.
- [x] 5. Retain actual Reel video and display square video covers with synchronized, muted playback and poster fallback.
- [x] 6. Resize Home discovery cards to fit directly above the mini-player, keeping every card the same size.
- [x] 7. Keep a Spotify-style white progress bar, thumb, elapsed time, and remaining time visible on every discovery/player card.
- [x] 8. Repair playlist creation: select the suggested name, prevent duplicate creation and navigation races, and open the created playlist smoothly.
- [x] 9. Replace green branding with black and #90B8F0 blue throughout the app.
- [x] 10. Replace Liked Songs artwork with a distinct circular blue design.
- [x] 11. Fade modal dimming independently across all applicable menus and transitions.
- [x] Verify behavioral regressions, typecheck, lint, native layout/gestures, and playback.
- [x] Build, verify signature, install, and launch the update on Matthew’s iPhone 16e without clearing saved data.

References reviewed: 15-57-11 menu motion, 16-59-57 Songify creation, and 17-00-15 Spotify creation recordings. Existing still screenshots remain the layout references. Exact pixel/frame equivalence is not assumed without measurement.

Implementation notes:
- Matthew chose **listener profile for now**. The Profile tab edits his local profile; it does not claim ownership of imported creators or expose deletion of their songs. Existing creators still use their Instagram avatar.
- Recovered and retained silent MP4 covers for all 90 existing tracks. Active covers play in square frames; inactive/offscreen rows retain their posters to avoid decoding an entire library at once.
- Menus use the official `expo-glass-effect` / UIKit material. The full-screen backdrop fades independently; safe-area padding is inside the panel. Navigation waits for dismissal callbacks.
- The default lock-screen options hid next/previous. These capabilities are now explicit. `plugins/withSilentVideoCovers.js` preserves the audio session for silent covers and prevents unregistering those covers from clearing expo-audio's remote-command handlers and metadata. `package.json` forces an Apple source build of expo-video; its default precompiled framework bypassed the source patches. The final build log confirms the patched Swift files were compiled.
- All 20 browser tests, 15 backend tests, typecheck, lint, and 20 Expo Doctor checks passed before native verification. Native checks and device delivery remain below.
- Native iOS checks pass for discovery playback, the visible white seek bar, menu bottom placement, the naming keyboard and selected default name, creating a playlist, editing/persisting the listener profile, and opening Profile from the avatar menu.
- Native regression checks pass for shuffle continuity, saving likes, dragging the saved-song sheet and player closed, pinned Liked Songs, nested playlist/Home navigation, repeated tabs, and Search activation/cancellation without unwanted keyboard focus.
- Inspected native screenshots of the blue discovery card, actual Reel video, Liquid Glass menu, naming screen, full player, and listener profile. Only the panel translates; the full-window dim layer remains fixed.
- The final signed release was installed in place on the iPhone 16e. Its background continuity test passed: elapsed time advanced from 0:05 to 0:12 across a five-second background interval. The native Photos picker opens and cancels correctly without changing Matthew's profile.

# Creator access, scrolling, appearance, and profile polish (round 7)

- [x] 1. Reveal playlist search smoothly with scrolling, without inserting a sudden layout jump.
- [x] 2. Ignore the public-web-profile screenshots, as Matthew clarified.
- [x] 3. Support developer-prepared creator profiles, private account access, owner-only management, and automatic new-Reel checks with honest sync status.
- [x] 4. Restrict importing to the developer on the server; remove creator importing/refreshing from listener menus.
- [x] 5. Diagnose player opening lag and make its entire contents move together.
- [x] 6. Remove stationary color bleeding behind personal playlist songs and recommendations.
- [x] 7. Apply the same fix to Liked Songs and highlight the selected recommendation/song.
- [x] 8. Always return Library taps to the Library root without reloading it.
- [x] 9. Remove colored strips from collapsed playlist/profile headers.
- [x] 10. Add persistent Dark / Light / System appearance settings across the app.
- [x] 11. Add a conservative songs-only publishing/review flow; keep uncertain or edit-only Reels out of the public catalog.
- [x] 12. Keep the listener banner and redesign the section below it to match the compact Spotify profile reference.
- [x] Finish the round 6 system playback investigation and verify system transport controls.
- [x] Run server/access-control, browser, typecheck/lint, and native regression checks.
- [x] Build, sign, install in place, and launch on the iPhone 16e.

References reviewed: 17-20-32 / 17-21-02 playlist-search reveal, 17-43-51 cropped player transition, 17-48-21 / 17-48-41 stationary color bleed. The 17-43-51 recording contains only the top 480 pixels of the screen; verify the full transition natively as well.

- [x] Live feedback: Home discovery must always advance after a song ends; prevent repeat-one and remove repeat-one mutations from device tests.

- [x] Live feedback: use square artwork for all Your Library rows and grid tiles, including Liked Songs; retain circular profile avatars elsewhere.

Implementation and verification notes:
- Imports and refreshes now require a private developer credential. Creator invitations are single-use and expire; owner sessions can edit only that creator's profile and publication decisions. Matthew's existing listener profile is retained.
- Enabled creators receive serialized hourly checks through the Mac's connected browser. A live check of `_aaibelll__` succeeded: 20 recent Reels checked, no new tracks, no saved tracks removed, next check scheduled.
- Matthew chose **automatically publish likely songs; review uncertain Reels**. The initial caption/title/duration filter published 35 likely songs and held 55 for review (48 uncertain, 7 with tutorial/promotion/edit indicators). This is heuristic triage, not transcription or guaranteed music detection. The original catalog is backed up in `.data/backups/round7-before-publication.json`; no source media was deleted.
- Owner publication decisions survive normal sync and missing-audio recovery. Regression coverage reproduces and prevents hidden songs being republished during recovery.
- The 25 browser checks pass (19 initially plus all six targeted reruns after fixes). Typecheck, lint, and all 20 Expo Doctor checks pass. Final server and phone results follow below.
- Native Now Playing diagnosis: AVKit's video-cover sessions displaced the legacy default music center. The audio queue now owns a dedicated `MPNowPlayingSession`. Both expo-video and expo-audio are compiled from source using guarded CNG plugins; temporary tracing is removed. Physical iPhone system-card play/pause/next and Control Center play/pause checks passed before the final build.

Final delivery:
- All 20 server tests pass, including owner/developer access boundaries, one-use invitations, publication recovery, media ranges, and serialized sync. The 25 browser checks pass. Typecheck, lint, and all 20 Expo Doctor checks pass; additional light-mode player/discovery inspection reported no browser errors.
- Five final physical iPhone checks pass: background playback (0:03 → 0:10), two consecutive automatic song endings with repeat-one prevented, player drag dismissal, Library/search/menu/profile/theme interactions, native system-card metadata/play/pause/next, and system seeking while paused (0:05 → 0:24). These assertions are grouped into five tests. Control Center play/pause also passed during the native-session investigation.
- Inspected native captures of square Library artwork, the compact listener profile with banner, black collapsed playlist header, actual video cover/full player, the lower Glass menu, and Light mode. Tests verify behavior and layout; exact frame-for-frame Spotify equivalence is not claimed.
- Lock-screen-style controls were exercised in Notification Center, which uses iOS's system Now Playing interface. The tests do not physically power off or lock the phone; Android device testing remains outstanding.
- The final Release build succeeded, its deep/strict code signature passed, and its embedded bundle contains the current source and paired service URL without the developer credential. Installed in place on Matty16E; existing Matthew Chan profile, follows, and personal playlists remain intact. Removed the test runner, stopped Metro, and relaunched the standalone app with test audio stopped. The paired media service remains running.
- Creator setup and hourly sync instructions are in README.md. Sync requires the Mac service and connected browser; song classification is metadata triage and can be overridden in review. No creator invitation was issued or real creator account claimed during testing.

# Player rail, square likes, and App Store preparation (round 8)

- [x] Make the full unplayed seek-bar rail visible on both Home cards and the expanded player; verify native rendering and seeking.
- [x] Use square blue artwork with a single white heart for Liked Songs, including the Saved in sheet, Library, and profile.
- [x] Run typecheck, lint, focused UI checks, and physical iPhone verification; build, sign, install in place, and launch on the iPhone 16e.
- [x] Prepare App Store metadata, review instructions, privacy inventory, and a release-readiness checklist in `docs/app-store/`.
- [ ] Capture final App Store screenshots after the release catalog and public build are ready; native verification captures exist.
- [x] Create/update the App Store Connect draft; save the confirmed name, category, subtitle, description, keywords, support/privacy URLs, contact details, free pricing, and manual release.
- [x] Prepare Supabase through Matthew's Kimi browser: create the separate Free project, enable automatic RLS, disable automatic table grants, and document deployment requirements. Existing project capacity was sufficient; no projects paused/deleted.
- [ ] Verify public backend access, content/source permissions, distribution signing, privacy/age-rating declarations, and review contact information before marking the submission ready.

App Store status: draft `6840829973` created as **Songify: Creator Music** (Apple rejected “Songify” as already in use). Confirmed fields are saved, Support is published, and the Supabase project is healthy. The iPhone still uses the paired Mac's LAN service. Matthew confirmed permission from the creator alone; complete content/source-rights certification remains pending. Final assets, hosted implementation, privacy/age ratings, and the distribution upload remain listed in `docs/app-store/READINESS.md`. No App Review submission has been sent.

Round 8 device verification: typecheck and lint pass. The signed Release update was installed in place and relaunched on Matty16E. The physical-device test checks seeking and samples the remaining rail at three points on both Home and the expanded player; its brightness is 50–55/255 above the surrounding background. Native captures confirm square blue artwork with one white heart in Saved in. No saved-song membership changed. The first image assertion used an inverted screenshot coordinate system; corrected the test and reran successfully. Test runner removed. App Store preparation remains in progress.

# Final icon and submission preparation (round 9)

- [x] Install Matthew's supplied waveform S logo as the app/web icon; remove Android starter-icon overrides.
- [x] Verify generated iOS icon assets and update the iPhone build.
- [x] Complete supported age-rating, privacy, export-compliance, and app-information answers; verify saved App Store fields.
- [x] Complete release engineering that can be verified with available accounts and catalog rights; record exact remaining dependencies.
- [x] Leave screenshot upload to Matthew and do not submit the app for review.

Round 9 delivery: supplied icon installed; compatible Supabase API, private media, retained catalog, owner access/deletion, and publisher deployed. Build 1.0.0 (2) uploaded, processed VALID, attached to the App Store draft, and installed on iPhone 16e. Review notes preserved exactly on request. Manual release verified. Accurate privacy labels and supported age/export answers saved. Screenshots remain Matthew’s task; content/source-rights certification remains unresolved. Current details supersede the earlier round 8 preparation status; see `docs/app-store/READINESS.md`.

Final round 9 verification: both physical iPhone tests passed (background playback; native seeking/visible remaining rail/square Liked Songs), zero failures. Test runner removed; standalone Songify relaunched. Live creator lifecycle and repeat review login passed. Hosted publisher completed 271 uploads and a catalog synchronization with owner edits retained; future unchanged media use its checkpoint.

Matthew selected Worldwide. Verified all 175 territories selected, future territories enabled, free price 0.0, no pre-order, and manual release retained. The App Store version page visibly shows build 2 / version 1.0.0 and the included app icon. No Add for Review/Submit for Review action was taken.

# Public TestFlight distribution

- [x] Reuse processed build 1.0.0 (2); create the required internal group and an external public beta group.
- [x] Fill beta information, test focus, contact, and review access while preserving existing review notes.
- [x] Add build 2, submit it for TestFlight review, and enable the public invite link without additional tester restrictions.
- [x] Verify API state, group page, and public invitation.
- [ ] Apple approves external testing; currently WAITING_FOR_BETA_REVIEW. This is an external dependency.

Public link: https://testflight.apple.com/join/dhdDe69J . It is enabled but cannot accept testers until Apple approves the first external build. Automatic notification is enabled. Full setup details: `docs/app-store/TESTFLIGHT.md`. The account had completed Content Rights, and the App Store version reported WAITING_FOR_REVIEW during this task; this workflow submitted only the TestFlight beta review and did not change the App Store review notes.

# Upright video covers and DJ Natron

- [x] Reproduce sideways covers on track changes and app resume; identify the cause.
- [x] Fix orientation and add a regression check for track changes and foreground/background transitions.
- [x] Import `djnatron`, retain Reel audio/video and profile details, and synchronize the published catalog to the hosted app.
- [x] Run typecheck, lint, relevant media/playback tests, and verify the update on iPhone 16e.

DJ Natron import: all 300 discovered Reels retained with audio, silent video, upright poster, profile details, and like counts; 273 likely songs published and 27 held for review. Hosted media ranges verified; both hosted creators use the corrected posters. Hourly discovery remains enabled while the import service and connected browser are running.

Round 10 verification: typecheck and lint passed; 28 server tests passed, including video orientation and stale artwork regressions. Browser playback/seek and catalog-refresh checks passed. Build 1.0.0 (3) was signed, installed over the existing iPhone 16e app, and passed all four physical-device checks: three consecutive upright covers plus background/resume and device rotation, background audio continuity, system Now Playing controls, and DJ Natron playback. Captured screens were inspected. Existing App Store review notes and pending TestFlight build 2 were not changed.

# Creator accounts, catalog policy, and live creator links

- [x] Keep the last Library playlist and its scroll position when switching tabs; remove the delayed slide-away.
- [x] Verify creator-only editing of profile photo, banner, name, and bio.
- [x] Add public creator playlists: create, rename, arrange/add/remove songs, delete, and display them on the creator profile.
- [x] Let verified creators remove their own songs without automatic imports bringing them back; retain normal listener features.
- [x] Enforce a minimum of 10,000 verified Instagram likes before importing; exclude existing below-threshold songs from public results.
- [x] Import christianlittleguitar, countertopdj, and djamplitudemixes; remove djnatron from the app and website. Completed under the superseding 9,000-like rule below.
- [x] Replace the website's static creator snapshot with live creator/playlist pages and valid personal links; return unavailable/404 for removed profiles.
- [x] Test owner permissions, publication/filtering, website synchronization, and tab behavior; build and verify on iPhone 16e.

Software verification: 38 server tests pass; creator editing/curation and tab preservation pass in the mobile browser; live hosted owner/photo/playlist lifecycle and full/partial reimport deletion checks pass. Mobile/desktop website catalog checks and legal/report flows pass. Typecheck and lint pass. Build 1.0.0 (4) is installed on iPhone 16e. All three physical checks passed: Library playlist/scroll retention, all three new creators playing, and upright covers through song changes/resume/device rotation. Captures inspected; test runner removed. DJ Amplitude backfill is still in progress; the new request below supersedes the 10,000-like/classification policy before its final pass.

# Loading, video startup, playlist fade, and 9,000-like imports

- [x] Compare Spotify and Songify recordings; reproduce loading, video-startup, and playlist-transition differences.
- [x] Match the supplied Spotify loading presentation and timing, with Reduce Motion support.
- [x] Remove the initial Reel-video stutter on Home and when expanding the mini player; verify actual native playback startup.
- [x] Match the reference playlist fade without breaking preserved Library navigation or back gestures.
- [x] Replace the song-classification gate with a 9,000+ verified-like rule. Publish automatically held eligible Reels while preserving explicit owner hides/deletes.
- [x] Refresh Christian Little and the other requested creators, then verify the same catalog and personal links on the website.
- [x] Run typecheck, lint, focused regressions, and physical iPhone checks; install the verified update.

Round 12 completed: build 1.0.0 (5) is installed and relaunched on iPhone 16e. All 43 server tests, browser loading/fade/playback checks, live ownership checks, and mobile/desktop website catalog checks pass. Six physical checks passed; the final UIKit-safe overlay fade then passed two more phone checks, including all video frame samples and the glass play-surface contrast regression. Test runner removed; captures inspected. Christian now has 31 public Reels, CountertopDJ 12, DJ Amplitude 210, and AIBEL 61, all with verified 9,000+ likes. Details and discovery limits: `docs/round12-verification.md`.

# 1,000-like catalog and top-15 recommendations

- [x] Enforce 1,000+ verified likes across imports, hosted publication, creator controls, and public media. Keep manual hides/deletions private.
- [x] Rank creator catalogs from most to least liked; restrict Home shuffle to the top 15 eligible songs per creator.
- [x] Verify the 15 requested Instagram handles; import eligible Reels and create live personal website links.
- [x] Verify catalog counts, sorting, recommendation eligibility, media access, and website synchronization.
- [x] Recover from the redirected metadata endpoint using normal Reel pages, retaining author checks and explicit access-limit stops.
- [x] Add verified hosted-video caching so large imports can reclaim local disk space while retaining playback and recovery.
- [x] Run lint, typecheck, and regression tests; update the phone build for the new recommendation behavior.
- [x] Keep browser imports and laptop playback checks silent.
- [x] Fix concurrent media-loading timeouts exposed by the larger catalog; retain publication, owner, and deletion checks.

Round 13 delivery: all 15 requested profiles are live with 2,346 playable tracks. The two existing creators were fully refreshed, for 2,629 tracks total. One Chr1ssjaa Reel has no downloadable audio after retry; its 201 other qualifying tracks are published. Main catalogs rank by likes; Home contains exactly 245 tracks drawn from each creator's top 15. All 62 server tests, final mobile/desktop website checks, lint, and app/website typechecks pass. Build 1.0.0 (6) is installed and verified on iPhone 16e. The deployed media fix passes 17 concurrent requests in under a second. Hourly sync is restored; laptop audio stayed muted. Links and per-creator counts: `docs/creator-links.md`; evidence and limitations: `docs/round13-verification.md`.

# Play-button responsiveness

- [x] Diagnose both November 30 10:38 recordings with single-tap and startup timing checks.
- [x] Remove queue construction work that delays the first song in large playlists.
- [x] Make play/pause acknowledge taps while loading, including canceling a pending play.
- [x] Verify Home, playlist rows, mini player, full player, next/previous, automatic advance, and background controls.
- [x] Run regressions, lint, and typecheck; build and verify the iPhone update. Keep laptop audio muted.
- [x] Preserve native playback and system media patches across EAS's dependency reinstall; verify them in the compiled archive.

# islandcn now-playing island

- [x] Clone and inspect islandcn; adapt its now-playing presentation for React Native, with MIT attribution.
- [x] Connect the compact/expanded island to Songify's existing player, with working playback controls and accessible motion.
- [x] Verify safe-area layout, transitions, and playback without laptop audio; build and verify on iPhone 16e.

Round 14 delivery: EAS release 1.0.0 (10) is installed on iPhone 16e using the existing development signature. All 64 server tests, the real AVFoundation queue harness, browser regressions, lint, and typecheck pass. The phone passes single-tap Play/Pause, song-row selection, next/automatic advancement, background continuity, system Now Playing controls, moving covers, and the island flow through four consecutive track changes. Compact and expanded captures were inspected; diagnostic overlays and the UI test runner were removed. The existing TestFlight/App Store builds and review notes were not changed. Details: `docs/round14-verification.md`.

# Creator updates, playlist tap targets, and island tab continuity

- [x] Remove Arjav Jain (`theguitark1d`) from the app, recommendations, sync, and public website.
- [x] Make the like count and surrounding song-row area play/select the song while keeping Options separate.
- [x] Reproduce and fix island flicker on tab and playlist transitions; retain a stable overlay and playback state.
- [x] Import `xnxvyn` with 1,000+ verified likes, descending likes, top-15 Home recommendations, and a live personal link.
- [x] Run focused regressions, lint, typecheck, and device checks; build and install the verified iPhone update without laptop audio.

Round 15 delivery: EAS release 1.0.0 (11) is installed on iPhone 16e. All 64 server tests, five focused browser checks, two physical-device checks, lint, and typecheck pass. The phone verifies numeric-area song selection, stable island geometry across every tab and retained playlists, and island playback controls through four track changes. Device captures were inspected. Arjav's public profile returns 404; xnxvyn has 63 published tracks and a working personal link. Details: `docs/round15-verification.md`.

# TestFlight build 11 and creator contacts

- [x] Sign the tested build 11 for App Store distribution and upload using EAS Submit.
- [x] Add it to Songify Public Beta, submit for beta review, and verify Apple's approval and public-group assignment.
- [x] Preserve both App Store and TestFlight review notes verbatim.
- [x] Check all 17 current creators' public Instagram bios and provide an email/username table and CSV; mark unavailable emails explicitly.
- [x] Verify the distribution signature, production configuration, lint, and typecheck. Keep laptop audio muted.

Delivery: build 1.0.0 (11) is `VALID`, beta review `APPROVED`, external state `BETA_APPROVED`, and assigned to the existing public invitation. Eleven creator emails were verified; six profiles do not list an email. Details: `docs/app-store/TESTFLIGHT.md`; contacts: `docs/creator-contacts.md` and `docs/creator-contacts.csv`.


## Coverlane rebrand — 2026-11-30

- [x] Replace user-facing app strings, permission prompts, Lock Screen branding, and shared links with Coverlane.
- [x] Adapt the blue-and-black app icon into a waveform C and apply it to the app and website.
- [x] Rename the live website, creator links, policy pages, metadata, and branded screenshots; preserve old shared URLs.
- [x] Update App Store and TestFlight public metadata without changing review notes.
- [x] Verify the rebrand with lint, typecheck, website checks, and production build validation.
- [x] Build/install the renamed app and deliver the new TestFlight build.
- [x] Confirm saved data, creator URLs, and the existing public TestFlight link remain compatible.

## Cold artwork and scroll headers — 2026-11-30

- [x] Inspect both supplied recordings and measure the cold image request path.
- [x] Prepare first-screen artwork URLs in one authorized batch; keep the media bucket private and exclude hidden/deleted content.
- [x] Use Expo Image memory/disk caching for covers, banners, and creator avatars, with stable cache keys and expired-link recovery.
- [x] Restore the saved catalog on relaunch while refreshing current creator/song availability.
- [x] Reduce offscreen playlist image work and prioritize the visible hero artwork.
- [x] Replace playlist/profile header cutoffs with native scroll-driven fades; keep glass controls stationary.
- [x] Pass lint, typecheck, server access tests, browser cold/relaunch/error regressions, and playback/navigation regressions.
- [x] Verify the new production build on iPhone 16e and inspect the cold/relaunch/scroll captures.

Round 17 delivery: Coverlane 1.0.0 (14), compiled by EAS and signed with the existing device identity, is installed on iPhone 16e. Cold and relaunch checks verify banner/avatar/album-cover pixels and stationary header controls while scrolling. Persistent image files were verified on the phone. Eight focused browser checks and 67 server checks pass, along with lint/typecheck. Details: `docs/round17-artwork-and-headers.md`.

## Coverlane web player — 2026-11-30

- [x] Inspect Spotify through Kimi and confirm Coverlane name, C logo and black/blue palette.
- [x] Write implementation and verification plan in docs/web-player-plan.md.
- [x] Build responsive player shell, catalog, creator links, search and recommendations.
- [x] Implement real authentication, selected-song signup gate and email recovery.
- [x] Configure Supabase listener data with owner-only access policies.
- [x] Implement persistent playback, queue, next/shuffle/repeat/seek/volume and muted video.
- [x] Implement liked songs, follows, playlists and editable listener profiles/settings.
- [x] Prepare Resend and verify email delivery with a confirmed sending domain.
- [x] Test access isolation, auth/playback flows, mobile/desktop layouts and existing links.
- [x] Pass lint/typechecks, build, verify in Kimi and deploy the existing Vercel website.

Web-player update: Google authentication is the preferred signup/login path. Its dedicated Coverlane client is in production, and a real Google callback restored the selected song on the live website.

Delivery: the production web player is live at https://coverlane.app with verified Google login, email confirmation/recovery, account-owned libraries and authenticated web playback. All 32 desktop/mobile browser checks and 72 server checks pass; production playback and account deletion were also verified. Search Console domain ownership was verified during the November 30 website SEO update; the separate Google consent-screen branding review remains pending. Details: `docs/web-player-verification.md`.

## Mobile library recovery and artist grid — 2026-11-30

- [x] Diagnose transient library/audio connection failures and check the existing hosted service and quotas.
- [x] Add bounded read/audio recovery, retain cached browsing, and reduce redundant catalog transfers and refreshes.
- [x] Display Your artists in three columns within the Home screen's vertical scroll.
- [x] Remove Nda Nanda (`nanda.adiputra_`) and Manasviii (`manasvi.plays_`) from ingestion, the app catalog and public creator links.
- [x] Pass 87 server/provider tests, 11 focused browser checks, the native queue harness, lint and typecheck.
- [x] Complete the EAS build, install in place, and verify on iPhone 16e.
- [x] Upload build 15 to TestFlight and verify its assignment to Coverlane Public Beta.

Details and evidence: `docs/round18-library-recovery.md`.

Delivery: Coverlane 1.0.0 (15) passed both physical iPhone checks and is installed on iPhone 16e. Apple processing is VALID, beta review APPROVED, and the build is IN_BETA_TESTING in Coverlane Public Beta. The existing invitation and review notes are unchanged.

## Onboarding, Home and personal playlists — 2026-11-30

- [x] Remove changing “Please wait” labels and the “Opening your account” interstitial; retain duplicate-tap protection and error recovery, and fade directly into Home.
- [x] Put Liked Songs first at the top left of Home, using square heart artwork.
- [x] Remove the large recommendation player; add square Trending Songs and Popular Playlists cards.
- [x] Show Popular Artists in three columns and retain the top-15-per-creator recommendation limit.
- [x] Remove automatic creator listings from Library, preserving Liked Songs and personal playlists, as explicitly confirmed.
- [x] Verify personal playlist creation, song addition/removal, liking, playback, renaming and persistence after a fresh login.
- [x] Build with EAS and pass the native iPhone 16e simulator flow, with laptop sound muted. The physical phone remains untouched after the user requested simulator-only checks.
- [x] Pass lint, typecheck, 106 automated checks, eight Home browser checks and onboarding transition/Reduce Motion checks.
- [x] Complete six Instagram imports and verify all saved tracks, media samples, creator links and top-15 recommendation limits against the live app and website catalogs.
- [ ] Finish Decembx after Instagram's HTTP 429 limit clears. Its 1,196 saved tracks are published and verified; one resume attempt is queued after a one-hour cooldown, with results in `.data/onboarding-loading/autoresume-result.json`.
- [ ] Finish @votientai91's TikTok catalog once TikTok permits access. Two verified remixes are now saved and published; further pages remain blocked by HTTP 403 (December 1 follow-up).

Details: `docs/mobile-home-and-personal-library.md` and `docs/onboarding-loading-and-new-creators.md`. The EAS simulator build is `2937b677-7d81-4a93-9a37-be78abf4f1c4`; screenshots and the passing native result are in `.data/home-library/`.


## Fresh Home and related playlist recommendations — 2026-12-01

- [x] Diagnose why TikTok @votientai91 had only one song; resume the permitted page and publish one more eligible remix with verified audio/video.
- [ ] Complete the remaining TikTok pages when normal access is restored. The account reports 558 videos; TikTok returned HTTP 403 after the initial page. Two tracks are published; the unexamined videos are not counted as rejected.
- [x] Refresh Trending Songs and Popular Playlists on cold launch and return from background, keeping tab navigation stable.
- [x] Preserve the top-15-per-creator Home pool and the 1,000-like import rule.
- [x] Recommend songs from different artists using the playlist's theme, saved songs and musical metadata.
- [x] Use related recommendations in both the playlist footer and Add Songs; exclude saved songs and retain full-catalog search.
- [x] Pass lint, typecheck, 114 automated checks and five real-account browser checks with laptop output muted.
- [x] Build the native iOS simulator app with EAS.
- [x] Pass native iPhone 16e simulator checks for fresh Home ordering, stable tabs, unchanged selected song, real muted playback and multi-artist recommendation/add flows.

Details: `docs/mobile-discovery-refresh.md`. EAS simulator build: `0c52d522-54eb-4b17-adfc-a3570296b911`.

## Personalized Home, playlist artwork and revised onboarding — 2026-12-01

- [x] Add a dedicated playlist cover editor: photo selection/cropping, cover-art design, preview/save, and restore automatic artwork.
- [x] Persist custom covers to the account and show them consistently in playlists, Home, Library, Profile and Save to Playlist.
- [x] Add playlist sharing and song ellipsis actions, with working Coverlane links and private libraries until explicitly shared.
- [x] Match the completed HTML account, notification, artist and cover-selection screens while preserving real authentication and validation.
- [x] Replace Home with To get you started mixes, then Your favorite covers tailored to saved selections, then every available artist in a three-column grid. Remove For your first listen (latest December 1 request).
- [x] Retain native Liquid Glass controls, personal playlist shortcuts, top-15 recommendation eligibility and fresh session ordering.
- [x] Test account isolation, cover persistence, sharing, personalization, onboarding and playback; run lint/typecheck and verify the native build.
- [x] Implement the now-complete first-playlist introduction, naming, song selection, saving, congratulations and playlist preview screens with a consistent fade (scope expanded by Matthew December 1).

## Playlist responsiveness and Home card refinements — 2026-12-01

- [x] Reproduce and measure the playlist opening delay; remove blocking recommendation work and unnecessary reveal delay.
- [x] Give all Home mix/theme cards the same square artwork, smooth title shading and solid blue bottom edge.
- [x] Restore a fixed-size random-song player above To get you started, Your favorite covers and Popular artists, using only each creator's top 15 eligible songs.
- [x] Make every Library tab press return to its list, including when a playlist is already open.
- [x] Verify navigation responsiveness, recommendations, random playback/next/seek, card geometry and native Liquid Glass; run lint/typecheck and build/install on iPhone 16e.

Evidence: `docs/mobile-home-responsiveness.md`; EAS build `da642770-6b2b-47cf-a186-dd9d974eb452`, installed in place. Final physical iPhone checks passed December 1 at 08:16 Pacific.

## Onboarding selection and motion refinements — 2026-12-01

- [x] Remove the welcome-screen OAuth spinner and verify new signups enter the birthday screen.
- [x] Start fresh/restarted onboarding without preselected artists or covers; retain legitimate interrupted progress.
- [x] Correct both two-line headings and make repeated artist/cover selection responsive.
- [x] Match all nine cover tiles to the current HTML, including Indie and Remixes.
- [x] Lengthen Great picks while retaining real save/error handling; compare consistent page fades to the available Spotify reference and HTML.
- [x] Run regression checks, visual comparison, lint/typecheck, EAS build and native verification.

Onboarding refinement delivered: EAS build `7b7f9c24-2efa-44b7-ba0b-fc4943758d7f` is installed in place on iPhone 16e. Native onboarding, completion and relaunch passed at 09:00 Pacific; the disposable QA account/app were removed. See `docs/onboarding-selection-refinement.md`.

## TestFlight delivery of the verified onboarding update — 2026-12-01

- [x] Package the phone-tested EAS artifact as version 1.0.0 (16), retaining identical JavaScript and artwork.
- [x] Renew App Store signing with Sign in with Apple and production notifications; verify the signature and compiled-binary identities.
- [x] Pass lint and TypeScript checks. EAS submission `990f80e9-2c34-4a0b-9f46-bae1a1c24b86` was cancelled before starting because its queue estimate reached approximately 64.7 minutes; send the identical signed archive through Apple's direct uploader instead.
- [x] Confirm Apple processing, assign the build to Coverlane Public Beta and verify external testing availability.
- [x] Verify App Store and beta review notes remain unchanged.

Delivered version 1.0.0 (16), Apple build ID `4af4d6a6-64c9-4431-937d-68962dc78167`: processing VALID, beta review APPROVED and external state IN_BETA_TESTING. Both existing tester groups contain the build. Public invite: https://testflight.apple.com/join/dhdDe69J . The App Store review build and review notes were retained. Evidence: `.data/onboarding-refinement/testflight/final-status.json`.

## Duration policy and device-region discovery — December 1

- [x] Enforce ≥20 seconds for existing catalog, future imports, public media and recommendations; keep ≥1,000 likes for other creators.
- [x] Import all available `_bloodydrums_` Reels ≥20 seconds, with no like minimum and views-only ranking; finish unsent outreach. All 242 playable Reels imported; two additional posts have no audio. (Supersedes the 14-track / 30-second batch.)
- [x] Use device country for default random-song repertoire (English regions, India, Korea and supported locales), with explicit preferences taking precedence.
- [x] Apply identical eligibility to local fallback and hosted ranking; do not infer language from nationality or caption script.
- [x] Test boundary durations, sync retries, existing catalogs, regional defaults and preference overrides; deploy backend and verify live.
- [ ] Sign and distribute the mobile update: the EAS simulator build passed, but EAS production signing credentials are not configured. Existing builds receive the filtered catalog; device-region detection and the views-specific mobile UI require the new binary.

Verified 4,600 public tracks across 34 creators, zero under 20 seconds; 505 short tracks excluded. All 727 Bloodydrums media assets verified. Tests: 185 Node checks, four browser checks, database rollback/integration checks, lint/typecheck, and native CA/IN/KR region checks. Evidence and release limitation: `docs/duration-region-policy.md`.

## Creator workflow batch — Bloodydrums, Chavennmina and Leisha — December 1

- [x] Reuse Bloodydrums' 242-track public profile and existing unsent Gmail draft; preserve views-only ranking.
- [x] Scan all 230 Chavennmina Reels and publish the 123 with verified ≥1,000 likes and ≥20-second audio; verify all 370 hosted media assets.
- [x] Scan all 37 Leisha Reels and publish the seven with verified ≥1,000 likes and ≥20-second audio; verify all 22 hosted media assets.
- [x] Confirm each creator appears exactly once in both mobile and website catalogs, with correct ordering and enabled sync registration.
- [x] Capture and inspect real Kimi profile/playlist previews, verify public collaboration addresses, and create/read back two personalized unsent Gmail drafts without duplicating Bloodydrums' draft.
- [x] Pass lint/typecheck and the final live catalog audit: 36 creators, 4,730 public tracks, zero below 20 seconds. No app rebuild required for these imports.

Private evidence: `.data/outreach/three-creator-live-audit-2026-12-01.json` and per-creator state/Gmail receipts. New imports used the connected public Instagram browser after the provider free-credit guard was reached; no paid upgrade or budget increase was made. Existing scheduled provider imports remain constrained by that credit guard.


## Song → Instagram Story flow (December 1)
- [x] Inspect the supplied recording and map preview/editor boundaries.
- [x] Build the branded song preview, themes, expand and smooth dismiss.
- [x] Wire Now Playing and song menus to one sharing route.
- [x] Implement upright video/audio export plus a separate movable song sticker; verify the native exporter on a real Reel.
- [x] Register Coverlane Meta App ID `1842997200311623` and save its iOS bundle/privacy configuration.
- [x] Verify the real Instagram editor on iPhone 16e; receive upright video, audio and a movable Coverlane sticker without publishing.
- [x] Verify copy link, Messages, WhatsApp/system sharing and cancellation; retain the selected theme and paused playback position.
- [x] Run regression checks, lint, typecheck, browser layout checks and iOS JavaScript export.
- [x] Compile locally with Xcode, sign version 1.0.0 (17), install in place and finish iPhone 16e tests (user requested local building after EAS quota was exhausted).

Story-sharing delivery: build 17 installed locally, with no Expo quota/paid upgrade. Physical-device checks passed for the real Instagram editor, native destinations, cancellation, themes, both entry points and playback preservation. See `docs/story-sharing.md`.

## Creator removals, weak-network playback and smooth menus — December 1

- [x] Remove Leisha (`_leishaa_m`), 古月放元 (`votientai91`), Zach Loizou (`thezachloizou`) and Harrison Saltzman (`harrison.saltzman`) from the live catalog and prevent sync from recreating them.
- [x] Measure Play-to-audio delay using the supplied recording and device checks; reduce startup requests and preserve playback through weak connections.
- [x] Keep the opening fade at its designed duration; restore cached account/library content without waiting for network refresh.
- [x] Make Liquid Glass menus slide up and follow downward drags smoothly, including gestures starting inside the menu body.
- [x] Test regressions, throttled/offline behavior, lint/typecheck, then build locally and verify on iPhone 16e.

Delivered local build 18 on iPhone 16e. Verified 198 automated checks, lint/typecheck, native throttled streaming, cached/offline/expired-session startup, and three real-device menu/playback checks. Four creator profile routes return 404 and sync entries are removed. See `docs/network-playback-and-menus.md`.

## Playlist recommendations and intermittent playback — December 1

- [x] Show “Add to this playlist” only while a personal playlist is empty.
- [x] Tailor onboarding recommendations to selected artists and cover preferences, with the top three eligible songs per selected artist.
- [x] Inspect the 19:31 recording, reproduce the frozen native clock with a rejected request, and fix recovery of a selected song staying at 0:00.
- [x] Run playback/recommendation regressions, lint/typecheck, build and verify on iPhone 16e.

Delivered build 19 in place on iPhone 16e. Verified 208 automated checks, lint/typecheck, muted native queue and weak-network/fault recovery tests, real mobile UI with a disposable account, and three physical-device playback checks. Artist-profile rows, repeated playlist selections, player reopening and pause/resume passed. Details: `docs/playlist-playback-reliability.md`.

## Short, consistent opening and progressive Home loading — December 1

- [x] Measure the 20:37 Spotify reference and reproduce Coverlane's extra opening delay with a repeatable timing check.
- [x] Replace the 1,970 ms sequence with one brief native animation; never extend it for network, accessibility lookups or JS stage callbacks.
- [x] Reveal Home with cached content or matching card placeholders, then update content/artwork in place.
- [x] Verify fresh/cached/offline launches, delayed responses, Reduce Motion and tab/resume behavior; run lint/typecheck and native release checks on iPhone 16e.

Delivered build 20 in place on iPhone 16e. The opening uses a single 600 ms native clock (400 ms logo, 200 ms reveal), compared with roughly 580 ms of logo visibility in the supplied reference. Passed 213 automated checks, lint/typecheck, five measured browser launch scenarios, offline/expired-session recovery checks, three physical cold launches and foreground/tab-resume checks. Details: `docs/opening-timing.md`.

## Video follows the next song; full Library catalog — December 1

- [x] Inspect the recording and reproduce the canonical-identity mutation and stuck video selection in regression tests.
- [x] Fix prepared audio URLs mutating canonical song identity; prevent a pending selection from pinning the previous cover.
- [x] Keep personal playlists first, add a divider, then show all live creator playlists in Library list/grid views.
- [x] Verify Next, Previous, automatic advancement, delayed status and prepared URL recovery; run lint/typecheck.
- [x] Build locally, install in place and verify video changes and Library layout on iPhone 16e.

Delivered local build 21 in place on iPhone 16e. Passed 220 automated tests, native queue/weak-network checks, lint/typecheck, and physical checks for three successive Next presses, natural automatic advancement, expanded player, foreground return and the Library list/grid divider. See `docs/video-next-and-library.md`.

## Mac mini creator-workflow handoff — December 3

- [x] Document workstation setup, creator import/upload, live verification, owner access, shared credit limits and unsent Gmail drafting in `docs/mac-mini-outreach.md`; provide an exact Codex prompt.
- [x] Move reusable browser discovery, audit validation, bounded media processing and disk-budget helpers into versioned source; add profile-only staging and a read-only setup doctor.
- [x] Preserve existing private import history, cancellations, evidence and draft receipts in a separate owner-only migration archive; keep credentials and launch/contact records out of the public repository.
- [x] Verify 272 passing automated tests (one skipped), 16 outreach checks, lint/typecheck, all seven existing complete browser audits, and authenticated read-only access to the existing 66-creator catalog.
- [x] Scan staged source for secrets; review only exact public Supabase anon/config values and keep default secret detection enabled.
- [ ] Clone on the Mac mini, restore the private archive, reconnect Chrome/Kimi and Gmail, and run the live doctor before the next creator.

No new provider import, email mutation, creator-access grant, scheduler deployment or mobile build was started for this handoff. Existing production sync remains independent of the workstation.
