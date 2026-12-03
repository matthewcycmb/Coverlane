# Cold artwork and scroll headers

## Diagnosis

The supplied profile recording shows text rendered while the avatar, banner and song thumbnails stay blank for about eight seconds. Each native React Native Image used a no-store media URL that performed a database access check, a Storage signing request, and a client redirect. Warm in-process loads hid that cost; there was no explicit persistent image cache or saved startup catalog. Playlist list windows could also request many offscreen covers.

The playlist header used a boolean at scroll offset 260: its background changed immediately from transparent to black and its title mounted at the same moment. Creator profiles had the same boolean pattern.

## Changes

- The hosted catalog prepares creator avatars/banners and the top 15 covers per creator in one Storage batch. Custom playlist cover images are included too. Five-minute URLs are reused while valid; each response filters the manifest against the current public catalog. The private bucket and authenticated fallback routes remain intact. Signing failures fall back without removing the catalog; signing has a bounded 1.5-second request timeout.
- Expo Image handles avatars, banners, grid tiles and song covers with memory/disk caching, stable keys across signed-URL rotations, high-priority hero images, and a 120 ms image transition. Mutable profile photos include their profile revision in the cache key. Invalid prepared URLs recover via the authorized media route.
- A versioned, API-specific public catalog snapshot restores immediately on relaunch and is replaced by the fresh server result. Expired image links are discarded when reading the snapshot. Cache failures do not prevent startup.
- Playlist/profile header backgrounds fade continuously with native scroll events. Buttons keep their original position and their glass surfaces are never faded as a group. Playlist background opacity is 0, .25, .5, .75, 1 at offsets 180, 220, 260, 300, 340, and reverses identically.

## Measurements and regression checks

Measured against the hosted service on this Mac; these are image transfers after catalog data, not a guarantee for every network:

| Request | Before | First measured pass after | Subsequent passes after |
| --- | --- | --- | --- |
| xnxvyn avatar (7 KB) | 1,855 ms | 345 ms | 29–39 ms |
| First song poster (38 KB) | 1,709 ms | 426 ms | 43–44 ms |
| Second poster (30 KB) | 1,755 ms | 488 ms | 35–85 ms |

The catalog gained 262 prepared image URLs (about 127 KB). Measured catalog responses were 2.85 seconds immediately after deployment, then 389–423 ms. It does not sign all 2,441 track covers on startup.

The regression suite failed on the original cold-image source, relaunch snapshot and binary header behavior, then passed after the fixes. Eight browser checks cover prepared image URLs, cache-first relaunch, removed creators, rejected image URLs, continuous playlist and profile header opacity, numeric song-row taps, retained playlist/island navigation, and replacing repaired artwork in playback/search/history. All 67 server tests, lint and typecheck pass. The signing cache also has regression coverage for expiry and concurrent requests. Browser audio remained muted.

## iPhone verification and delivery

EAS build `d67d054a-729d-4ced-b0bb-7223d27534c0` completed successfully. The unsigned archive's build-number metadata was aligned to the assigned build 14 before signing; application code was not rebuilt locally. The installed app is Coverlane 1.0.0 (14), bundle `com.songify.prototype`, with the public HTTPS endpoint, Expo Image native module, and existing responsive audio-queue patch verified. Signature validation passed. Existing app data was preserved.

`testColdArtworkAndRelaunch` passed on the physical iPhone 16e. It checks actual banner/avatar/album-cover pixels, scrolls up/down while asserting the back button stays fixed, terminates the app, and repeats. All six screenshots were inspected. The first pass used the new Expo Image cache; no SDImageCache directory existed before installation. Afterwards the phone had 57 cached images. Native timing includes XCTest automation/screenshot overhead and is not used as an app-launch benchmark.

The live browser check measured all three first-screen images ready about 557 ms after catalog response on a fresh context and a complete cached profile on relaunch in about 405 ms, including browser app startup. These measurements vary with network/device conditions.

Diagnostic measurements and captures are in `.data/previews/round17/`; native results are in `.data/native-checks/round17-artwork.xcresult`. The App Store/TestFlight submissions and review notes were not modified in this task.
