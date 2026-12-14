# Website song switching — December 7, 2026

The supplied Safari recording used guest previews and contained two silent gaps
of 0.92 and 1.32 seconds. The player requested preview authorization and media
only after each tap. Its existing next-song preparation excluded guests and,
for signed-in listeners, cached only the authorized URL.

`website/src/player.ts` now prepares the next queued song after the current audio
starts playing. `website/src/audio-preload.ts` holds one complete next audio file
up to 2 MiB and hands it to the existing audible HTMLAudioElement as a Blob URL.
This keeps the same audio element and its user-gesture permission across switches.
Larger files, unfinished downloads, errors and Data Saver use ordinary streaming;
the player never waits for a speculative download to finish.

Downloads have a ten-second timeout, are cancelled when replaced, and are bounded
even when Content-Length is absent. At most one prepared Blob and one currently
playing Blob are retained. Queue changes update the prediction, and auth changes
clear both URL and audio caches. Expired authorizations are never reused for a new
selection. Warmup neither plays audio nor records a listen. The 30-second guest
limit remains enforced.

Storage does not expose Content-Range to browser JavaScript through CORS. A Range
prefetch was therefore rejected by the initial implementation. The final version
uses an ordinary GET, rejects oversized responses at the headers and also checks
the byte count while reading.

## Verification

- Actual Chrome mobile-viewport playback of the same first three jaydenspiano
  songs, against the real preview service: subsequent switches fell from
  **570 / 743 ms to 57 / 136 ms**, about **85% less waiting** on average. The
  improved switches used ready Blob URLs and had no failed network requests.
  These include browser automation's click overhead, are a small sample, and
  do not promise the same timing on every connection. First-song startup still
  needs authorization and a download (1.34 seconds in the final measurement).
- The regression failed before the fix because the next preview was never
  downloaded. Final Chrome mobile/desktop checks: **25 passed, 1 skipped** (the
  desktop skip is an intentionally mobile-only viewport test). They exercise
  actual audio, buffered pause/resume, rapid changes, automatic next, preview
  limits, offline use of a prepared song, failed/oversized prefetch fallback and
  authentication isolation.
- Root and website lint/typecheck passed. The production build's player bundle
  matches the local tested bundle (ignoring the build wrapper's strict directive).
- Safari automation was unavailable: system Safari has remote automation off,
  and the separate WebKit test browser could not fit on this Mac. Its temporary
  download and failed installations were removed. No iPhone/Safari-engine pass
  is claimed.

Private timing logs and the recording analysis are in `.data/web-switch-dec7/`.
Deployment: `dpl_HpShCBjuw9ZgrFqsp2MsvFXWqZWN`.
Promoted to `https://coverlane.app`; a repeat against the actual published site
(no local asset overrides) measured **65 / 138 ms** for the two switches and
1.05 seconds for the initial song. Both switches used ready Blob URLs. The live
creator page rendered all 53 tracks, with no automatic privacy popup, and its
player bundle hash matched the tested build. Home, artist, library, privacy and
sitemap route checks passed.

Focused regression command:

```sh
npx playwright test --config website/playwright.config.ts playback-transitions guest-preview --workers=1
```
