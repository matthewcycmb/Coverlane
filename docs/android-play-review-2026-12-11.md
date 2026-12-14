# Google Play review submission — December 11, 2026

Coverlane **1.0.0 (1)** was submitted to Google Play for **Closed testing – Alpha**
review. Submission activity records **submission 1**, **December 11, 2026,
8:05 AM** (the console's displayed local time), status **In review**.

- Package: `com.songify.prototype`.
- Developer account: `6512066277821805137`; app: `4972674506492881667`.
- Closed-testing track: `4701111814393097566`; release: `1`.
- Release name: `1.0.0 (1) - Android closed test`.
- [Publishing overview](https://play.google.com/console/u/0/developers/6512066277821805137/app/4972674506492881667/publishing).
- [Submission activity](https://play.google.com/console/u/0/developers/6512066277821805137/app/4972674506492881667/publishing/submission-activity).
- **Managed publishing is on.** No public production rollout or tester enrollment
  was performed. The prior internal-testing draft was preserved.

## Submitted configuration

Google accepted 13 queued changes covering the Alpha release, restricted-track
country availability, English (US) store listing, app category and declarations.
The country scope matches Matthew's documented worldwide preference: 177
countries/regions plus Rest of World, restricted to the closed track's testers.

The listing uses the existing Coverlane logo, a feature graphic laid out from
existing branding, and four real Android screenshots captured during December 9
native verification. The screenshots were placed into 1080×1920 listing layouts;
their app UI was not recreated. These are locally rendered graphics rather than
generative image edits. The description explicitly mentions streamed audio/video
performances, including creator performances originally shared on Instagram.

Saved declarations include Music & Audio, no ads, no advertising-ID use, no
government/financial/health features, ages 13–15 / 16–17 / 18+, and the existing
privacy/deletion URLs. IARC generated ESRB Teen and regional ratings from the
existing content disclosures; the questionnaire does not claim full user blocking.

Data safety discloses 12 collected types: name, email, user IDs, other personal
information, photos, videos, voice/sound recordings, music files, diagnostics,
app interactions, other user-generated content, and device/other IDs. Upload and
profile media are optional; no advertising purpose is declared. Processing by
service providers and user-initiated sharing use Google's sharing exceptions.
The final expanded Play preview was inspected after saving and reloading.

## Review access

With Matthew's explicit approval, a dedicated, confirmed email/password account
was supplied in Google's private Sign in details form. It has listener access
and one private `reviewOnly` creator named **Coverlane Review**, with no admin
access. Backend login, completed onboarding, scoped creator access, and public
creator-route 404 were verified. Native login on the TCL also reached Home.

Keep this account available throughout review. Its credentials and identifiers
remain in ignored, mode-600 files under `.data/play-review-dec11/`; do not copy
them into Git or public documentation. The review instructions explain listener
and creator navigation, notifications, and Instagram's separate sign-in.

The TCL subsequently switched to another session's Konvo preview. Coverlane
device work stopped; the listing uses the existing verified captures. The review
account may remain signed into Coverlane on that TCL. No Konvo package, app data,
device accounts, or shared build tools were changed.

## Verification and evidence

- `npm run lint` — passed December 11.
- `npm run typecheck` — passed December 11.
- Relevant source, config, plugins and native modules still match the source
  hashes recorded for the December 9 binary. No rebuild or EAS build/submission.
- The signed APK's permission dump confirms no `AD_ID` or advertising-services
  permission. This resolved Google's only blocking pre-review declaration issue.
- Release validation had no blocking errors. Its sole warning was no assigned
  testers; Matthew explicitly retained responsibility for that setup.
- Google's quick checks cleared. The final Publishing overview explicitly said
  **“Your changes are now in review.”** Submission activity independently showed
  **In review**. This is submission acceptance, not approval or a claim that
  human review has finished.
- Private snapshots, submission images, data-safety CSV preparation, listing
  assets, and command logs are under `.data/play-review-dec11/`.
- The full existing working tree was preserved. No reset, clean, stash, checkout,
  commit, paid service, public website deployment or iOS change was performed.

The installable APK remains `.data/android-release/Coverlane.apk`; the submitted
AAB remains `.data/android-release/Coverlane.aab`. Their hashes and native
verification limits are in [December 9 verification](android-verification-2026-12-09.md).

## After review

1. Address any Google reviewer requests and keep the private review login working.
2. Matthew assigns closed-test participants. Managed publishing holds approved
   changes until an explicit release action; the current submission does not
   enroll or notify testers.
3. Complete Google's account requirement of at least 12 opted-in closed testers
   continuously for 14 days, then apply for production access. Production review
   and public rollout remain separate future actions.
4. Preserve the existing content/source-rights issue register. Creator permission
   alone does not independently establish composition or source-platform rights;
   submitting for review does not resolve those issues.
5. HTTPS App Links still require the prepared website association deployment.
   Full Google OAuth sign-in and signed-in Instagram posting retain the native
   verification limitations recorded December 9.
