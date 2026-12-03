# Coverlane web player verification — 2026-11-30

Live: https://coverlane.app

Production deployment: `dpl_9NLdEybSGXQEAkkaywjxHZjuSCSm` (`coverlane-ivns4kh67-matthewcycmbs-projects.vercel.app`). The apex domain serves the player; `www.coverlane.app` and the old `songify-profile.vercel.app` links redirect to it while preserving paths and track queries. All 17 creators and 2,441 eligible songs use the hosted catalog. Removed DJ Natron returns 404. Sitemap, authentication, profile, playlist and policy routes were checked on production.

## Authentication

- Created a dedicated Google Cloud project/client for Coverlane; configured Supabase's Google provider, basic identity scopes, PKCE, exact callback URLs, and an External/In production audience.
- Kimi verified an actual Google account chooser and consent flow on both local preview and production. Production returned to the selected song, consumed the pending selection, and displayed the authenticated listener account. No separate Coverlane password is required for Google users.
- Google currently displays the Supabase authentication hostname on its consent screen. Coverlane branding verification reported that homepage ownership must first be verified in Google Search Console; a `coverlane.app` property was started but ownership verification was not completed. Google's screen asks to wait 24 hours after ownership verification before retrying branding. This does not block the tested public Google sign-in.
- Resend's `coverlane.app` domain is verified. Supabase SMTP uses `smtp.resend.com:587`, sender `Coverlane <accounts@coverlane.app>`. Email confirmation stays enabled. Port 465 was replaced after timeouts during delivery testing.
- A disposable owner-address alias received confirmation and recovery emails (Resend delivered status). Both links completed their PKCE callbacks. The replacement password successfully signed in.
- Google and SMTP secrets remain in private local storage and provider settings. A scan of all 13 textual production build files found no service-role key, Google client secret, or SMTP credential.

## Automated checks

- Root Expo lint and TypeScript: passed.
- Standalone website ESLint and strict TypeScript: passed.
- Server suite: **72 passed**.
- Complete website browser suite: **32 passed**, Chrome desktop 1440×1000 and mobile 390×844; also includes 320px layout checks.
- After the Google privacy text update, all **10 policy/report browser checks passed** again and the production bundle was rebuilt.
- Live two-account verification passed: owner-only reads, spoofed ownership rejection, update/delete isolation, atomic playlist membership, aggregate-library RLS, private photo ownership, anonymous stream denial, verified-user streaming and HTTP 206 audio range requests.
- Production browser checks passed at desktop and mobile sizes: real login, actual muted audio progress, next song, audio surviving search navigation, library routes, no horizontal overflow and no uncaught JavaScript errors. The initial mobile catalog request failed to load in the test window; the instrumented retry returned 200 and the complete flow passed. Earlier live-service checks also encountered transient catalog/authentication timeouts; these are not evidence of guaranteed network availability.

The profile test exposed an ambiguous accessible name when a textarea already contained a bio; the field now has an explicit label. Editing profile/theme is disabled until the private profile is loaded. The listener library now uses one SECURITY INVOKER RPC instead of six competing REST reads.

## Visual and cleanup checks

- Kimi captures inspected: selected-cover account gate, blue primary button, no app-download option, authenticated desktop shell, library sidebar and persistent transport.
- All six visible recommendation covers loaded their prepared 600px images on production.
- Browser playback tests force media mute; laptop output was additionally muted during real OAuth callback checks. No music was played aloud.
- All three disposable accounts were deleted through the real web account-deletion endpoint. Auth-user and profile removal were verified. The real Matthew Google account was retained.

## Practical limits

The native prototype's local listener data is separate from the new authenticated web library. Browsers may require pressing Play once after an external OAuth redirect; the chosen song is retained. Public website bootstrap data omits audio/video URLs; the web streaming function validates the listener and publication state. The existing native API and creator administration remain separate. Google consent-screen branding ownership verification is the remaining provider setup item; Google authentication itself is live and verified.

## Website shelves and typography — 2026-11-30

Production: `dpl_7NYpHwJhmKXbcZV8iM6kcGtLKd5R` (`coverlane-bwesfmlv3-matthewcycmbs-projects.vercel.app`), aliased to https://coverlane.app.

- Renamed the Home shelves to **Trending Songs**, **Popular Artists**, and **Most loved playlists**.
- The live catalog had no published custom creator playlists. The new shelf therefore contains public **Best of** artist collections, each using only that artist's top 15 eligible songs. Collections rank by the sum of those song likes and open at `/playlist/artist/<username>`. The Playlists filter shows all collections. Listener-created playlists remain private and existing creator URLs remain intact.
- Replaced the website's Inter/system-font mix with self-hosted **DM Sans** variable fonts throughout the player, account forms, dialogs, static policy/support pages, error pages, and retained templates. DM Sans is an open-source visual alternative, not Spotify's proprietary Spotify Mix. Normal/italic and Latin/Latin Extended files and the SIL Open Font License are included.
- No mobile source, native builds, review notes, Supabase functions, migrations, or shared backend data were changed by this website task. The live catalog changed independently during the session; the final public check returned 15 artists and 2,287 eligible songs.

Verification for this update:

- Website ESLint, strict TypeScript, and production build: passed.
- Server suite: **87 passed**. Its initial sandbox run could not bind test HTTP ports; the loopback-enabled rerun passed.
- Website browser suite: **30 passed, 6 skipped** across desktop/mobile. The six skipped authenticated cases require the deleted disposable QA accounts; they are not passes. New coverage checks ranked top-15 playlists, reloadable routes, the selected-artwork playback gate, and font consistency across player/forms/dialogs/policies/errors.
- Website browser artifacts now use `website/test-results/`, preventing the separate mobile test run from deleting their output. Test discovery still lists all 36 cases.
- Final production checks at 320, 390 and 1440px: public playlist browsing, 15-song detail pages, signup gating, no download control, local font loading, policy typography, zero horizontal overflow and no uncaught JavaScript errors passed.
- Kimi inspected live and local desktop (1440px) and narrow mobile (506px) layouts, including the playlist shelf and detail page. The existing signed-in session was retained. Selected-song state survived search navigation, but the silent playback probe encountered Chrome's user-gesture restriction; actual audio progression/automatic next were **not reverified** in this session.
- Laptop output and playback probes were muted; QA media was paused afterward. New artwork checks compare inside the browser so signed image URLs do not enter assertion output. A scan of 18 production build text files found no service-role, Google-secret or Resend-secret patterns.
- The broader root lint/typecheck runs encountered concurrent mobile-code errors (`react-hooks/refs` in `src/lib/player.tsx`, timer types in `src/lib/librarySync.ts` and `src/lib/playbackRecovery.ts`). Those files were left to the mobile session. These results do not negate the passing standalone website checks.

Google consent-screen domain ownership/branding verification remains outstanding. This update did not change OAuth, Resend, account storage, streaming authorization or the persistent playback engine.

## Player controls and mobile Home spacing — 2026-11-30

Production: `dpl_9q9gxhnYDZEB7dsZjvgRikZSkVpJ` (`coverlane-7qks6psxb-matthewcycmbs-projects.vercel.app`), aliased to https://coverlane.app.

- Updated the existing music controls to match the supplied Spotify styling reference: filled skip/pause glyphs, a compact white desktop Play button, gray utility icons, black player background, thin rounded sliders, and Coverlane-blue active indicators. Slider handles appear on hover or keyboard focus and remain visible on touch devices. Repeat-one's badge is positioned inside its button.
- Hid the Home All/Music/Artists/Playlists filter row at the website's mobile breakpoint (650px and below). The first shelf now starts 16px below the header. Each shelf's **Show all** link remains available, including public playlists. Desktop filters remain visible.
- Preserved playback handlers and authentication behavior. No mobile app source, Supabase functions/migrations, or shared backend data changed.

Verification for this update:

- Website ESLint, strict TypeScript, and production build passed. The browser suite passed **30 tests**, with **6 authenticated tests skipped** because the disposable QA accounts were deleted. Those skips are not authentication passes.
- Local and production responsive checks passed at 320, 390, 650, and 1440px: expected filter visibility, 16px mobile heading offset, no horizontal overflow, and no uncaught page errors. The production mobile playlist flow still opens through **Show all** and gates playback with the selected artwork and no download button.
- Kimi visually verified local and deployed desktop (1440px) and narrow mobile (506px) layouts, plus the local expanded mobile transport. The deployed desktop had a 32px Play button, filled skip icons, working shuffle/repeat indicators, and a centered repeat-one badge.
- Browser media and laptop output remained muted; selected QA media was paused afterward. Kimi's synthetic playback click still encountered Chrome's user-gesture restriction. Actual audio progression, automatic next, and fresh authentication were **not reverified** by these styling checks.

## Search visibility and indexing — 2026-11-30

Production: `dpl_5txGsjaEpvdFP8DkbkULSa3aGwy2` (`coverlane-hf7fgazcz-matthewcycmbs-projects.vercel.app`), aliased to https://coverlane.app.

- Added public catalog HTML to initial responses for Home/discovery, artists and public playlists. Browsing content and links work without JavaScript; the existing React player takes over normally. Crawlable links use client-side navigation, including modified-click support, without replacing the playback singleton.
- Added distinct page titles/descriptions, canonical URLs, Open Graph/Twitter metadata, and factual WebSite/Organization/artist/playlist/breadcrumb structured data. Public track links keep working and canonicalize to their artist. Private account/library/search routes are `noindex`; missing public playlists return 404. Error responses remain uncached and non-indexable.
- Expanded the live sitemap to **38 public canonical URLs** and added successful-response CDN caching (five minutes, background revalidation) to reduce exposure to transient catalog failures. Private data and playback are not cached. Both legacy-host and www creator redirects retain track queries.
- Reused the existing compact C-logo asset for the header, forms, favicon and small placeholders: **1,125,269 → 9,399 bytes** (over 99% smaller). The original logo remains for social metadata. Added font/logo caching, early module discovery and sufficient touch targets for artist links.
- Added a root ownership file and a manually invoked IndexNow submission script. The production ownership-file preflight passed; IndexNow received all 38 URLs with **HTTP 202**, meaning its ownership validation was still pending. No automatic job was added.

Search engine evidence:

- Added Google's domain-verification TXT record to the existing Vercel DNS configuration without changing website or email routing. Search Console reported **Ownership auto verified** for `coverlane.app`.
- Submitted `https://coverlane.app/sitemap.xml`. Its initial pending display said “Couldn't fetch”; the completed report subsequently showed **Success**, **38 discovered pages**, and a successful read on November 30, 2026.
- Google's actual live homepage test reported **URL is available to Google** and **Page can be indexed**. The indexing request was accepted into a **priority crawl queue**. At inspection time, the indexed-state report was **Discovered – currently not indexed**; crawl acceptance is not evidence that the page has already entered search results.
- The domain-ownership prerequisite for OAuth branding is now complete. The separate Google consent-screen branding review has not been resubmitted or approved by this SEO work.

Verification:

- Website ESLint, strict TypeScript, production build, and four existing website/server catalog checks passed. New SEO coverage verifies HTML without JavaScript, canonical/schema accuracy, private-route indexing controls, public sitemap membership, real 404s, and navigation without a full reload.
- Full browser run: **32 passed, 6 failed from transient catalog timeouts/503s, 6 authenticated cases skipped**. All six failures passed on a single-worker rerun, giving **38 public cases passed across the runs**. The final focused SEO run passed all eight desktop/mobile cases. The deleted disposable QA accounts were not recreated; skipped authentication cases are not passes.
- Lighthouse **13.6.0** on production: **SEO 100, accessibility 100, best practices 100** on desktop and mobile. Desktop performance was **94** (LCP 1.5s); mobile performance was **81** (LCP 4.2s). The initial mobile baseline already had SEO 100 and performance 82; these single-run lab scores do not establish a performance-score improvement or predict rankings. The audit does confirm the logo byte reduction, early image discovery and zero layout shift. Local uncompressed-server performance results are not comparable to production.
- Production HTTP checks confirmed distinct public canonicals, no accidental `noindex` on public pages, `noindex` headers and metadata on private routes, a 404 for a removed public playlist, a 38-URL sitemap and 308 creator redirects preserving track queries. Googlebot/Bingbot user-agent probes returned 200 for robots, sitemap and Home; Google's live test separately confirmed real Google access. Subsequent sitemap requests were CDN hits.
- Kimi confirmed desktop artwork, branding, metadata updates and selected-song state retained across artist navigation. The narrow mobile viewport (506px, Chrome's minimum window width) retained hidden Home filters, a 16px heading offset and no horizontal overflow; the automated suite also covered 390px. All media was forced muted and paused afterward. Chrome's synthetic-gesture restriction meant actual audio progression/automatic next and fresh authentication were not reverified.
- No mobile application source, native build, Supabase function/migration, shared catalog eligibility, email delivery or authentication configuration was changed. The only external configuration change was the additive website-ownership DNS record; search engines also received the authorized indexing submissions.

Implementation follows Google's guidance on [crawlable links](https://developers.google.com/search/docs/crawling-indexing/links-crawlable), [JavaScript indexing](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [site-name metadata](https://developers.google.com/search/docs/appearance/site-names), and the [IndexNow protocol](https://www.indexnow.org/documentation).

## Web browser review — 2026-12-02

**Readiness: not signed off.** Live browsing works between outages, but repeated catalog HTTP 503 responses and authentication HTTP 504 responses prevent a reliable end-to-end playback/library verification. The historical passing results above do not replace this review's failed checks.

### Architecture for future web work

| Area | Implementation and responsibility |
| --- | --- |
| Browser application | `website/src/main.tsx` mounts the React app and error boundary. `App.tsx` owns the shell, History API navigation, discovery, artist/search/library/shared-playlist screens, and dialogs. This is a standalone React DOM build, separate from the Expo SDK 58 mobile application in `src/`. |
| Build and HTTP delivery | `website/scripts/build.mjs` bundles with esbuild. Vercel routes in `website/vercel.json` dispatch to `website/api/`; the local preview uses the same handlers. `lib/player.mjs`, `lib/page-meta.mjs`, and `lib/seo.mjs` render public HTML, metadata, and catalog bootstrap data. |
| Public catalog | HTTP handlers call the hosted `songify/api/library` endpoint through `lib/render.mjs`. Each attempt has a 12-second timeout, with one retry. The browser refreshes `/api/catalog` on focus and every two minutes, and keeps a five-minute per-tab catalog cache. A cold visit depends on the upstream service. |
| Accounts and private data | `src/client.ts` configures Supabase PKCE authentication; `auth.tsx` implements login, signup and recovery. `library.ts` reads the `cl_listener_library` RPC and writes listener-owned likes, follows, playlists, profile and history. The database migrations contain the RLS and RPC ownership rules. |
| Playback | `src/player.ts` owns one persistent `HTMLAudioElement`, queue, seeking, shuffle, repeat, and system media controls. `src/transport.tsx` renders player controls and synchronizes silent video. The `web-player` Edge Function verifies the listener and current publication state before signing audio/video for 30 minutes. Public website bootstrap data omits those stream URLs. |
| Catalog policy | Public songs require at least 20 seconds and the current server-owned publication policy. Ordinary creators use verified likes; Bloodydrums uses verified views. Public Best of collections and discovery use each creator's top 15. Creator-curated playlists retain their supplied order. Imports, sync workers and creator administration are separate from listener browser operations. |

### Live findings

- The first visit to `https://coverlane.app/` displayed the catalog error banner and empty shelves. A direct backend request returned 503 in **12.16 seconds**; the website catalog endpoint returned 503 in **24.48 seconds**. The same symptom recurred during the browser suite.
- The catalog recovered without a code or deployment change. A successful sample contained **35 public creators and 4,808 tracks**. Kimi confirmed loaded homepage artwork, artist navigation, search results for “slipping,” and no horizontal overflow in the desktop review tab. A final website catalog request returned 200 in **5.02 seconds**. Recovery is not evidence that the intermittent failure is fixed.
- The independent disposable-account check (`scripts/verify-web-listeners.mjs`) failed during password sign-in with **HTTP 504 Gateway Timeout**, before its ownership/media assertions could execute. Browser login checks also remained pending past their 20-second assertion window.
- The [project logs](https://supabase.com/dashboard/project/ouofneypzbgrshoeaofx/logs) showed repeated PostgreSQL `57014` statement timeouts and authentication 504s in the same window, including password login and refresh-token requests. One inspected database timeout was a PostgREST call to `sf_api`; its action parameters were not available in the displayed entry. A read-only `sf_api('catalog')` sample took 5.33 seconds; a later equivalent catalog SELECT took 95.5 ms. These variable measurements do not establish a single query or resource as the root cause.
- The [organization usage dashboard](https://supabase.com/dashboard/org/zwocidydnfljoulhconq/usage) showed **12.546 / 5 GB egress** and **1.322 / 1 GB storage** on the Free plan. Its grace-period warning states that restrictions can begin **December 31, 2026** if usage remains over quota. These are organization totals. The dashboard describes quota restriction responses as 402; this warning alone does not explain the observed 503/504 failures.

### Local corrections

- Fixed artist-to-creator-playlist navigation: the artist component's identity now includes the playlist ID, so opening a curated playlist initializes its custom order rather than retaining the profile's popularity sort. A deterministic browser regression failed on desktop and mobile before the change and passed on both afterward. Back navigation also restores the artist view and its default sort. The sampled live catalog had no custom creator playlists, so this path was verified with a representative local fixture.
- Corrected the Most loved playlists test, which previously assumed every creator ranked by likes. Its deterministic catalog now tests view-ranked Bloodydrums against a like-ranked ordinary artist, top-15 selection, reload, artwork selection, and the guest playback gate. Live catalog checks remain separate.
- Changed Playwright's server-readiness URL to `/privacy/`, so an upstream catalog outage is reported by the relevant test rather than preventing all browser tests from starting.

These changes remain local; no website deployment, database migration, provider configuration or subscription change was made.

### Verification and remaining gates

| Check | Result |
| --- | --- |
| Root Expo lint and TypeScript | Passed |
| Website ESLint and strict TypeScript | Passed |
| Website production build | Passed |
| Full server suite | 223 passed |
| Original broad desktop/mobile Chrome suite | 13 passed, 22 failed, 2 interrupted, 7 not run; stopped after repeated upstream failures |
| Curated-playlist navigation regression | 2 passed, desktop and mobile |
| Corrected public-playlist ranking/gate test | 2 passed, desktop and mobile |
| Live account isolation, playback and private-library flows | Blocked by authentication/catalog timeouts; not verified by this run |

Public checks that passed included mobile discovery/account-gate behavior, 320px signup layout, policy links/content, and legal-page use without JavaScript. The broad run's failures include the outdated ranking expectation and upstream failures; they must not be treated as 22 independently diagnosed application bugs. No current Safari/Firefox/physical-device readiness claim is made.

Two disposable confirmed accounts were created without sending email, then deleted through the admin API after public sign-in timed out. Their removal was verified and the credential fixture was removed. Matthew's browser account was used only for navigation and inspection. Review screenshots and a sanitized failure summary are in `.data/verification/browser-review/`; browser traces remain in the ignored test-results directories.

Before release sign-off: establish stable catalog and authentication service behavior using the timeout logs and project resource measurements; address the organization quota warning; rerun the complete browser suite and disposable-account ownership/streaming checks; verify actual playback, automatic advancement, saved-library persistence, and Safari/iPhone browser behavior against the deployed build. The isolated UI passes do not satisfy those live-service gates.

## December 2 loading fix

Matthew's `ScreenRecording_12-02-2026 8.mov` shows Safari remaining blank for almost the entire eight-second recording. The homepage handler awaited the entire native catalog before sending HTML, delaying discovery of CSS, JavaScript and fonts. The native response also prepared audio URLs the website immediately discarded. The website functions ran in Virginia while the database is in Oregon.

The deployed homepage now sends its styled shell first and streams fresh catalog data in the same response. The client waits for a complete-data marker, avoids a duplicate catalog request, coalesces refreshes, and exposes retry on failure. The complete response retains readable public links and songs without JavaScript. The homepage shell returns 200; catalog failures appear within the page. The separate catalog endpoint and artist/playlist handlers retain their error status behavior.

An additive `/api/web-library` endpoint returns all currently published track metadata, prepares four covers per artist plus profile/curated-playlist artwork, and does not sign audio. The sampled response decreased from **3,391,512 to 1,536,874 uncompressed bytes**, and prepared images decreased from **637 to 200**, with **597 unnecessary audio signatures eliminated**. A live comparison confirmed identical public metadata for all **40 creators / 5,160 songs**. Native catalog behavior and stream authorization are unchanged; every request still checks current publication state.

Vercel functions now run in `pdx1` beside the database. Moving regions was measured separately: median desktop song availability fell from 1.75 seconds after the initial streaming change to 0.91 seconds after the regional change. WebKit testing caught its deferral of async module execution until the response ends. The production bundle now uses a preloaded classic script, and the same stalled-response regression passes in WebKit before EOF.

Final production deployment: `dpl_Fn9bktiFDShinNqzP11GH2ZFMQrr`, aliased to **https://coverlane.app**. The additive Supabase function update was deployed first and checked before the website switched endpoints. The previous function source was saved under `/tmp/coverlane-loading-backup`; its only differences were this endpoint and the artwork limit parameter. No database migration or subscription change was required.

### Production measurements

Three fresh browser contexts per device and version; medians in seconds. Mobile uses a 390 × 844 viewport, 4 Mbps download, 50 ms latency and 4× CPU throttling. These are lab measurements, not a physical-iPhone or percentile guarantee. First-byte timing includes Vercel early hints, so visible paint and actual DOM readiness are the useful measures.

| Measure | Desktop before | Desktop after | Simulated mobile before | Simulated mobile after |
| --- | ---: | ---: | ---: | ---: |
| First visible content | 1.57 | 0.68 | 1.89 | 0.56 |
| Interactive controls | 1.75 | 0.67 | 4.57 | 1.01 |
| Song cards available | 1.75 | 0.89 | 4.57 | 1.72 |
| Largest contentful paint | 1.62 | 0.97 | 1.91 | 1.94 |

Mobile LCP was essentially unchanged; the demonstrated improvement is earlier visible UI/interactivity and faster usable songs. Backend outages can still delay fresh songs, but no longer block the entire homepage document or controls. Authentication reliability and provider quota findings from the earlier review are separate issues, not claimed fixed here.

### Verification

- Both new HTTP/backend regressions failed before the implementation and passed afterward. The HTTP test holds the catalog indefinitely and requires an initial document before releasing it; the API test checks metadata completeness, visibility/removal, and absence of audio preparation.
- All **225 server tests** passed. Root lint/typecheck, website lint/typecheck and the production build passed.
- The three loading cases pass on mobile and desktop in **Chrome and WebKit**: interactivity before catalog completion without a duplicate request, error/retry, and visible public songs without JavaScript. A WebKit test screenshot initially waited for document completion; it was removed while retaining the actual pre-completion DOM assertions.
- Eight live-catalog Chrome checks passed for responsive artwork/account gating, public HTML without JavaScript, canonical/schema accuracy, and SPA/back navigation. Four deterministic playlist ranking/navigation regressions also passed.
- `website/playwright.webkit.config.ts` preserves the Safari-engine regression path. Diagnostic instrumentation was removed. Timing samples, browser captures and the measurement harness are retained in ignored `.data/verification/loading/`.

The prevention is the delayed-response browser regression: server response time and useful interface readiness must remain independent, including in WebKit. Do not restore blocking catalog retrieval ahead of the initial document, sign playback for browsing, or switch the streamed bootstrap back to deferred/async modules without these tests.

## December 2 playback and native-style Home

The reported iPhone error was reproduced with actual HTML audio in Chrome and WebKit: hold the media response while `play()` is pending, then pause. The old catch handler treated the cancelled promise as a current failure. WebKit emitted the exact screenshot message, **“The operation was aborted.”** Rapid resume/source changes could likewise let an older promise update the latest state.

The player now checks both track generation and play/pause intent before applying an async result. Pausing cancels the intent, newer resumes take ownership, stale source/event results are ignored, and successful start notifications fire once per selection. Genuine media failures remain retryable. Pending source/cache writes are invalidated at sign-out. The mobile transport displays buffering dots. The delayed-authorization regression also passed with a real, unmuted audio element playing a silent WAV; no browser autoplay policy bypass was introduced.

Home now follows `src/screens/HomeScreen.tsx` and `src/components/RandomSongCard.tsx`: personal playlist shortcuts, a random song card with shared playback/seek/shuffle/skip controls, native filter names, personalized artist and style mixes, and popular artists. Native onboarding/taste tables and the existing recommendations function provide personalization after the initial page paint. Queues retain the top-fifteen-per-artist rule and hidden-track exclusions. Generated mix links work on reload and are noindex; the existing public discovery, artist and playlist URLs remain available. Public no-JavaScript Home content and the streamed loading behavior are retained.

The follow-up recording `ScreenRecording_12-02-2026 09-32-51_1.MP4` shows iPhone Safari zooming as the header search field receives focus. The deployed old input measured **12px**, with no document overflow. The new phone search field lives in the Search tab and measures **16px**; text controls retain readable minimum sizing and the viewport retains pinch zoom. The circular logo and Coverlane wordmark remain visible in the phone header. The empty player and its grid row are hidden on phones until a track is selected; paused selected songs retain their controls. Home retains accessible policy/support links in its footer.

### Evidence and scope

- All **5,160** published tracks across **40** creators were checked against hosted audio object metadata; no missing or empty files were found.
- **50** authorized stream/range checks, covering every creator and reported titles, returned stream HTTP 200, audio HTTP 206, and valid MP4 audio headers. This is not a claim that all 5,160 tracks were listened to or decoded end to end.
- Actual browser audio tests decoded, sought, paused and resumed **Treat You Better** (Benjamin Goß), **Rewrite The Stars ✨** (이건기타치는률), **in another life** (_kynaq), and **LET THE WORLD BURN** (ᴀ ɪ ʙ ᴇ ʟ ♱). Trusted-click playback, next/ended advancement, queue persistence and random-card synchronization passed on the deployed site in desktop Chrome and mobile WebKit.
- The full server suite passed **228 tests**. Root and website lint/typecheck plus production build passed. Chrome's main updated UI/navigation run passed **35 checks**; WebKit passed **33**. Each intentionally skipped the phone-only layout test in its desktop project. Chrome's earlier playback-transition tests also passed.
- Production checks passed **4 desktop Chrome** and **5 mobile WebKit** cases. The temporary release runner initially inherited Chrome's channel for WebKit and was corrected before the successful WebKit run; those initial launch errors were test configuration failures.
- Matthew's real Chrome session showed his Liked Songs, Playlist 1, six selected/followed artist mixes, Guitar covers and Remixes. Kimi's synthetic play click was subject to Chrome's normal user-gesture restriction; actual trusted-click playback was verified separately in the browser suites. The inspection tab was reset and closed.
- The two disposable confirmed QA accounts, their uploaded listener images and local credential fixture were deleted after production verification. No outreach or authentication emails were sent, and Matthew's saved library was not edited.

The user reported upgrading Supabase to Pro. In this run, sign-in took **202ms** in the media audit, with no observed authentication/catalog quota errors. No billing, compute configuration, database migration or backend deployment was needed for these fixes.

Production loading samples used three fresh contexts per size with the same 4Mbps/50ms/4× CPU mobile settings as the earlier audit. Median interface readiness was **0.44s desktop / 1.17s mobile**, and first song availability was **0.85s / 1.63s**. The previous loading release measured **0.67s / 1.01s** and **0.89s / 1.72s**, respectively; the new Home retains early interactivity, with a small mobile bootstrap increase rather than a claim that every metric improved. Median mobile FCP was 0.61s and LCP 2.09s. Samples and captures are in ignored `.data/verification/playback-home/`.

WebKit is a Safari-engine check, not a physical iPhone keyboard test. The recording supplies the device symptom; automated checks assert the fixed font size, focused input, unchanged emulated visual-viewport scale, no horizontal overflow, and preserved pinch zoom. The new regressions live in `website/tests/playback-transitions.spec.ts`, `website/tests/web-player.spec.ts`, and `server/tests/website-home.test.mjs`.

The remaining public browser suite passed **24 additional Chrome checks**, including all 40 live creator pages, policy navigation, shared-song gates, public playlist order, no-JavaScript content and 320px layouts. This sweep caught the omitted mobile Home footer; the shared footer was restored and its existing navigation test passed before the follow-up deployment. The remaining old Home test selectors were updated to the new random-card layout.

Final production deployment: **`dpl_2bRH258t8jYsWpRFDBb3j37sDzsC`**, [coverlane.app](https://coverlane.app), deployment URL `https://coverlane-a0liq1ygs-matthewcycmbs-projects.vercel.app`. The initial playback/Home release was `dpl_3kAsWH5WsbnMkVQVKrvPkEWLWEPy`; the final follow-up restores only the shared Home footer. Performance samples and authenticated production checks above were taken on the initial release; final asset hashes and mobile footer/search checks verify the follow-up.

Asset comparison found a build-environment difference: the local JS bundle starts with a 13-character `"use strict";` directive that the Vercel bundle omits. The remaining JavaScript content matches exactly; CSS matches without normalization. The release smoke check records this distinction and the deployed hashes instead of claiming raw byte identity.

## December 2 artist profile restyle

Published the native-style artist profile on mobile and desktop, using `IMG_8753.webp` and the native `ArtistScreen` as references. The profile now separates a clear cover banner from an overlapping avatar, Following pill, name/handle, biography, and three live statistics. It has the wide Open playlist control, shuffle, profile actions, Music/Playlists/About tabs, and a compact Popular list with song engagement beneath each title. On phones the profile uses floating navigation/player capsules; the player stays hidden until a song is selected. The Home header keeps its circular logo and wordmark.

Popular renders ten songs but starts the full artist queue. Banner search exposes filtering and sorting across the complete catalog, with 16px controls. Open playlist and See all link to `/artist/<username>/?view=songs`, including all published tracks, and survive direct reload. Curated playlists retain their chosen order and Best of collections retain their top-fifteen scope. Shuffle starts the artist queue; turning it off preserves the current song. Profile menus retain Instagram and copyright reporting and add play/share actions. Public HTML and structured data match the new profile and complete-playlist routes.

Validation:

- Website lint, strict typecheck and production build passed. Root lint and typecheck passed. The final server suite passed **232 tests**.
- **28 Chrome public checks** passed on mobile and desktop, covering all 40 current artist links, profile navigation, search/sort, full-catalog queues and reloads, curated order, legal/report links, and JavaScript-disabled content/metadata.
- **6 Chrome playback checks** passed, including the previously reported songs, real sign-in, next/ended advancement, profile tabs, full-playlist navigation, and shuffle.
- **14 WebKit checks** passed across phone and desktop layouts, covering those profile/navigation/playback paths. A final **4-case Chrome/WebKit pass** also checked shuffle-off behavior and captured the active player at both sizes.
- Visual checks at 320px, 390px and 1440px found no horizontal overflow. Desktop banner cropping keeps the artist's face visible. Phone search is collapsed initially; the active player remains above the floating navigation.
- Production **desktop Chrome and mobile WebKit playback checks both passed**. Matthew's actual signed-in Chrome session showed the new profile, his existing Following state, ten Popular songs, the full-playlist link, and no overflow. His library was not edited.
- Deployed CSS matches the verified local build byte for byte. Deployed JavaScript matches after removing only the known local leading `"use strict";` directive. Public profile HTML contains ten rows; the linked complete playlist contains all 61 Christian Little songs, with the correct canonical and playlist schema.
- Both disposable QA accounts were deleted through their account endpoint, deletion was verified, and their local credential file was removed. Playback checks submit normal anonymized listening events, so rolling listener statistics can include the verification plays. No emails were sent.

Final deployment: **`dpl_GMKtaGoWGdsHQabkjqo2N68KSX9E`**, [coverlane.app](https://coverlane.app/artist/christianlittleguitar/), deployment URL `https://coverlane-q96nuyzyx-matthewcycmbs-projects.vercel.app`. Authenticated production playback checks ran on the initial profile release `dpl_dCkLQg3jCVHqiprcHZFVKzSLLdP5`; the final release changes only the desktop banner height to adapt between 160px and 280px with window height. At 1440×603 the playlist controls end at 470px, above the player, while the 1440×1000 and phone layouts retain their prior banner heights. Final deployed assets and the actual signed-in Chrome viewport were checked again. Verification scripts, asset hashes, screenshots and final server output are retained in ignored `.data/verification/artist-profile/`. WebKit verification is an engine/emulated-viewport check, not a physical iPhone test.

## December 2 profile layout preference follow-up

At Matthew's request, the redesigned artist profile is now limited to phones (the existing 650px breakpoint). Desktop uses the original `Artist` component again: name/avatar within the tinted hero, round Play button, Follow/share/options, persistent playlist search/sort, and the original song table. The phone profile keeps its new banner, overlapping avatar, stats, controls and tabs, but uses the original opaque full-width player and navigation bars. Those bars occupy normal grid rows, so they do not cover the scrolling profile. The empty phone player remains hidden. Responsive public HTML also shows the appropriate mobile/desktop preview before React starts, including without JavaScript.

Root and website lint/typecheck and the production build passed. The affected server-rendering tests passed **7 checks**. Chrome passed **15 checks** and WebKit passed **9**, covering profile browsing, full-catalog access, curated order, shared-song gates, public rendering/metadata, and actual muted playback across navigation. Each suite intentionally skipped the mobile-only full-catalog-shortcut check in its desktop project. Browser captures verify the jace profile at 320px, 390px and 1440px, zero horizontal overflow, the full-width navigation with zero border radius/backdrop filter, and resizing between desktop and mobile. Active-player screenshots confirm the restored flat bars.

The playback tests now intercept only the anonymous listener-count analytics request, preventing temporary QA accounts from inflating public monthly-listener figures; authentication, account data and audio streaming remain real. Test evidence is in ignored `.data/verification/profile-layout-preference/`.

Production desktop Chrome and mobile WebKit playback/navigation checks passed **2 cases**. The deployed CSS matches the verified build exactly, and JavaScript matches after the previously documented leading strict-directive normalization. The real Chrome session confirms the original desktop hero, circular Play control, search/sort row and song columns, with no overflow. Production deployment: **`dpl_CeQwcLnQoqdUnKPryQk2cFbrEHmm`**, [coverlane.app](https://coverlane.app/artist/jacemsc/), deployment URL `https://coverlane-k4hc69hb7-matthewcycmbs-projects.vercel.app`.

Both temporary QA accounts were deleted, deletion was verified, and the credential fixture was removed after the production checks.

## December 2 App Coming Soon header

Added an **App Coming Soon** announcement pill beside the website header's account controls, following the supplied Spotify placement reference. It uses a near-white fill, blue border and readable dark-blue text. It is informational text rather than an unavailable App Store link. The existing logo, login/profile controls, and accepted artist layouts remain available. The announcement is included in the initial server-rendered header and the React header.

Root and website lint/typecheck and production build passed. The existing mobile Home/search regression passed. Local and production visual/browser checks passed in Chrome at 320px, 390px and 1440px, plus mobile WebKit at 390px: the text is exact, the header remains 62px on phones and 64px on desktop, controls do not overlap or cause horizontal overflow, and Log in still opens the sign-in form. The signed-in Chrome view also retains its profile control beside the announcement. Final CSS matches the verified build; JavaScript matches with the previously documented strict-directive normalization.

Deployment: **`dpl_7rwG2rKCr3rrznj4h562t8qXZRUA`**, [coverlane.app](https://coverlane.app/), deployment URL `https://coverlane-harmb7v3w-matthewcycmbs-projects.vercel.app`. Captures, measured layouts and asset hashes are in ignored `.data/verification/app-coming-soon/`. No accounts or data changes were needed.

## December 2 Spotify-style typography

Matthew approved using the closest open-source match after learning that Spotify Mix is a custom exclusive font. Live Spotify browser inspection found regular 400 UI text at 14–16px, bold 700 controls, 24px/700 section titles and 800 artist titles. A comparison of Figtree, Archivo and the previous DM Sans selected **Figtree** for its closer letterforms and UI proportions. The website now uses its locally hosted variable normal and italic faces throughout, with 400 song/body text, 700 controls/section headings, 800 large titles, and tighter title spacing. The main Latin font preload falls from 62,556 to 20,184 bytes. Latin Extended and italics load only when needed; other scripts retain system fallback. The original desktop profile, updated mobile profile and flat phone bars remain in place.

Root and website lint/typecheck and the production build passed. Existing Chrome discovery, form/dialog font coverage and profile checks passed **13 cases**, with one desktop skip for a mobile-only feature; the existing mobile search-focus check also passed. Visual and computed-style checks covered Home, artist, playlist, Search, sign-up and Privacy in Chrome at 320px, 390px and 1440px and WebKit at 390px and 1440px. All visible text inherits Figtree, the actual font faces load successfully, only the new local font assets are requested, headers fit without overlap, pages have no horizontal overflow, and editable phone controls remain at least 16px. Captures and measurements are in ignored `.data/verification/spotify-typography/`. No account creation or playback was needed for this typography change.

Production checks passed for Home, artist and sign-up in Chrome at 320px and 1440px and WebKit at 390px (**9 page checks**). Matthew's signed-in Chrome session also reports Figtree on all visible text, correctly loaded local faces, 700 section headings and no overflow. Deployed player CSS, shared font CSS, all four font files and the license match the verified build byte for byte; JavaScript is unchanged from the preceding deployment after the documented strict-directive normalization. Both the app and policy HTML preload the new font. Deployment: **`dpl_69GiKcUaQZiYA6aWKtVvCnBbKTsQ`**, [coverlane.app](https://coverlane.app/), deployment URL `https://coverlane-g4fdhog9m-matthewcycmbs-projects.vercel.app`.

## December 2 return to the originating profile after authentication

Reproduced the reported navigation problem: a successful password login from an artist's song returned to `/` instead of the profile. Authentication now remembers the originating route/query, scroll position, and optional song/queue. Successful login or signup replaces the auth form with that route before requesting playback, so a media failure cannot navigate the listener away from the artist. Switching forms, reloading, retrying invalid credentials, Google callbacks, and email confirmation preserve the destination. Password recovery still requires choosing the new password before returning.

The `returnTo` callback parameter accepts only local application routes. A random flow identifier connects the callback to a 24-hour selection record, allowing email confirmation in a new tab of the same browser. Consuming that record clears it; revisiting the original waiting tab returns to the profile without starting the song again. Storage failures still leave the return route available in the URL. No credentials are added to the return parameters.

Root and website lint/typecheck and the production build passed. The new deterministic suite exercises the real Supabase client with intercepted service responses: **18 return-flow cases passed in Chrome and 18 in WebKit**, covering mobile and desktop, normal and shared-song profile links, original-tab recovery, stream failure, and rejected external redirects. Existing profile checks and the Google handoff regression also passed. Disk exhaustion interrupted two attempts to save browser artifacts; after clearing disposable caches, the affected recovery check passed with a successful runner exit. These are Safari-engine checks, not physical iPhone tests.

Real Supabase password login and actual muted audio playback also passed locally in desktop Chrome (1440px) and mobile WebKit (390px). Both returned to Christian Little's profile with the selected **Paparazzi** track playing and the pending selection cleared. Supabase's live link-generation API accepted the exact production callback with the artist path and flow identifier; it generated no email. The Google/provider and email-confirmation completions use deterministic service responses, not a claim of completing a real Google account consent flow. Temporary QA playback intercepts only anonymous listener-count analytics. Evidence is retained in ignored `.data/verification/auth-return/`.

The same real login/playback checks passed on production in both browsers. Deployed player and font CSS match the verified build byte for byte; JavaScript matches after the previously documented leading strict-directive normalization. Deployment: **`dpl_J6Mu3Bd9Ej8WrZvXa23iNrw17NQr`**, [coverlane.app](https://coverlane.app/), deployment URL `https://coverlane-3alvuk8b9-matthewcycmbs-projects.vercel.app`. Both disposable accounts were deleted through the account endpoint, their deletion was verified, and their local credential fixture was removed. No authentication emails were sent.

## December 2 Instagram Google sign-in and TikTok followers

The supplied `12-03-01_1.mov` shows Google opening inside Instagram's browser and asking for an email. Live Chrome inspection shows the same Coverlane button reaching Google's account chooser with `prompt=select_account` intact and the browser's remembered accounts available. The cause is the embedded browser's separate sign-in state, not a missing chooser parameter. [Microsoft's WebView documentation](https://learn.microsoft.com/en-us/entra/msal/objc/customize-webviews#in-app-browser) describes this isolation; [Google's OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies#use-secure-browsers) require a suitable browser context.

Recognized Instagram, Facebook and TikTok browsers now show Open Safari/Chrome before starting Google OAuth. The handoff transfers only the public return path, selected track and scroll position; the external browser creates its own PKCE verifier and a new flow identifier. The original profile returns after authentication, and Next continues in the artist's queue. The host app's menu and clipboard/manual-copy fallback preserve the same handoff. The Safari scheme is a convenience whose support depends on the host app/iOS; it is not a claim that a webpage can force every embedded browser to open Safari or read another browser's Google accounts. Physical Instagram-to-Safari app switching remains a device check.

Drumvibes now has a separate numeric `tiktokFollowers` override of **116,600**, supplied by Matthew, alongside the existing **30.4K Instagram followers**. The override survives imports and appears in the web catalog, responsive profile and public HTML. This is not a verified live TikTok feed; the matching Instagram handle did not resolve to a TikTok profile, so no guessed TikTok link was added. The write preserved all songs, Instagram followers and other profile overrides. A downloaded production function comparison confirmed the backend release adds only the new catalog field.

Root and website lint/typecheck and the build passed. Fifteen targeted catalog/hosting/loading checks passed (one local-server test needed sandbox escalation). Chrome passed 33 auth/profile checks plus the two existing Google handoff cases, with one deliberate desktop skip for a phone-only control. WebKit passed 28 auth/follower checks. Tests cover isolated browser storage, PKCE, profile/song restoration and Next, clipboard denial, Android fallback links, invalid return URLs, email confirmation and recovery. Local visual checks passed at 320px, 390px and 1440px in Chrome and 390px in WebKit. The tests use mocked provider completions, and live Google inspection stops before selecting/authorizing an account. Evidence is in ignored `.data/verification/google-chooser/`.

Production Chrome checks confirmed both follower counts at 320px, 390px and 1440px, the Instagram handoff, and a fresh browser's account-selection request. The real Chrome session reached Google's **Choose an account** screen with three remembered accounts and the original Drumvibes profile still in its callback. The verification flow was cleared and the inspection tabs closed without choosing an account. Automated production WebKit received HTTP 403, **Vercel Security Checkpoint / Code 21**, before the app loaded; this prevented its live check. The challenge was recorded, and no protection setting was changed. CSS/font CSS match the local build exactly, and JavaScript matches after the known leading strict-directive normalization.

Website deployment: **`dpl_64RTAYSgTpJoZSQbKSUX5b67A4Pe`**, [coverlane.app](https://coverlane.app/artist/drumvibes.1/), deployment URL `https://coverlane-om14nkt0q-matthewcycmbs-projects.vercel.app`. The `songify` Edge Function's only source difference from the downloaded production version is the `tiktokFollowers` catalog field. No auth accounts, email messages or listener-count entries were created for this release.

## December 2 mobile playlists, Instagram handoff and Safari scrolling

Reviewed both supplied `13-06-24_1.MP4` and `13-05-18_1.MP4` recordings and the two playlist screenshots. Live mobile inspection reproduced the playlist's inherited `flex-direction: column`. The profile row now explicitly lays out an 80px cover, a left-aligned title/count and a trailing chevron; the complete artist playlist and curated playlists retain their destinations and ordering. Desktop keeps its original profile and playlist-card layout.

The recording confirms that the old `x-safari-https:` link is ignored inside Instagram. Instagram on iOS now receives an explicit-tap `instagram://extbrowser/?url=` link, as used by the [inapp-escape implementation](https://github.com/marco1cc/inapp-escape). The compact handoff replaces the Google button, moves Open Safari upward, and removes the “Instagram uses…” description. Copy link remains available; Need help reveals the menu instruction, also shown if the app ignores the launch for 1.5 seconds. No repeated automatic redirects are attempted. The destination browser still starts its own Google PKCE flow and restores the selected profile/song.

Measured Spotify's mobile document at `scrollHeight: 2917` with a fixed 70px bottom control area and `linear-gradient(rgba(0,0,0,.7), rgba(0,0,0,.9), #121212)`. Coverlane instead had a non-scrolling 750px document and an inner `main` pane with `overflow: auto` and `overscroll-behavior: contain`. Mobile now scrolls the document with fixed full-width bottom controls and the same gradient. It reserves safe-area/player space once, keeps the last row and footer reachable, and uses stable small-viewport sizing for the Home artwork. Authentication saves and restores document scroll on phones and pane scroll on desktop. The [WebKit viewport documentation](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/#css) distinguishes stable `svh` from toolbar-dependent `dvh`.

Validation completed before publishing:

- The three focused regressions failed before the fix: the playlist was stacked, the outgoing iOS link used the old scheme, and scrolling the document to 400px left it at 0.
- **52 Chrome checks and 50 WebKit checks passed**, including horizontal row geometry at 320/390px, curated order, viewport expansion/contraction, a simulated 34px bottom safe area, footer reachability, Search focus at a reduced viewport height, hidden idle player, selected-player placement, login/signup/callback scroll restoration, isolated-browser PKCE, ignored-launch help, clipboard denial, playback interruptions and automatic advancement. Eight desktop cases intentionally skip phone-only controls. Provider completions use isolated service fixtures; no real accounts or emails are created.
- Root lint/typecheck and website lint/typecheck/build passed. **11 server catalog/loading/Home checks passed.** Chrome also verified public pages with JavaScript disabled.
- Local visuals cover Chrome at 320/390/1440px and WebKit at 390px. No horizontal overflow was found. Evidence, reference measurements and the scoped change review are in ignored `.data/verification/mobile-scroll/`.

Physical-device limitation: desktop Chrome/WebKit cannot execute Instagram's iOS app handler or animate Safari's native toolbar. The encoded external destination, fallback and browser-side return flow are verified; actual Instagram-to-browser switching and the exact toolbar animation still need a tap/scroll on the user's iPhone. No claim of a physical iPhone pass is made.

## December 2 guest previews and embedded-browser follow-up

Matthew confirmed that the Instagram **Open Safari** handoff opens Safari on the physical iPhone. The later `13-31-40_1.mov` and `13-39-59_1.MP4` recordings still show bottom-navigation movement as Instagram collapses/expands its toolbar. Removing `viewport-fit=cover` alone (deployment `dpl_AfkvE1AeHKunDPiW7sJRTkerJWTi`) did not resolve that report. The follow-up puts player and navigation into one fixed, composited `.bottom-dock`, with both children in normal flow. Mobile document scrolling and stable `svh` sizing remain. There are no JavaScript scroll-following offsets or height transitions. This removes the separate fixed-layer anchoring/repaint path. After deployment, Matthew confirmed “its good now” before requesting the playlist redesign below.

Guest song selections now request `POST /web-player/preview`. A separate server-side remux produces at most 30 seconds of AAC in M4A using pinned [MP4Box 2.6.0](https://github.com/gpac/mp4box.js), supported by [Supabase's npm imports](https://supabase.com/docs/guides/functions/dependencies). It reads bounded source ranges, coalesces work, caches the derivative in private storage and signs only the preview. Publication/deletion checks run before each request. Guest requests never receive the full audio or video URL; `stream` and account deletion retain verified-user authorization. The deployed function was downloaded and compared before editing; its previous source matched the local files.

The persistent audio engine distinguishes preview/full sources and clears pending/cache generations when access changes. A preview ends with a dismissible account offer, without automatically advancing or looping. Replay and explicit next-song selection remain available. Sign-up/login preserves the profile path, scroll position, song and queue, then obtains full audio. Private save/follow actions still use the account gate. The selected mini player is available to guests; it stays hidden before selection on phones.

Mobile full/curated creator playlists, Best of collections, personal/shared playlists and mixes now use shorter headers and a fade into the song list. Play is on the far right; other actions stay left and search occupies the next row. Creator playlist counts use that playlist's membership. Four profile statistics occupy one row at 320px and 390px. The original desktop artist profile remains intact.

Verification so far for this follow-up:

- **51 Chrome and 51 WebKit checks passed**, with five deliberate desktop skips in each run for phone-only features. These cover natural preview endings/replay/next, protected private actions, source switching after login, password/email/Google return paths, interrupted playback, root scrolling, joined player/navigation through viewport changes, compact playlist actions, curated ordering and four statistics in one row.
- Root lint/typecheck, website lint/typecheck/build, **11 catalog/loading/Home server checks**, and **8 playback-service/clipping checks** passed. The clipping integration generated mono/stereo AAC at 44.1/48 kHz with both faststart and legacy metadata placement and decoded each output with FFmpeg. Run that Node integration with `PREVIEW_MP4BOX_MODULE` pointing at the pinned package's `dist/mp4box.all.mjs`; the native application does not need this backend-only dependency.
- The real hosted “Just Give me a Reason” recording is 52.27 seconds; the guest derivative decodes to **29.976961 seconds** (743,799 bytes). First generation returned in 987 ms in the measured service request. The anonymous full-stream request returned **401**, and an unpublished ID returned **404**. No listener-account mutations or analytics entries were created by guest checks.
- Local Chrome visual/real-audio checks at 320/390/1440px show no overflow; actual preview playback, its end and replay passed. WebKit real-media results and final deployment verification are recorded below. Evidence is in `.data/verification/guest-previews/` and `.data/verification/mobile-scroll/` (gitignored).

Early test failures came from the old immediate-sign-up expectations and an audio fixture that did not honor byte ranges. The fixture now serves seekable responses. A strict final `currentTime === 30` assertion was removed because WebKit can finish on the final decoded frame; the tests assert playback stops and the offer appears, while the media inspection independently enforces the 30-second maximum.

The real-media Safari check caught an additional container bug before website publication: the initial fragmented-MP4 headers declared the full clip duration even though they contained no samples. Safari added that to the fragment timeline and exposed 59.906 seconds, while Chrome/FFmpeg showed 29.977. A real-AAC browser regression reproduced this failure before the fix. Initial movie/track durations are now zero, as required for the empty fragmented initialization segment; Safari reads 29.929 seconds. The derived cache prefix moved to `preview-30-v2-` so old headers cannot be reused. `website/tests/preview-media.spec.ts` checks the actual generated media's finite duration, seeking, natural end and replay in both engines.

Final validation totals for this follow-up: **74 Chrome and 66 WebKit tests passed** (six phone-only skips per engine), plus the 19 server checks above. These totals include Home/loading/Google entry points and two actual-AAC tests per engine. The corrected hosted clip returned in 1,535 ms in the final service sample; real hosted preview start/end/replay passed in WebKit at 390px (29.929 seconds, 1,565 ms from tap to advancing audio). Chrome layouts were inspected at 320/390/1440px and WebKit at 390px. No page errors or horizontal overflow were found. Root and website lint/typecheck passed, and the final production bundle built successfully.

Website production release: **`dpl_56wFxPEA1QoWUu4ayxWUvSXMVbov`**, [coverlane.app](https://coverlane.app), deployment URL `https://coverlane-2q25nyxpg-matthewcycmbs-projects.vercel.app`, READY and aliased. The `web-player` Edge Function is also deployed with the v2 preview container. The user's normal signed-in Chrome session is used for the live asset/UI check: isolated automated requests to the production website receive HTTP 403 before application code, so no challenge bypass is attempted.

## December 2 mobile mix and creator-playlist layouts

The supplied native screenshots replace the horizontal blue mobile mix header with centered, unobscured 210px artwork, a title and description below, and a full-width Play/Pause mix button. Mix rows omit numbering and duration. The mix control now shares the row's playback context, so it pauses or resumes the selected mix song instead of restarting the opener. Home shelf cards keep their overlaid titles.

Full, curated and Best of creator playlists use the native cover-led layout in `website/src/playlist.tsx`: centered song artwork, playlist title, linked avatar/handle, total tracks/duration and a muted artwork-color fade. Follow and playlist options sit left; shuffle and Play sit right. Find opens a focused 16px field, sorting preserves curated order by default, and Select builds a queue from the checked songs. Playlist options link back to the artist and share the actual full/curated/Best of playlist URL. Song rows show artwork, artist, popularity and options. The original desktop artist/playlist layout and the confirmed mobile bottom dock are preserved.

The responsive public HTML uses the same cover, title, creator identity, duration formatter and fade color. Screenshots with real catalog artwork are retained in `.data/verification/playlist-design/` at 320/390/1440px. Initial regression failures were obsolete selectors for the relocated creator link and heading; the checks now target the corresponding controls. No database or Edge Function changes are needed for this release.

Validation: **62 Chrome and 54 WebKit browser checks passed**, with six deliberate desktop skips per engine for mobile-only behavior. Coverage includes full/curated/Best of collections, mix pause/resume, Find focus and filtering, sorting, selection-only queues, shuffle, playlist menus, original desktop layouts, guest preview limits and private-action gates, authentication return paths, document scrolling and the joined bottom dock. Chrome also checked public rendering and metadata without JavaScript. Root lint/typecheck, website lint/typecheck and the production build passed. Real hosted “Super Shy” audio started, paused, resumed and ended with the sign-up offer in Chrome and WebKit; this song is shorter than 30 seconds (27.169s and 27.121s respectively). Final screenshots show fully loaded artwork with no page errors or horizontal overflow. The desktop preview and flat mobile bottom navigation remain intact.

Deployed **`dpl_7GEcuyKozGsNgm1GmPhx9goAhmAG`** to [coverlane.app](https://coverlane.app), deployment URL `https://coverlane-n6i9i22mq-matthewcycmbs-projects.vercel.app`, READY and aliased. Production JavaScript, stylesheet and font CSS match the tested build through the normal signed-in Chrome browser. The live Tony playlist also returns the new responsive HTML with its square song artwork, linked `@tkwngroove` identity and `284 tracks · 2 hr 45 min` metadata. The desktop app renders without horizontal overflow. Live evidence is in `.data/verification/playlist-design/live-assets.json` and `live-html.json`. The automation-owned browser tab was closed after verification.

## December 2 playlist circles, profile spacing and biography line breaks

Reproduced all three reported presentation problems before editing. Mobile playlist Follow/options requested 38px width and height but inherited a 48px flex basis, rendering 48×38px ovals; shuffle rendered 48×44px. All `.profile-round` controls now derive width, height, minimum height and flex basis from the same responsive `--round-size`. Full, curated and Best of creator playlists share the correction, as do profile and mix back controls.

Equal-width statistics columns left unequal visible gaps between groups with different text widths. The row now distributes equal gaps between the number/label groups. Three-stat profiles use a slightly narrower row to shift followers left; four-stat profiles retain one row, including at 320px.

Tony's stored biography already contained `niche Michigan drummer\nContact: txzeyou@gmail.com / DM`. Read-only inspection of his live Instagram profile confirmed the same text and newline. The public catalog contains 38 biographies, 30 with newlines; no import or database rewrite was necessary. `white-space: pre-wrap` now preserves newlines, blank lines and spacing while allowing long text to wrap. The mobile header's three-line clamp was removed, and About biographies use the same presentation in React and initial mobile/desktop HTML. Instagram's separate category label and external link are not appended to the biography. This checks rendering of imported data, not fresh synchronization of every creator's Instagram biography.

The new regression suite initially failed on the oval buttons, unequal statistic gaps and collapsed biography lines. After the fix, **six checks passed in Chrome and six in WebKit**, with two intentional desktop skips per engine for mobile-only controls. Assertions measure actual element geometry and text line positions, including blank lines, long biographies, no-JavaScript HTML, three/four statistics at 320/390/430px, and full/curated/Best of/mix routes. Existing playlist, profile, guest-preview and scrolling regressions passed in both engines; six catalog server checks also passed. Root and website lint/typecheck and the production build passed. The focused suite was rerun after the final three-stat spacing adjustment.

Real-catalog visual checks cover Tony and Drumvibes profiles, Tony's complete playlist, desktop About and initial HTML. Screenshots and geometry results are in `.data/verification/profile-details/` at 320/390/1440px in Chrome and 390px in WebKit. No page errors or horizontal overflow were found. Follow/options now measure 38×38px, shuffle 44×44px, and visible statistics gaps match within subpixel rounding. WebKit verification uses the Safari engine, not a physical iPhone.

Deployed **`dpl_2wyYQL2Lavww1Gd8omSk6CESUnV9`** to [coverlane.app](https://coverlane.app), deployment URL `https://coverlane-2jc7r6e89-matthewcycmbs-projects.vercel.app`, READY and aliased. The normal Chrome session confirmed the live JavaScript, stylesheet and font CSS match the tested build, with the known leading JavaScript strict-directive normalization. Live Tony HTML contains the exact two-line biography in the mobile header and both mobile/desktop About sections; the hydrated desktop profile has no horizontal overflow. Evidence is retained in `.data/verification/profile-details/live.json`.

## December 2 creator playlist names

Full creator playlists now use `[name]'s playlist`, including the mobile/desktop heading, profile playlist card, playback labels, menu title, initial HTML and page metadata. For example, Avel's full collection displays `avel's playlist`. Custom creator playlists retain their supplied titles, and Best of collections retain their separate collection names.

Root and website lint/typecheck and the production build passed. Existing checks passed in Chrome (15, with five mobile-only skips on desktop) and WebKit (10, with two such skips), covering playlist navigation, filtering, selection, playback and profile return paths. Updated existing accessible-label/title expectations to the requested wording. Deployed **`dpl_At3JPV1G9XFMmnh8KAFF1EQfRwR9`**, READY at [coverlane.app](https://coverlane.app), deployment URL `https://coverlane-g9qle3xyj-matthewcycmbs-projects.vercel.app`. Normal Chrome confirmed `avel's playlist` in the hydrated page and both responsive HTML headings; the deployed JavaScript and CSS match the tested build and the page has no horizontal overflow. Evidence: `.data/verification/playlist-name/live.json`.

## December 2, 2026 — PostHog and website creator access

Production deployment: `dpl_AgzE6FHvEEct4dRtYNNvVnw8pjNu`, alias
https://coverlane.app. Supabase `creator-console` and compatible `songify` catalog
handling deployed; migrations `20261203080000` and `20261203081000` applied.

- Separate Coverlane PostHog organization/project (785781), 15-tile dashboard
  (2447728), and 30-day session replay enabled. Real pageviews, playback events
  and browser recordings confirmed received. Test visits are dashboard-excluded.
- Actual recorder snapshot emission, URL scrubbing, masked inputs, auth/private
  route exclusion, analytics opt-out and playback with blocked analytics verified.
- Root and website lint/typecheck passed; website production build passed.
- Backend suite: 254 passed, 1 existing opt-in AAC test skipped.
- Chrome final studio + approved playlist/profile regressions: 17 passed,
  3 mobile-only checks skipped on desktop.
- WebKit final studio + analytics: 14 passed across mobile/desktop. Final URL
  snapshot privacy change additionally passed 3 Chrome SDK checks.
- Database transaction tests: service-role identity resolution, admin-only grants,
  pending verified-email claim, multiple creators, cross-user/creator denial,
  revocation, operator-wide revoke, sync preservation, replacement-account denial,
  and direct authenticated RPC/table denial. Fixtures rolled back.
- Hosted integration: all 26 real-account checks passed. Temporary verified users,
  private creator fixtures, grants, uploaded images and fixture audit records removed.
- Live signed-in Matthew browser: Creator access page rendered its creator selector,
  email field and Grant access control with no error alerts; `data-private` present
  and no recorder script loaded on the administration page.

New interfaces: `/creator/access` for Matthew's grant/revoke controls; `/creator`
for assigned creators. Both are linked from Profile and Settings when permitted.
Creator edits are immediately server-saved and survive automated Instagram imports.

## Branded Google result — 2026-12-03

Production: `dpl_8J21A6Spky5RqmX9LCRPZRabvQRR` (`coverlane-5ylqlzfdl-matthewcycmbs-projects.vercel.app`), aliased to https://coverlane.app.

- Search Console confirmed that both Home and Privacy were already indexed. Home's last indexed crawl was November 30, 2026 at 8:41:35 PM, with a successful smartphone fetch and both canonical selections pointing to `https://coverlane.app/`. The reported Privacy result was Google's page selection, not a Home redirect or indexing prohibition. Search Console does not disclose why that individual result ranked above Home.
- Set the homepage title to **Coverlane - Web Player: Listen to Music Covers**, with an accurate description covering music discovery, free previews, and signed-in full playback. Server HTML and SPA metadata agree; Home still opens the existing web player directly.
- Emit WebSite/Organization identity in the initial streamed head, independently of catalog availability. The later page schema retains the catalog without duplicating the site identity. Organization branding references the same compact 120×120 logo used by the favicon, with explicit dimensions and the alternate site name Coverlane.app.
- Preserve the stable `/assets/coverlane-mark.png` favicon URL. The image is square, 9,399 bytes, valid PNG, and publicly returns HTTP 200. The generic globe does not indicate a missing logo file; Google still chooses whether and when to show the site's favicon.
- Privacy, Terms and Copyright now use `noindex, follow` and are omitted from the sitemap. Their pages remain accessible with their own canonical URLs and links back to Home. Support remains indexable. Robots.txt continues to permit crawling the policies and assets so Google can read these directives.

Verification:

- Root lint/typecheck, website lint/typecheck, production build, and eight server regressions passed. The streamed-response regression first failed against the old homepage metadata, then passed after the change.
- All 26 Chrome mobile/desktop SEO, loading and legal-page cases passed across the initial run and a targeted rerun. Three initial desktop failures coincided with upstream catalog timeouts/HTTP 503; a subsequent direct catalog request returned 200 in 855 ms and the three affected cases passed with one worker. All six Safari/WebKit loading, preview/retry and no-JavaScript cases passed.
- Public production HTTP checks returned 200 for Home, all four information pages, sitemap and favicon. Verified Home's new title, self-canonical, index directive, immediate brand schema and completed player/catalog stream; policies' noindex directives; Support's index directive; and sitemap inclusion of Home with exclusion of the policies.
- Connected Chrome verified the live URL remained `/`, the updated title and canonical, a ready Home player, and no sign-up dialog on entry. The browser extension replaces its own controlled-tab favicon; production HTML, the public PNG request and the clean-browser tests separately verified Coverlane's real favicon.
- Google's **live** URL inspection on December 3 at 8:19 AM reported **URL is available to Google / Page can be indexed**. Its visible tested-HTML editor contained the new homepage title and `site-schema`; older inspection editors remain hidden in Search Console and must not be mistaken for the current live result. Google subsequently confirmed **Indexing requested**, with the URL added to its priority crawl queue.
- This verifies the deployed signals and Google's ability to fetch them, not an immediate change to rankings, title selection, site name, favicon or sitelinks. No homepage redirection, legal-content removal, DNS change, or paid SEO service was introduced.

References: [Google favicon guidance](https://developers.google.com/search/docs/appearance/favicon-in-search), [site names](https://developers.google.com/search/docs/appearance/site-names), [noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing), and [requesting a recrawl](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).
