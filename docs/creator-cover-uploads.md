Creator cover uploads
====================

Creators can open Upload cover from Create or Manage songs, choose a phone video,
enter a title/original artist, select and crop cover art, then publish. Your uploads
shows transfer progress, processing, retry/cancel controls and Share to Instagram
Story. A ready notice appears elsewhere in the signed-in app. Story sharing fetches
the new song directly if the library cache has not refreshed yet.

Limits: 50 MiB video, 10 MiB JPEG/PNG/WebP artwork, 10-minute duration, up to 4K input,
two unfinished uploads and ten submissions per verified account per 24 hours.
The creator confirms permission to distribute the recording and underlying music;
this acknowledgement does not grant music rights or replace licensing.

Transfers use authenticated TUS in 6 MiB chunks. Private staged copies and upload
URLs survive navigation/relaunch. Keep the app open while transferring; if iOS
suspends it, resume from Your uploads. After transfer completes, all processing
is independent of the phone and the Mac.

The service-only upload queue validates canonical creator ownership and both
immutable source objects. A private FFmpeg worker shares the existing media
runner/color extraction, copies compatible H264 streams, otherwise transcodes to
H264/SDR, extracts AAC and sanitizes the selected artwork. It publishes only after
all three output objects exist. Leases, retries and atomic publication prevent
duplicate songs. Imported Instagram Reels keep their existing engagement policy.
Uploaded songs carry server-minted provenance and never require Instagram likes.

Matthew authorized push activation on December 8. Apple push key `CBX8JXLA9B`
is linked to Expo project `ab06d0a6-db43-4781-9d05-8381c6a93606`; the backend flag
`COVERLANE_UPLOAD_PUSH_ENABLED=true` is active. The first upload requests permission
in context. Use `node scripts/deploy-cover-uploads.mjs push --enable` or `--disable`
to change activation; later gateway deployments preserve the saved setting.
No EAS build is required to use Expo's notification transport. Push tickets and
receipts are tracked; foreground OS banners are suppressed in favor of the app
notice. Delivery is at least once and is not guaranteed by the OS. The uploads
list remains the durable source of status when permission is denied or push fails.

Deployment
----------

`scripts/deploy-cover-uploads.mjs` has separate database, worker, gateway, push, cron and
status modes. After `database`, apply `database --limits`, `database --privileges`
and `database --cleanup` in order before deploying the gateway. These cap storage,
allow the service-only RPCs to validate accounts, and preserve deferred deletion
work when an account or profile is removed.
Only the listed worker source files enter the private Actor build. Secrets remain
in ignored private files/provider secret environment variables. The upload worker
uses its own Apify token; the existing Instagram account/schedule stays unchanged.
The narrow recovery cron checks for pending uploads, delivers notifications when
enabled, checks receipts and removes source files after successful processing.
It starts no paid worker while the queue is empty. Failed inputs remain available
for seven days; incomplete transfers expire after 24 hours. Deleted jobs leave a
private cleanup record for their source files and unpublished outputs. Deletion
waits three hours so issued upload URLs and in-flight workers cannot recreate
objects after cleanup. Published media follows the creator catalog deletion flow.

On December 8 the private worker was deployed to the newly authorized Apify
account `bluurly`, Actor `WDaaPzQmAm8jVINL7`. Its dedicated API token expires on
March 9, 2027; rotate the private credential and backend secret before then.

The worker handles one cover per run, 1 GiB memory, 20-minute runtime limit.
The dispatcher pauses new runs when recorded monthly account usage reaches
$9.70, below the configured $10 usage limit. The Free plan includes $5 monthly
credits, not $10; work can stop when those credits run out. The usage limit does
not create additional free credit. Revisit the dispatch threshold when the plan
changes. Provider billing can lag. Do not treat `maxTotalChargeUsd` as a compute-cost
cap for a private Actor. No plan or account spending-limit changes are automated.

Verification
------------

- `node --test server/tests/cover-upload*.test.mjs` exercises real FFmpeg outputs,
  invalid/silent inputs, the hosted-worker transport, resumable transfer recovery,
  authorization and publication visibility.
- `node scripts/test-cover-uploads-db.mjs --deployed` runs rollback-only checks for
  creator isolation, immutable staging, stale leases, idempotent publication,
  revocation, media eligibility, import preservation and notification isolation.
- `node scripts/verify-cover-upload-ui.mjs` renders the real screens/provider with
  isolated service fixtures. Screenshots and results: `.data/cover-uploads-dec8/`.
- Run `npm run lint` and `npm run typecheck` before release.

The December 8 live test passed through authenticated private TUS storage, the
deployed FFmpeg worker and atomic catalog publication, with one track containing
all three media files. Ready-history acknowledgement passed and push remained
disabled. The two-second synthetic clip completed the test in 16 seconds; this is
not a processing-time guarantee for real videos. The QA account, profile and
media were removed. Evidence: `.data/cover-uploads-dec8/live-verification.json`.

The subsequent December 8 iPhone check used an isolated private QA creator and a
30-second, 11.3 MiB HEVC video. Real Photos selection, artwork cropping, a paused
transfer at 53%, resumed TUS upload, hosted processing and publication passed.
The production push service delivered the requested notification to Matty16E;
its receipt was successful, and tapping it opened the correct uploaded song in
the native Story preview. Native video Story export reached the Instagram link
prompt. No Story was posted. Focus settings can delay the visible alert.

Device testing caught an APNs token-registration feedback loop that exhausted the
upload API rate limit. Token-rotation callbacks now reuse the supplied native
token; they do not request another APNs token. The focused regression test
`server/tests/cover-notification-registration.test.mjs` exercises initial
registration, rotation, unsubscribe, denied permission and disabled push. All
ten focused tests, lint and typecheck passed after the fix.

Device evidence is in `.data/testflight-uploads-dec8/`. Release status is tracked
in [TestFlight delivery](app-store/TESTFLIGHT.md). The QA wrapper substitutes
authentication/navigation and private media references while exercising the real
upload, notification, Photos and Story implementations.
