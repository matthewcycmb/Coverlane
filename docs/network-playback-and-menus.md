# Playback, startup and menu verification — December 1, 2026

This update removes `_leishaa_m` (Leisha), `votientai91` (古月放元), `thezachloizou` and `harrison.saltzman`. Both hosted and local removal markers are set; all four hosted profile routes return 404 and their sync-source rows are gone. The current public catalog has 32 creators and 4,027 tracks. Personal playlists and accounts were retained.

## Diagnosis and changes

- Three original audio requests spent **9,441 / 1,692 / 10,667 ms** obtaining an authorized media redirect, followed by **340 / 289 / 340 ms** fetching 64 KB of audio. This measures the network path, not total button-to-sound latency.
- The library now includes five-minute signed Storage URLs for the top 15 eligible tracks per creator. Opening an artist playlist prepares the rest in the background; the tested 81-track playlist prepared in 575 ms. The native logical queue retains canonical URLs and resolves each new AVPlayerItem against its own expiry, so an old queue cannot strand Next on expired credentials. Hidden/deleted/unqualified tracks are excluded, the bucket remains private, and preparation never blocks Play.
- New native items start with a one-second forward-buffer preference, increasing to ten seconds when playing. Likely selections are warmed in advance. Video preparation yields to buffering audio and no longer speculatively downloads a second Reel alongside first playback. Existing bounded reconnect, position preservation and pause cancellation remain intact.
- Cached encrypted account state and cached onboarding now restore before token/database refreshes. A transient Supabase `INITIAL_SESSION(null)` does not falsely sign out an account that remains in Keychain. Genuine sign-out/new-account events win over late disk/network responses. The opening fade keeps its original 600 ms fade-in, 650 ms hold and 720 ms fade-out regardless of network completion. A missing local account still has an explicit connecting/retry view rather than a black screen.
- The shared Liquid Glass sheet now translates one measured panel distance. Body drags work at the top of the scroll content; scrolling inside longer menus is preserved. The dim layer fades independently of layout and follows dismissal. Short drags return to position; successful drags continue from the finger's release point. Deferred actions run after dismissal.

## Evidence

- Original native menu-body drag regression **failed**, then **passed on iPhone 16e**. Short-drag cancellation, Cancel and a post-dismiss sharing action also passed.
- Original browser launch regression **failed** with delayed onboarding requests. It now passes with delayed account data, an offline catalog, and an expired token with refresh requests blocked. The final browser run reported no page errors; cached Home was visible within 2,567 ms of a full browser reload (includes JavaScript startup plus the unchanged animation).
- Prepared first-byte requests measured **497 / 56 / 40 ms**. These are prepared CDN reads, not a promise of instant playback for uncached media or an unavailable network.
- The exact patched AVQueuePlayer passes native queue/expiry tests and a local network harness at approximately **34 KB/s**, **500 ms request latency**, plus a **two-second delivery interruption**. Playback advances and a Pause issued while the request is pending stays paused when bytes arrive. Audio is muted on the laptop.
- A physical iPhone check verified a single song tap produces advancing playback and Play/Pause remains responsive. The test's tap-to-visible-advancing-player interval was 3.88 seconds including XCTest input/transition overhead and waiting for the whole-second time label; it is not an audio latency benchmark.

Machine-readable evidence, device results, screenshots and pre-change measurements are under `.data/network-polish/`. Scripts: `scripts/verify-network-polish.mjs`, `scripts/test-ios-audio-network.mjs`, and `scripts/test-ios-audio-queue.mjs`. The startup-cache, prepared-playback, video-pool and existing recovery tests protect the underlying regressions.

Local Xcode build 18 retains Apple sign-in, lock-screen audio, the native queue and Story sharing. No Expo paid build or subscription is used. Final installation and verification receipts are stored with the evidence above. The final signed build passed all three physical-device checks in `release-device.xcresult`; the full automated suite passed 198 checks, plus TypeScript and lint.
