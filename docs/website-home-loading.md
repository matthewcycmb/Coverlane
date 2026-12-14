# Homepage loading delay — December 6, 2026

The supplied Safari recording showed the header appearing promptly but music staying behind skeleton cards for about eight seconds. Fresh Chrome and WebKit browser contexts reproduced this. This was a data-loading delay, not a browser-specific tap or scrolling bug.

The homepage streamed its shell early, then waited for the complete catalog. At diagnosis there were 264 stored profiles across 14 sequential database pages, yielding 162 public creators and 13,879 public songs. The initial HTML included 5,062,257 decoded bytes. Browser processing was a smaller part of the delay; most time elapsed before the catalog finished arriving.

Production Vercel functions were actually deployed in `iad1`, despite the website configuration requesting `pdx1`. Supabase automatically placed the catalog function near that caller, while its database is in `us-west-2`. Controlled requests for the identical catalog took 7.3–8.0 seconds to first byte in `us-east-1`, versus 1.8–2.5 seconds in `us-west-2`. Database reads were the main cost; an independent local stage measurement put artwork signing at about 0.47 seconds.

## Changes

- Website catalog requests specify `x-region: us-west-2`. The existing one-time transient-error retry drops the region preference, preserving automatic placement if the preferred region is unavailable. Definite removals and access denials still fail immediately. This follows [Supabase regional invocation documentation](https://supabase.com/docs/guides/functions/regional-invocation).
- `/api/web-library?view=home` applies the existing fresh publication checks, includes every public creator, and returns the top fifteen discovery songs per creator. This matches the selection Home already displayed. Full-catalog engagement totals preserve artist ranking, and date/ID tie breakers preserve song selection.
- The homepage and SPA Home navigation use this compact catalog. Creator pages load a complete, scoped creator catalog; Search and private library pages still request the complete catalog. The browser never treats a discovery sample as a complete catalog or stores it in the complete-catalog session cache.
- Navigation into another creator or a compact discovery view no longer treats an absent playing song as a removal. A fresh complete read covering that song still stops it if removed. Request deduplication and response ordering prevent redundant or stale requests from replacing newer data.

The existing native catalog, bounded database reader, publication checks, and no-store behavior remain in place. No schema or creator-data changes were required.

## Verification

- 23 targeted server tests passed: regional placement and fallback, fresh removals, complete profiles, compact response limits, identical discovery ordering (including ties), and bounded catalog reads.
- 20 Chrome and 20 WebKit scenarios passed across mobile and desktop configurations: streamed startup, retry, no-JavaScript content, creator landing, playback, navigation, complete search results, and removals. Initial test-only failures were corrected: mobile Search was intentionally held behind the deferred response, and a stopped mobile player is removed from the DOM rather than rendered empty.
- Root lint/typecheck, website lint/typecheck, and the production build passed.
- Live checks confirmed all 162 public creators are present, Home has 2,244 discovery songs, and the full catalog retains 13,879 songs. Tony's scoped response still contains 284 songs. Home, creator, search, and player asset URLs returned 200.

Same machine/network, isolated mobile-size browser contexts with empty storage; analytics blocked identically before and after; two runs per engine. Times run from navigation to the visible Play random song button. Artwork readiness was also checked and screenshots inspected.

| Engine | Before | After |
| --- | --- | --- |
| Chrome | 9.807 s / 6.950 s | 3.890 s / 3.058 s |
| WebKit | 6.671 s / 7.079 s | 2.885 s / 2.464 s |

Median time to playable Home fell from 7.015 to 2.972 seconds, about 58%. Decoded initial HTML fell from 5,062,257 to 1,267,719 bytes, about 75%. These are measured fresh-browser results, not a promise of zero delay on every device or network. The database still reads the full catalog internally; this fix removes cross-region round trips and unnecessary transfer/processing in the browser without introducing stale catalog caching.

Artifacts are under `.data/dec6-website-loading/`: recording contact sheet, before/after browser timing JSON and screenshots, live verification results, and a backup of the previous songify function. Diagnostic scripts are kept in this ignored diagnostic directory, not production code.

## Release

Deployed the backward-compatible `songify` Edge Function, verified its compact and complete creator responses, then deployed the website from the repository root.

Production deployment: `dpl_3DawM98KXAsjCFcurk3HHbSYbVAX`, aliased to <https://coverlane.app>. Previous website deployment: `dpl_D2ex3tFgEfxkoytpjPNz91Deu5Es`.
