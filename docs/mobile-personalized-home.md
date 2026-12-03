# Personalized Home, full onboarding and playlist artwork

Implemented December 1, 2026 from the completed `prototypes/coverlane-onboarding.html` and Matthew's follow-up Home layout change.

The later [Home responsiveness update](mobile-home-responsiveness.md) restores the random-song card, renames Your artists to Popular artists, standardizes square mix artwork, and changes Library tab presses to return to the Library list.

## Behavior

- The completed account, notification, artist and cover-selection pages lead into first-playlist introduction, naming, song selection, real saving, congratulations and playlist preview. Page navigation uses a consistent 260 ms native fade; Reduce Motion disables it. Existing Google, Apple, email verification and password recovery remain connected to Supabase.
- Three or more songs are required for the first playlist. Choices persist during onboarding. The server validates public catalog eligibility and creates the playlist idempotently, so retries and resuming the completion screen do not create duplicates. Completion uses the prepared playlist instead of adding a second automatic mix.
- Home keeps Liked Songs first, followed by personal shortcuts. Its main sections are **To get you started**, **Your favorite covers**, and **Your artists**. Mixes and cover shelves use saved preferences; the artist section shows every eligible public creator, three per row. The former **For your first listen** Home section is removed. The same recommendation helper still supplies onboarding song choices.
- Home mixes preserve the 1,000-like eligibility rule and top fifteen tracks per creator. App sessions refresh track order; switching tabs keeps it stable. Removed creators are excluded. Cover themes use available musical metadata and do not pad unmatched categories with unrelated tracks.
- Personal playlists have a dedicated cover editor with square photo selection/cropping, a small color/symbol/title designer, explicit save, cancellation and restoring automatic artwork. Covers persist in the account and appear in Home, Library, the playlist, Profile and Save to Playlist. Liked Songs retains its square heart.
- Playlist and song ellipsis actions use canonical Coverlane share links. Personal playlists remain private until Share is pressed. **Stop sharing** revokes the token link and prevents new anonymous cover URL signing. Already signed cover URLs expire normally.

## Backend and link delivery

- Applied `20261203010000_playlist_covers_sharing.sql` and `20261203020000_first_playlist_onboarding.sql` to the existing Supabase project.
- Uploaded photos stay in the private `coverlane-listeners` bucket, bounded to 2 MB and owner-prefixed paths. Policies reject other users' playlist edits, private image access, cross-account cover reuse and sharing attempts.
- The receiving `/shared/:token` page is deployed at `https://coverlane.app`. It uses the existing web playback account gate. Deployment: `coverlane-ny273k3fy-matthewcycmbs-projects.vercel.app`.

## Verification

- 118 automated tests passed, including personalization, removed/legacy preferences, top-fifteen eligibility and cover-data validation.
- Mobile and website TypeScript checks and lint passed; the website and mobile release preview built successfully.
- Six real-account mobile browser flows passed: full onboarding with muted preview and resume, exactly one first playlist, designed artwork persistence, photo upload/persistence, playlist sharing/revocation, and song sharing. The final Home check verifies every available artist, three columns, shelf order and removal of the bottom song section.
- Four live account/database checks passed for onboarding validation/idempotency, custom covers, cross-account isolation and sharing privacy.
- Three deployed website checks passed: anonymous shared playlist/image rendering, playback account gate and revoked-link behavior.
- The initial EAS build `d8275830-e4a7-4edb-94ce-4485d9f98103` passed a physical iPhone 16e test covering Home, cover design/save, native photo picker, menu transitions and deletion of the temporary test playlist. The signed-in user's existing playlists were preserved.
- Final Home follow-up EAS build `02a5b7b4-a0d5-40d9-9041-1827ccf1edb0` is signed, verified and installed in place on iPhone 16e. The final physical Home layout test passed, including section order, removal of the old song section, three-column artist geometry and Library/Home navigation. The isolated native onboarding test also passed: a real email account completed artist/style selection, created exactly one playlist with three chosen songs, entered Home and retained its session/playlist after relaunch. Native screenshots confirm Liquid Glass remains visible after the entry fade. Artifacts, screenshots and results are under `.data/personalized-home/`; final native results are `native-final-home-usb.xcresult`, `native-onboarding-usb.xcresult` and `native-onboarding-result.json`.

Tests use temporary accounts that are deleted afterward. Laptop audio remains muted. The iPhone QA copy has a separate bundle/keychain identity and no competing URL schemes; it is removed after testing so the owner's signed-in app stays intact.

Final phone verification completed December 1 at 07:46 Pacific. Initial test interruptions came from Xcode animation-idle/connection timeouts and two harness expectations (the iOS password sheet and cursor placement); the corrected harness passed against the same final app binary. No test-only code was added to the shipped app. Provider account approval was not repeated; the live native journey used a temporary verified email account.

## Personalized ranking update — December 1, 2026

The shared engine in `supabase/functions/_shared/recommendation-engine.ts` now powers Home discovery, ordering within cover/artist mixes, onboarding's first-playlist suggestions, and related songs for personal playlists. The public artist list and normal artist-playlist like ordering are unchanged. Home remains restricted to each artist's top 15 eligible tracks; normal playlist suggestions use the full eligible catalog. Eligibility still requires audio, published status and at least 1,000 verified likes.

Initial ranking weights are 40% log-scaled Reel popularity, 35% taste similarity, 15% playlist/recent-session context, and 10% freshness/discovery. These are starting weights, not measured optimal parameters. Genre/style preferences and musical features of selected artists seed a new listener's taste. Saves, likes, follows, qualified listening and intentional skips refine it. Context from the playlist being filled takes precedence over unrelated general interests. Creator diversity and a discovery slot approximately every seventh position prevent a single creator or global viral track from occupying every recommendation. Language/scene choices are preferences: a sparse catalog is allowed to broaden after matching recordings are exhausted.

`ListeningTracker` measures real progress intervals. Play taps, seeks, muted previews and buffering do not manufacture listening. Full-listen feedback requires at least 80% unique coverage; autoplay is weaker than manual listening. A buffering interruption is not a dislike. Events are idempotent per playback and capped at three learning contributions per recording/day. Listening history decays over 30 days; recent taste has a six-hour decay. Immediate repeats and repeated early intentional skips receive penalties.

Account-scoped outboxes persist through offline use. Each flush captures its original access token, so rapid account switching cannot move pending events into another account. Database RLS restricts history and taste reads to their owner; mutations use validated RPCs. Reset writes a server cutoff that rejects delayed pre-reset events. Opt-out disables both collection and historical learning while retaining explicit choices. Account deletion cascades. A daily database job removes events older than 90 days, including inactive users. Settings exposes language/scene choices, learning opt-out, reset and the retention explanation.

The `recommendations` Edge Function authenticates every request, uses the verified account ID, applies the same public-catalog visibility filters as the app, rate limits requests, and returns only song references/reasons. Ranking runs locally from a shared, incrementally prepared catalog while the service is unavailable. Whole-catalog feature extraction is scheduled in small chunks rather than during navigation or rendering. Remote policy changes and new catalog imports do not need subsequent app builds; adopting this client integration initially does.

### Music labels and audio analysis

The catalog audit contained 29 creators / 4,624 eligible recordings / 421 Home candidates. Only 73 recordings had explicit language/scene hints. Caption script, creator name and nationality are never treated as singing-language evidence. Metadata labels distinguish original-song language, singing language, scene, instrument, genre, style and mood; uncertainty stays unknown. The labels' confidence thresholds are conservative heuristics, not calibrated probabilities. Developer corrections are available through `node scripts/music-labels.mjs labels.json` and must describe the recording itself.

New eligible audio automatically enters `cl_music_profiles`. A private scheduled cloud worker uses the pinned Apache-2.0 [LAION CLAP checkpoint](https://huggingface.co/laion/clap-htsat-unfused) through [Transformers](https://huggingface.co/docs/transformers/model_doc/clap). It reads two bounded ten-second segments, computes a normalized 512-dimensional music embedding, deletes temporary media, and never receives listener histories. Claims expire; retries are bounded; stale leases cannot overwrite replaced or removed audio. Eight real catalog recordings passed the initial pipeline check. These embeddings remain **shadow-only** (`audioEnabled` defaults false). CLAP similarity is not a language detector and is not presented as a confidence percentage.

The worker runs at 04:41 UTC, at most eight recordings/run, with a $0.05 run cap and a $4.00 total monthly-usage guard inside the existing free Apify allowance. This deliberately makes backfill slow; it does not classify the entire catalog overnight. No paid upgrade was made. Caption-based ranking covers the catalog immediately while analysis progresses. Language recognition from singing and collaborative filtering are not enabled in this release.

Before enabling audio contribution, review a representative held-out set spanning acoustic/electric covers, remixes, multilingual vocals and instrumentals; measure cross-creator retrieval relevance and false language assignments against the metadata-only baseline. The current automated relevance tests do not establish subjective recommendation accuracy or a “99%” quality claim. Production evaluation should compare completion, saves per impression, early skips, repeat exposure and creator diversity across consenting release cohorts. No unvalidated recommendation experiment or additional third-party listener analytics is activated here.

### Verification and operations

- 171 server/ranking/playback regression tests, TypeScript and lint pass.
- Transactional database tests verify RLS, deduplication, out-of-order events, reset, opt-out, deletion, lease exclusion and stale-analysis rejection; fixtures are rolled back.
- Isolated live account tests verify recommendation serving, hidden songs, event/reset behavior, preference sync, the optional onboarding screen and Home. Temporary accounts are deleted, and laptop audio is muted.
- The mobile build archive includes the two shared TypeScript modules and excludes private data, environment secrets and service code.
- Local Expo development can load `.env.local` into its virtual environment module even with the CLI environment set. Release verification uses an isolated EAS archive with no local environment file and the hosted HTTPS backend.
- The cloud worker is private, scheduled and budget guarded. Its deployment IDs are stored under `.data/private/coverlane-music-deployment.json`; `node scripts/deploy-music-analysis.mjs status` shows bounded operational status. Metadata/import availability does not depend on worker success.
- Release signing follows the existing EAS `phone-verification` cloud compile plus locally held Apple distribution identity/profile. EAS's standard production profile currently lacks complete remote signing credentials; private signing keys were not exported to work around that.

Evidence for this update is under `.data/recommendations/`. Build/phone/TestFlight status must be checked separately; successful source tests are not a claim that a build was installed or submitted.

Final delivery: EAS build `95fc68f6-9b41-4157-a2d2-8d2ad621623c` finished, and the locally signed **1.0.0 (17)** distribution package passed deep signature and entitlement checks. The custom unsigned build retains the source plist number until packaging assigns the reserved EAS release number before signing. The final iOS Hermes export and packaged bundle contain the new recommendation integration and the hosted API, with no obsolete LAN endpoint. Eight live-account checks now also include offline preference persistence/reconnect. No new TestFlight upload, App Review submission, or physical-phone installation was performed in this implementation turn. See `.data/recommendations/release-verification.json` and `package-verification.json`.
