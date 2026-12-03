# Catalog duration, view ranking and regional discovery

Matthew's latest December 1 instruction supersedes the earlier 25-second global
minimum and the 30-second Bloodydrums batch: all public tracks must have at least
**20 seconds of measured audio**, inclusive. Missing, invalid and shorter
durations cannot publish. The existing catalog is filtered too; stored source
media and listener-owned playlists are retained.

Only `_bloodydrums_` bypasses the 1,000-like minimum. All available public Reels
with audio meeting the duration rule are imported, and his songs are ordered by
verified Instagram view/play counts. Hidden likes are not treated as views.
Every other creator retains the 1,000-like minimum and likes ordering. The
canonical profile identity controls this exception, not a client-supplied flag.

The shared policy is used by mobile lists and caches, public catalogs and media,
creator publication and playlists, discovery, outreach verification, onboarding,
listening-event validation and analysis jobs. Cloud extraction measures audio
before upload. A `duration_excluded` candidate is retained with its measured
duration and is not retried as a network failure or restored by a later scan.

## Regional random-song defaults

Expo Localization reads the phone's system **Region** and language. This is not
GPS, nationality, or the App Store country where an app was downloaded. English
regions default to English repertoire; India defaults to Indian language/scenes;
Korea defaults to Korean repertoire even when the phone's UI is English. Other
supported regions/languages have corresponding defaults.

Explicit Music preferences override this default. Both mobile fallback and the
hosted recommendation service use the same filter, before selecting from each
creator's top 15 eligible recordings. Ordinary playlist search stays global.

Recording language comes from reviewed/audio labels when available, then explicit
music labels and a conservative original-work title dictionary. A creator's name,
location, or a caption's script is never language evidence. Instrumental covers
of recognized English hits can qualify as English repertoire. Ambiguous titles,
unclassified music and uncertain mashups remain searchable but are excluded from
the default regional random queue. This reduces the initial pool; classification
is not a guarantee that every recording's vocal language has been identified.

`expo-localization` adds native code. The backend catalog changes are immediate
after refresh, but device-region detection requires a new mobile binary.

## Verification and operations

- `npm test`, `npm run typecheck`, `npm run lint`.
- `node scripts/apply-catalog-policy.mjs --check` validates duration/sync behavior
  against the applied database in a rolled-back transaction.
- `node scripts/apply-catalog-policy.mjs --check 20261203061000` validates analysis,
  listening-history and first-playlist integration without retaining QA fixtures.
- `node scripts/verify-duration-region.mjs` checks the deployed catalog and CA,
  US, IN and KR recommendations with a disposable account, removed afterward.
- The website's hydration, server-rendered profile, sorting labels and counts
  preserve Bloodydrums' views policy. Browser tests run with audio muted.

Initial public audit: 4,358 tracks across 33 creators, no sub-20-second recordings;
505 formerly visible short tracks excluded. A removed short audio URL returned
404; an eligible audio range returned 206. Evidence lives under
`.data/verification/` and deployment/check logs under `/tmp/coverlane-*`.

Final live audit after Bloodydrums publication: **4,600 tracks / 34 creators**,
zero tracks below 20 seconds. Bloodydrums has 242 playable Reels, every recorded
view count verified against Instagram, ranked descending; the other two of 244
public posts have no audio. All 727 hosted media assets passed verification. His
live profile is https://coverlane.app/artist/_bloodydrums_/ . The fresh public bio
confirmed bldrums.business@gmail.com. Gmail draft `r2079706928930069456` was read
back with the approved personalized text and both real previews; it remains
unsent. Private receipts are under `.data/outreach/_bloodydrums_/`.

Verification passed: 185 Node tests, four desktop browser checks, database
duration/sync and onboarding/listening/analysis rollback tests, mobile lint and
typecheck, website typecheck/build and muted Kimi visual checks. The live service
returned 56 eligible CA/US suggestions, 24 IN and three KR; all stayed inside the
regional and top-15 pools. Explicit Korean preferences overrode Canada. A real
disposable account could save and record listening for Bloodydrums songs below
1,000 likes. That account was deleted after verification.

EAS simulator build `c5457a49-fa96-4bef-aaa4-e8f186353211` finished successfully.
An isolated clone of that binary passed native random-card checks with system
Regions CA, IN and KR (English device UI), showing respectively Rewrite the stars,
CHAHUN MAIN YA NA and Spring Snow - 10cm. No playback was started. The QA account
was deleted; the physical phone and existing app accounts were untouched.
Native results: `.data/verification/region-native.xcresult`; screenshots:
`.data/verification/region-native-screens/`.

The latest website deployment is `8aNiVFKnknfAd2quXPubaDL1wMgk`, aliased to
coverlane.app. The five policy-aware Edge Functions and the cloud worker build
`3SI3OnAfBg6YGUIrD` were deployed successfully. The existing provider free-credit
guard still pauses automatic provider work while monthly usage exceeds its
ceiling; this browser-based import did not raise that budget or require a paid
upgrade.

**Distribution pending:** production EAS signing is not configured, so the
production attempt stopped before building/uploading (log
`/tmp/coverlane-duration-eas-build.log`). No new TestFlight release was submitted.
The catalog filtering and website views ranking are live now. Older mobile
binaries may still label/sort engagement as likes; the new mobile binary includes
the views-specific controls as well as native device-region detection.

SDK reference: https://docs.expo.dev/versions/v58.0.0/sdk/localization/ .
