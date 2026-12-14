# Playlist sharing

The native app's playlist Share action opens a card preview before handing off
to another app. It follows the supplied December 5 Spotify recording, using
Coverlane artwork and branding.

## Flow

- Creator and curated playlists: playlist options → Share playlist.
- Personal playlists: Share button, or playlist options → Share playlist.
- Swipe between the track-list card and the portrait cover card.
- Choose the artwork colour, a fading background, or a dark background. The
  expand control shows a larger preview of the selected design.
- Copy link, WhatsApp, Messages, Instagram Stories, WhatsApp Status, and More
  use the selected playlist. More opens the native image share/save sheet.
- Close, the backdrop, and dragging the handle down return to the same playlist.

Opening a private personal playlist's preview does not publish it. Choosing a
destination calls the existing ownership-checked, revocable sharing RPC. Liked
Songs remain private. Creator and curated links use the existing public website
routes, including the curated playlist identifier.

## Image export and Instagram

The preview uses an independent native export view, so dragging or enlarging the
preview does not crop the exported image. Artwork finishes loading before
capture, with a timeout and a usable fallback for a failed image. More exports a
1080 × 1920 PNG. Stories sends a separate 1080-pixel-wide sticker, a 1080 × 1920
background, and the public playlist URL through Instagram's native Stories
pasteboard/URL-scheme integration. Temporary captures are released after the
handoff or cancellation.

Instagram must be installed and `extra.instagramAppId` must contain the numeric
Meta app ID. The recipient app controls its composer and whether to display link
attribution. Spotify's private integration and Instagram's final UI cannot be
reproduced or certified by a local simulator. Nothing is posted automatically.

## Verification

Run the root checks:

```sh
npm run typecheck
npm run lint
node --test server/tests/playlist-sharing.test.mjs server/tests/story-share.test.mjs
```

`tests/native/PlaylistSharingChecks.swift` exercises the real screens using an
isolated simulator build (`com.coverlane.playlistsharing.qa`). Its local fixture
intercepts backend requests and provides a creator, curated playlist, and
personal playlist without changing a live account. Run the missing-Instagram
check before installing the local Stories receiver, then run the native handoff
check. `tests/native/PlaylistStoryReceiver.swift` is the local receiver; it
validates the actual image dimensions and playlist URL from the native
pasteboard. It is not Instagram and cannot publish a story. Remove it from the
simulator after testing so it no longer owns the `instagram-stories` scheme.

Local build logs, screenshots, captures, and fixture evidence are kept in
`.data/dec5-playlist-sharing/`. This simulator-only fixture must not be included
in an App Store build; production continues to use `expo-router/entry`.

### December 5 verification

- Release simulator build succeeded on iPhone 17e / iOS 26.5.
- Root typecheck and lint passed; all 12 playlist/story tests passed.
- Creator and curated UI flows passed: copy confirmation, card swiping,
  background changes, expanded preview, missing-Instagram error, and dismissal.
- Personal playlist UI flow passed: preview, copy, native image share sheet,
  swipe-down dismissal of that sheet, and return to the original playlist.
- The exported personal playlist image was visually inspected at 1080 × 1920;
  artwork, track names, creator names, and branding were present and sharp.
- Both native Stories handoffs passed, bringing the UI total to five passing
  scenarios. The receiver got a 1080 × 1920 background and the exact public
  playlist URL with each design. Stickers were 1080 × 1470 (cover) and
  1080 × 1130 (track list), with artwork and branding visually verified.

Passing UI reports are `ui-checks-final.xcresult` (creator and curated cases),
`personal-sharing-dismissal.xcresult`, `stories-cover-verified.xcresult`, and
`stories-tracks-verified.xcresult`. The first report also retains the superseded
personal-sheet test query failure; the dedicated personal report passes with
the corrected iOS 26 cell query and header gesture.

The UI runner keeps app animations enabled but bypasses XCTest's unreliable
global animation-idle notification for the transparent React Native modal.
Tests still wait for the event loop and assert the visible UI state. iOS 26
exposes native share actions as cells; dismissal starts on the native sheet's
header. Cross-app tests accept the simulator's first-use Open/Paste prompts.

Simulator signing uses Xcode's simulated entitlements with an ad-hoc identity,
so SecureStore works in the isolated test app. No physical-device installation,
App Store submission, or live-account mutation is part of these checks.
