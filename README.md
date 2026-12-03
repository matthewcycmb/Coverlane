# Coverlane

## Creator operations on a new Mac

Start with [the Mac mini outreach guide](docs/mac-mini-outreach.md) and [the ready-to-paste Codex prompt](docs/mac-mini-codex-prompt.md). They cover hosted imports, the browser/local fallback, private-state migration, creator access, and verified unsent Gmail drafts. Run `npm run outreach:doctor` after installing dependencies. The live catalog is in Supabase; cloning does not require copying the music library or rebuilding the app.

The sections below include historical local-prototype behavior. For current production ingestion and scheduled sync, use the operator guide and its linked implementation documents.

A working mobile prototype for turning a public Instagram creator's Reels into an audio playlist. Expo / React Native for iOS and Android, with a web preview and a local Node import service.

## Run

For the public creator website, run `npm run website:build` followed by `npm run website:serve`, then open http://127.0.0.1:4173. Profiles and their playlists come from the current hosted catalog, including additions and removals. See [website/README.md](website/README.md) for deployment and browser tests.

Requirements: Node 24+, FFmpeg (`brew install ffmpeg`), and [Kimi WebBridge](https://kimi.com/features/webbridge) running with its Chrome extension connected. Sign in to Instagram in Chrome if Instagram asks you to.

```sh
npm install
npm start
```

The start command generates local pairing configuration, starts the import service on port 8787, and starts Expo. Press **i** for the iOS simulator, **a** for Android, or **w** for the browser. You can also use `npm run ios`, `npm run android`, or `npm run web`.

For a physical device, open the Expo QR code in the SDK-compatible Expo Go app. Keep your Mac running and connect both devices to the same Wi-Fi. The app detects the development server's address. If needed, set `EXPO_PUBLIC_API_URL` in `.env.local` to your Mac's LAN address and restart Expo.

Production builds use the public HTTPS API configured in `eas.json`; playback does not require the Mac or Metro. See [hosted deployment](docs/supabase-deployment.md). For a local-service development build on a paired iPhone, set `EXPO_PUBLIC_API_URL` in `.env.local` to `http://<your-Mac-LAN-address>:8787` and run `npx expo run:ios --device --configuration Release --no-bundler`. That local configuration requires the Mac service and local-network access; rebuild if its address changes.

## Prepare a creator

Importing is developer-only, enforced by the API. `npm run setup` generates a private `SONGIFY_ADMIN_TOKEN` in `.env.local`, separate from the listener pairing key. Never add an `EXPO_PUBLIC_` prefix to this secret or ship it in the app.

```sh
npm run admin -- import https://www.instagram.com/_aaibelll__/
npm run admin -- status
npm run admin -- review _aaibelll__
npm run admin -- publish _aaibelll__ REEL_ID
npm run admin -- hide _aaibelll__ REEL_ID
```

The service opens its own Instagram tab in Chrome. It extracts the Reel's existing audio, retains a silent video cover, and refreshes available like counts. Importing requires at least **1,000 verified likes**; lower or unavailable counts are skipped before media downloads. Existing below-threshold tracks remain private. Already saved audio is not downloaded again. Home recommendations draw only from each creator’s 15 most-liked eligible tracks. Published playlists default to most liked first; creator-curated playlists retain their chosen order. Listeners can play the published catalog and create personal playlists, but cannot import or refresh creators.

Audio, cover images, playlist metadata, and job progress are stored in `.data/`, excluded from Git. Tracks survive service restarts. Hiding a track retains its source files and review decision, so a subsequent sync does not republish it.

### Private creator access and automatic updates

A creator does **not** have to sign into Instagram in this prototype: you can prepare a public-link profile in advance. The browser importer uses the developer Mac's Instagram session. This differs from Meta's official authenticated creator API.

After verifying who owns the account, run `npm run admin -- --hosted invite USERNAME` and give that creator the resulting private, single-use access code. In the app they open **Settings → Creator access**. The code expires after seven days; sessions expire after 30 days. Native session credentials are stored in Keychain/Keystore; the browser preview retains them only in memory. `npm run admin -- --hosted revoke USERNAME` invalidates invitations and sessions. Omit `--hosted` only when testing the local service. The server derives ownership from the session: owners can edit their own public profile and main playlist name, manage public playlists, and hide or delete their songs. Deletion records survive later imports. Instagram supplies the default creator avatar. A listener's Profile tab remains a separate, local profile until a creator invitation is claimed. See [creator accounts](docs/creator-accounts.md) for the complete workflow.

```sh
npm run admin -- sync USERNAME auto_songs  # Enable checks; eligible Reels publish automatically
npm run admin -- sync USERNAME review      # Hold all newly imported Reels for review
npm run admin -- sync USERNAME off
```

Enabled creators are checked approximately hourly while the service and connected browser are running. Checks are serialized, refresh the latest two pages, and back off after failures. `admin -- status` and the creator's **Manage my songs** screen show sync status; Instagram login/challenge failures require attention. This is polling, not an instantaneous webhook. After a long outage or a burst exceeding two pages, use a developer import to backfill the full profile.

Every Reel with at least **1,000 verified likes** is eligible, including edits, tutorials, and other non-song Reels. Automatic caption/music classification is disabled. Previously held automatic classifications are republished under this rule; explicit creator/developer hides and deletions remain private. Developers may still choose manual review for an individual creator.

## Scope and limits

- This version runs the importer on your Mac. Browser discovery uses your existing Instagram session through Kimi WebBridge; credentials are not copied into the app or repository.
- Instagram's private web interfaces can change or require login, a challenge, or a cooldown. Import errors are shown and successful tracks are preserved. Public profile access is best effort, not a guarantee that every Instagram account or Reel works.
- Each track contains the audio that actually exists in the Reel, not an inferred full song. The publishing filter described above is metadata-based; it does not transcribe audio.
- Full Reels discovery checks up to 5,000 Reels; the visible-grid fallback stops at 1,000 and is reported as incomplete. Individual downloads have a 100 MB limit, and imports run one profile at a time. Unavailable Reels are reported.
- Production media streams from private Supabase Storage through the public API. The local service can also stream verified archived videos from Storage. Phone offline downloads, self-service creator registration, public listener-playlist sharing, account-based social features, and onboarding remain outside this prototype. Creator-curated playlists have public links. Artist profiles show Instagram follower counts captured during import.
- Background playback, system Now Playing metadata, and transport controls have physical iPhone regression tests. Android device verification remains outstanding.
- Local HTTP and a bundled pairing key are for development only. The hosted service uses HTTPS, private storage, and separate owner/operator authorization. New-Reel ingestion still depends on the developer's browser.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npx expo-doctor
npm run export
```

With the web app on port 8081 and the example profile already imported, `npm run test:ui` exercises playback, seeking, automatic advancement, navigation, search, player dismissal, playlists, themes, square Library artwork, and creator management with isolated fixtures. Server tests cover developer/creator authorization, one-use invitations, filtering, and sync scheduling. These tests do not contact Instagram. See [tests/native/README.md](tests/native/README.md) for native playback verification.

## Code

- `src/app/`: tab stacks, creator access/review, profile/settings/history, and the full player.
- `src/screens/`: shared artist, playlist, and search screens used inside each tab’s stack.
- `src/lib/`: service client, shared library state, native audio queue, and device-local preferences/history (SQLite on native, localStorage on web).
- `server/instagram.mjs`: browser-backed public Reel discovery and metadata retrieval.
- `server/media.mjs`: bounded CDN downloads, FFmpeg audio extraction, and cover generation.
- `server/importer.mjs`: resumable imports, deduplication, cancellation, and partial failures.
- `server/store.mjs`: atomic local persistence; `server/app.mjs`: paired API and seekable media.
- `server/accounts.mjs`: invitation/session hashing and ownership; `server/classification.mjs`: publishing filter; `server/sync.mjs`: periodic creator checks.

iPhone navigation uses UIKit's native Liquid Glass tab bar and bottom accessory via Expo Router Native Tabs. Controls use Apple's `UIGlassEffect` through `expo-glass-effect`; unsupported platforms use plain surfaces without simulated glass. Home has a fixed-size randomized listening card with a continuous queue, swipe-to-skip, and playback controls. Discovery always advances at track end and cannot enable repeat-one. Your Library uses square artwork for all rows and grid tiles, including Liked Songs. Profile avatars remain circular. Home returns to its root; Library preserves the last open playlist and scroll position, including repeated presses. Creator/playlist navigation uses a native horizontal transition; the full player slides up as one layer and supports dragging down to dismiss. Video decoding starts after its entrance, using the poster during motion. Track changes crossfade the mini player. Device Reduce Motion and the in-app setting simplify transitions.

Search opens with the keyboard dismissed and no results or history. Tapping the search field reveals recent searches, or “Play what you love” when there is no history. Tapping a song starts playback in the mini player; tapping that player expands it. Recent searches and listening history are stored on the device and can be cleared in Settings. Settings also offer persistent Dark, Light, and Use device setting appearance options.

## Personal playlists and artists

Tap **+ → Playlist** in Home or Library, enter a name, and choose **Add to this playlist**. Search the published catalog or browse recently played songs, then add songs with the plus buttons. Profile also offers **Manage → Create playlist**. The song options menu and full player offer **Add to playlist**, including creating one from the save screen. Personal playlists support renaming, reordering, removing songs, deleting the playlist, and playback across multiple creators. Saving a song twice does not duplicate it. Liked Songs is always available and cannot be deleted.

Personal playlists and Follow selections are saved on this device using SQLite (localStorage in the browser). They do not require Instagram login and are not Instagram follow actions. Production audio streams from the hosted service.

The artist card and profile show **Coverlane monthly listeners** separately from Instagram followers. This prototype counts distinct anonymous installations that listen continuously for at least five seconds, within a rolling 30-day window. The hosted service stores salted, hashed installation identifiers and their most recent qualifying listening date per artist, with expired entries removed hourly. Instagram follower totals are never used as listener counts.

The current motion uses a native 460 ms horizontal push, a 480 ms player opening / 420 ms dismissal, and a 340 ms mini-player crossfade. Lists use the platform’s normal scroll deceleration. Reduce Motion remains supported. Floating menus use actual `UIGlassEffect` surfaces, selected rows, and Cancel; the save picker uses native iOS form-sheet presentation.

The browser integration suite also verifies both empty search states, Follow persistence, shuffle without restarting playback, discovery, personal playlist creation, duplicate handling, mixed-creator credits, reordering, and renaming across reloads. Browser screenshots verify layout but cannot verify iPhone glass rendering or physical gesture fidelity.

### Video covers and personal profiles

Imported tracks retain a silent MP4 beside their audio and poster. Posters are decoded from that same video, keeping their orientation consistent when a track loads or the app resumes. The active square cover follows audio playback and seeking; offscreen/inactive rows use posters. Existing audio-only imports can recover covers through the developer-authorized `POST /api/video-imports` endpoint with a `profile` body. This runs a resumable cover-only job without changing audio or likes. See [cover orientation and migration](docs/cover-orientation.md) for repairing older grid thumbnails.

The Profile tab initially represents the listener on this device. Name, bio, banner, and avatar persist locally; photo selections are copied out of the picker cache. It retains a banner above compact avatar/name details, Edit/settings/history actions, and manageable playlist rows. It does not confer ownership of an imported Instagram creator. Claiming a private invitation switches this tab to that creator's public-style profile with owner controls.

The CNG plugin `plugins/withSilentVideoCovers.js` applies two SDK 58 compatibility fixes: silent video players leave the shared audio session unchanged, and closing an unregistered cover cannot clear another player's Now Playing handlers or metadata. `plugins/withMusicNowPlayingSession.js` gives the audio queue a dedicated active `MPNowPlayingSession`, preventing AVKit video-cover sessions from displacing music controls. `package.json` opts both `expo-video` and `expo-audio` into Apple source builds; default precompiled frameworks bypass source patches. Revisit these guarded patches when updating either dependency; they fail if expected SDK source changes. Temporary audio diagnostics are not included in the app.

See [branding and upgrade compatibility](docs/BRANDING.md) for the Coverlane rename and retained internal identifiers.
