# Coverlane web player

The existing Vercel website now runs a responsive React/TypeScript player at **https://coverlane.app**. It uses the app’s live creator catalog, the C logo, and the black/#90B8F0 palette. Creator links remain `/artist/<username>/`; track and creator-playlist links retain their query parameters.

Visitors can browse and play up to 30 seconds of a song without an account. The preview ends with a dismissible sign-up/log-in offer; selecting another song starts another preview. Likes, follows and saving playlists still require an account. Signing in returns to the original profile and selected song, now with full playback. Google sign-in uses Supabase OAuth with PKCE. Listener accounts own their likes, follows, playlists, profile photos, recent searches and listening history. Home reads the native app's cloud onboarding selections and taste preferences; older local-only prototype data is not migrated automatically.

## Develop and build

From the repository root:

```sh
npm ci --prefix website
npm run website:build
npm run website:serve
```

Open http://127.0.0.1:4173. The preview server uses the same Node handlers as Vercel. The website has its own strict TypeScript configuration and dependencies; it does not bundle React Native. Source is in `src/`; `scripts/build.mjs` produces `dist/player.js`, `player.css`, shared assets and legal pages. The live catalog is rendered by `api/home.js`, `api/artist.js`, and `api/catalog.js`; other application routes use `api/app.js`. A static-file-only server cannot replace these handlers.

## Accounts, media and data

Phone artist profiles use the native layout in `src/artist.tsx`: cover banner, overlapping avatar, follow control, handle, statistics, full-playlist link, shuffle, and Music/Playlists/About tabs. The Playlists tab uses horizontal rows with an 80px cover, title/track count and a trailing chevron. Four social/listening statistics fit one row. Mobile creator playlists use `src/playlist.tsx` for full, curated and Best of collections: centered square song artwork, title, linked creator avatar/handle, track count/duration, an artwork-colored fade, and Play/shuffle on the right. Find, sorting and multi-song selection are functional; selection plays only the selected queue. Song rows show artwork, artist, popularity and options. Desktop retains the original `Artist` layout in `src/App.tsx`, including the avatar/name inside the hero, round Play control, search/sort row, and song table. The existing 650px breakpoint switches between them, including when resizing. On mobile, Popular shows ten songs but queues the complete artist catalog, and banner search filters all songs. `/artist/<username>/?view=songs` opens the complete playlist and survives reload. Public HTML includes responsive mobile/desktop previews; curated playlist and public Best of links retain their order and scope.

Round profile and playlist controls share a `--round-size` value for their width, height, minimum height and flex basis, so responsive sizing cannot stretch them into ovals. Artist statistics distribute equal visible gaps between each number/label group, including four-stat profiles. Biographies preserve the catalog's original newlines and blank lines without truncation in the mobile header, About tab and initial public HTML; long lines still wrap on narrow screens.

Phones scroll the document, allowing Safari's browser toolbar to collapse and expand normally. A single composited bottom container holds the full-width navigation and the selected song's player. Its children stay in normal flow, avoiding separate fixed anchors during embedded-browser toolbar animation. Navigation uses a subtle black gradient; the opaque player appears only after selecting a song. The document reserves space for both controls and the device's bottom safe area, so the last row and footer stay reachable. Desktop still scrolls its content pane. Authentication saves/restores the appropriate scroll container. There are no floating glass capsules.

Home follows the native layout: All/Covers/Your mixes filters, personal playlist shortcuts, a random song card, artist/style mix shelves, and popular artists. `src/home-feed.ts` keeps queues within each creator's top fifteen songs, excludes hidden songs, and applies native preference IDs and remote recommendation ordering. `src/home.tsx` defers personal ranking until after the initial paint and falls back to public discovery. Generated `/mix/<key>` routes remain usable on reload and are noindex. Mobile mix details have centered artwork, the title and description below, and a full-width Play/Pause mix control tied to the selected mix song. Shelf artwork retains its title overlay, while detail artwork is unobscured. The random card shares the persistent player through the `discovery:mix` queue context.

Each playback request has a track generation and a play/pause intent generation. A cancelled or superseded `play()` promise cannot overwrite the current state with Safari's “The operation was aborted.” error. Source preparation coalesces requests, warms the next authorization, and clears late cache writes across sign-out. Actual source failures remain visible and retryable.

The main website header includes a static blue-and-white **App Coming Soon** pill beside the account controls, including in the initial server-rendered HTML. It announces the upcoming app without linking to an unavailable download.

On phones, search is inside the Search tab; the header shows a circular logo and name. Text inputs use at least 16px to avoid iPhone focus zoom while retaining pinch zoom. The bottom player and its reserved document space appear only once a track is selected. Pausing keeps the selected song's controls available.

The homepage streams its navigation and loading state before the catalog request finishes. The player consumes fresh catalog metadata from the same HTML response, so startup does not issue a second catalog request. The completed response also includes readable songs and links for browsers without JavaScript. The bootstrap is a classic bundled script: WebKit can defer async module scripts until the entire streamed document arrives.

Website handlers use `/api/web-library`, which returns the full published metadata catalog, prepares each artist's first four covers and profile artwork, and never prepares audio streams. Native `/api/library` behavior is unchanged. Visibility is checked on every request; no server cache of removed profiles was introduced. Vercel functions run in `pdx1`, near the existing Oregon database.

`auth.config.json` contains the public Supabase URL and publishable anon key. The service-role key, Google OAuth client secret and email credential must never appear in this directory or its output.

Apply `supabase/migrations/20261201030000_web_listeners.sql` and `20261201040000_web_library_snapshot.sql` once, in order, to a new project. The library snapshot function loads private listener data in one round trip. Each listener table and profile-photo object is protected by owner-only row-level security. The playlist membership function is atomic and runs with the caller’s permissions. A listener account does not confer creator-management access.

The `web-player` Edge Function validates the user JWT before issuing full audio/video URLs. Its anonymous `preview` route checks the same publication policy, remuxes at most 30 seconds of AAC with pinned `mp4box@2.6.0`, caches the derived M4A privately, and signs only that clip for ten minutes. Full media URLs and videos are never returned by the preview route. Generation reads bounded byte ranges (normally the first 2 MiB), coalesces simultaneous requests, and limits concurrent generation per worker. It rechecks the current published track, so deleted, hidden and sub-threshold tracks cannot receive new stream links. Public bootstrap JSON includes artwork and metadata but no audio/video URLs. The existing mobile API remains unchanged.

One persistent audio engine owns playback across navigation. It supports seek, volume/mute, queue, shuffle, repeat, previous/next and automatic advancement for signed-in listeners. Guest previews stop at their end instead of automatically advancing; source caches are reset across account/preview changes. Selected Reel video is silent and synchronized to the audio. Browser autoplay rules may require a play gesture after an external sign-in redirect. Home recommendations use only the top 15 eligible songs from each creator. Catalog eligibility remains at least 1,000 likes.

Home shelves are **Trending Songs**, **Popular Artists**, and **Most loved playlists**. The last shelf contains public **Best of** artist collections at `/playlist/artist/<username>`, derived from each artist's top 15 eligible songs and ranked by their combined song likes. These collections are computed from the current catalog; they do not expose private listener playlists or require database changes. The Playlists filter shows every available collection.

All website typography comes from the self-hosted **Figtree** variable family in `assets/fonts/`, shared through `fonts.css`. This is the approved open-source visual match for Spotify's custom Spotify Mix. Song titles and body copy use regular 400, controls and section headings use bold 700, and large titles use 800 with tighter tracking. It covers mobile and desktop players, forms, dialogs, policies/support, error pages and retained website templates. Normal and italic fonts and their SIL Open Font License are bundled locally; only the 20 KB normal Latin subset is preloaded, with other subsets loaded as needed. Mobile text inputs remain at least 16px to avoid focus zoom. Characters outside Figtree's Latin coverage use system fallback.

Private account deletion removes listener tables and uploaded photos. Theme preferences are saved to the listener account. Photos are limited to JPG/PNG/WebP up to 2 MB.

## Google and email configuration

Google Auth Platform has a dedicated Coverlane web client. The authorized origin is `https://coverlane.app`; the redirect URI is `https://ouofneypzbgrshoeaofx.supabase.co/auth/v1/callback`. Configure its client ID and secret only in Supabase’s Google provider. Request only OpenID, email and basic profile scopes. Supabase must allow `/auth/callback` on the production and local test origins.

Login and signup retain the page that opened the form, including its query parameters, scroll position and selected song/queue. Successful authentication replaces the form with that page before loading the selected stream. Google and email callbacks carry a validated same-origin `returnTo` path and a random flow identifier; the selected song is stored locally for up to 24 hours and cleared when consumed. This also supports confirmation opening in another tab of the same browser. Returning to the original confirmation tab restores the page without playing the song twice. Recovery links still open the password-change form first. External return URLs and auth/API routes are rejected.

Resend owns the verified `coverlane.app` sending domain. Account email templates are versioned in `emails/`. SMTP credentials belong only in Supabase SMTP settings, never in frontend code. Keep email confirmation enabled. Changing origins also requires updating Supabase’s Site URL and allowed redirect URLs.

Recognized Instagram, Facebook and TikTok browsers show a compact browser handoff before Google authorization. Instagram on iOS uses its `instagram://extbrowser/?url=` route from an explicit tap, because the previous direct `x-safari-https:` link was ignored on the supplied device recording. The open button replaces the Google button without the long embedded-browser explanation. Copy link and optional menu help remain available; an ignored launch reveals that help after 1.5 seconds without retrying redirects. The Safari/Chrome link, the host app's Open in browser menu and the copy-link fallback carry the same local destination and public track identifier. The destination browser creates a new PKCE flow and asks Google to select an account; it never receives a verifier, token or password from the embedded browser. After completion, the selected song resumes in its artist queue. External app switching depends on the host app, default browser and iOS version, so it needs a physical-device check. Google can only offer accounts known to the destination browser.

An optional numeric `tiktokFollowers` profile override appears separately from Instagram followers on mobile, desktop and the initial public HTML. The catalog projection retains it and imports preserve the override. This is supplied profile metadata, not a claim of continuous TikTok synchronization.

## Verify

```sh
npm run lint
npm run typecheck
npm run website:lint
npm run website:typecheck
npm test
npm run website:build
npm run website:test
```

Browser tests run in Chrome at desktop and mobile sizes, with audio forcibly muted. Public tests run without credentials. Authenticated tests use two disposable accounts in the gitignored `.data/private/web-player-qa.json`; create them with the local QA preparation script before running those tests. Without the private fixture, authenticated tests are explicitly skipped. `scripts/verify-web-listeners.mjs` verifies live account isolation, ownership spoofing, storage permissions and authenticated media range requests. Delete disposable accounts after verification.

Coverage includes public browsing, the account gate, Google PKCE handoff, actual muted audio, navigation persistence, automatic next, liked songs, playlist edits, photos, theme, logout, all current creator links, and legal/report links. Google’s real chooser and consent flow is additionally checked through Kimi in an authenticated browser; browser tests do not pretend to authorize a Google user.

The focused loading regressions also run in WebKit, covering early interactivity with a stalled database, retry after an error, and browsing without JavaScript:

```sh
npx playwright install webkit
npx playwright test --config website/playwright.webkit.config.ts
```

These commands run from the repository root. WebKit is a Safari-engine check, not a physical iPhone test.

## Deploy

The existing Vercel project is `coverlane`, scope `matthewcycmbs-projects`. Its **Root Directory must be `website`** in Vercel Settings → Build and Deployment. Git pushes include the whole mobile/web repository; Vercel must build the website subdirectory. Keep “Include files outside the root directory” enabled.

Run CLI deployments from the repository root after linking that directory once:

```sh
npx vercel link --project coverlane --scope matthewcycmbs-projects --yes
npm run website:deploy -- --yes --archive=tgz
```

`website/vercel.json` installs website dependencies and builds the static bundle, with output in `website/dist`. The repository-root `vercel.json` deliberately fails installation/build if the project root is accidentally reset, preventing an empty production deployment. The repository-root `.vercelignore` includes website source and public auth configuration using repository-relative paths, excluding mobile dependencies, private credentials and local artifacts. Do not restore the old nested standalone allowlist: it removes the website package from Git builds. `config.json` sets the canonical origin to `https://coverlane.app`. Old Songify profile links redirect to the new domain. Existing creator routes and the sitemap update directly from the hosted catalog without a website rebuild.

Before promotion, inspect the deployment for populated functions/routes and verify `/`, `/artist/_aaibelll__/`, `/library`, `/player.js`, and `/sitemap.xml`. A `READY` status alone does not prove the site works. See [the December 3 deployment incident](../docs/vercel-root-incident.md).

The static policy/support pages remain available without JavaScript. Their operator details live in `legal.config.json`. Rights-report links preserve the selected creator and original Reel; the report form opens the visitor’s email client without sending automatically. No advertising scripts are included. Optional PostHog analytics and masked public-page replay are configured with POSTHOG_PROJECT_TOKEN and POSTHOG_HOST; see docs/web-analytics.md.

## Search visibility

Public Home/discovery, artist, creator-playlist, and Best of playlist pages include readable catalog HTML before JavaScript loads. React then takes over the existing player. Real anchor links use the same client-side navigation, retaining the persistent playback engine. Normal links also work without JavaScript; sign-in and playback still require JavaScript and an account.

`lib/page-meta.mjs` provides shared server/client titles, descriptions, canonical URLs and robots directives. `lib/seo.mjs` renders the public fallback and WebSite, Organization, CollectionPage, MusicGroup, MusicPlaylist and breadcrumb JSON-LD. It never publishes media stream URLs, private listener data, invented reviews or ratings. Track links canonicalize to the artist page; public playlist and discovery views have their own canonicals. Account, search and private-library pages use `noindex` in both HTTP headers and HTML.

The live sitemap includes only public canonical routes. Successful sitemap responses have a five-minute CDN lifetime with background revalidation; failures remain uncached 503 responses. Artist pages and stream authorization still read the current catalog. `robots.txt` advertises the sitemap and excludes API URLs while allowing public pages and frontend assets.

Google Search Console ownership for `coverlane.app` is verified through an additive Vercel DNS TXT record. Keep that record. Google has successfully read the sitemap and the homepage indexing request has been accepted. Search Console reports, indexing and rankings are asynchronous; a Lighthouse SEO score is only a technical checklist. Google consent-screen branding was verified and published on December 7, 2026; see [the branding record](../docs/google-signin-branding.md).

IndexNow verification is configured in `indexnow.config.json`; the build publishes its required ownership file. After publishing meaningful public-page changes, run:

```sh
node website/scripts/submit-indexnow.mjs --dry-run
node website/scripts/submit-indexnow.mjs
```

The script validates the deployed ownership file and canonical sitemap before submitting, and never logs the verification value. HTTP 202 means the URLs were received with ownership validation pending; neither 200 nor 202 guarantees indexing. This is an explicit maintenance command, not a scheduled job or part of playback/catalog synchronization.

The header/favicon use `assets/coverlane-mark.png`, extracted unchanged from the website’s existing compact C-logo asset: 9,399 bytes instead of downloading the 1,125,269-byte original for a small icon. The original remains available for social/search metadata. Fonts and the compact mark receive static cache headers.

Release verification, provider status and remaining Google branding setup: [web-player-verification.md](../docs/web-player-verification.md).
