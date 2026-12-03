# Video selection and Library catalog — December 1, 2026

The reported recording shows the audio clock/duration changing while the Home
title and Reel remain on the previous song. The old video then restarts against
the new audio clock.

## Cause and correction

The prepared-audio optimization copied an Expo `AudioSource` and replaced its
URI with a signed CDN URL. Although `AudioSource` is a Swift struct, Expo's
`@Field` property wrapper is a class. The copy shared its URI field with the
logical queue. Preparing an item therefore also changed the queue's canonical
source identity.

The player compared that identity with the canonical URL of the selected song.
They no longer matched, so the optimistic selection never cleared. Native audio
could advance while React kept the old title, artwork and video. This also
prevented retries from reliably falling back to canonical authorization.

`withResponsiveAudioQueue` now creates a fresh record for the prepared transport
URL and copies the headers/name into independent fields. Canonical queue entries
stay unchanged. The patch is idempotent and applies after dependency installation
as well as to existing native projects.

The React player now acknowledges selection when native confirms ownership,
without waiting for an `isLoaded` event. It follows real automatic advancement
even when an intermediate status was missed. Next/Previous immediately adopt
the live native index. Late statuses from another song cannot clear the pending
selection, overwrite its clock, or mark its playback as healthy.

A related Expo web-preview issue was reproduced while checking the mobile UI:
a preloaded next audio element had already emitted `loadeddata` before the
playlist attached its handlers. Its status stayed unloaded/buffering while audio
played, hiding the video. The dependency patch now initializes readiness from
the element's current `readyState` when attaching those handlers. This does not
change the separate website deployment.

## Library

Personal playlists remain first, with Liked Songs pinned. A full-width separator
and “More playlists” heading introduce all live creator playlists. Both list and
grid views retain separate groups, including an odd number of personal items.
Sorting happens within each group. Catalog entries open their original playlists;
they are never copied into a listener's saved collections. The Artists filter
continues to show followed artists.

## Verification

- Before the correction, native regression testing failed on canonical identity
  mutation; provider tests failed on unconfirmed Next/automatic advancement.
- The native test compiles the installed SDK's actual `AudioSource` declaration
  with reference-type `Field` semantics, replacing the old plain-value stub that
  concealed the bug. It exercises the actual patched AVQueuePlayer implementation.
- Native tests pass for prepared transport URLs, canonical Next/Previous,
  automatic advancement, queue wrapping, retry and expired authorization.
- Throttled native playback passes at approximately 34 KB/s with 500 ms latency,
  a two-second interruption and recovery from a rejected media request. All
  laptop audio tests are muted.
- 220 automated tests pass, along with Expo lint and TypeScript checking.
- Browser checks use a disposable real account and verify all 32 creator
  playlists, personal preservation, the divider, grid layout, sorting and routes.
  Four consecutive real audio/video selections show matching source files,
  titles and moving video clocks, with zero browser runtime errors.
- Local release build 21 compiled, was signed and installed in place on iPhone
  16e, preserving account and playlist data.
- Physical-device checks passed for three successive Next presses, natural
  end-of-song advancement, expanded playback and foreground return. Captured
  images were inspected to confirm the displayed Reel changes with its title.
  The personal/catalog divider also passed in list and grid views on the phone.

Two earlier UI harness attempts were corrected: one tapped through an overlapped
Home control into the mini-player queue, and another queried an iOS slider as
the wrong accessibility element type. These were test-harness failures, not
evidence of the reported defect. The final test scrolls controls clear of the
dock and lets playback reach the end naturally. The defect's failing-before
evidence is the native canonical-identity test and the player-provider tests.

Detailed recordings, screenshots, build/install receipts and final device/browser
results are under `.data/video-next-library/`. No TestFlight upload is part of
this change.
