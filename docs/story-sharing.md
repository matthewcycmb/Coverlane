# Song story sharing

Reference: `ScreenRecording_12-01-2026 15-57-22_1.MP4` (11.39 seconds).

## Flow

1. Share from Now Playing or a song's ellipsis menu. Keep the selected song fixed even if playback advances.
2. Fade the stationary screen's dim layer while a rounded panel slides up. Show a portrait preview with a square cover, title, artist and Coverlane mark. Select video/artwork, blue, or a darker gradient; expand the preview.
3. Copy the canonical Coverlane song link, open Messages/WhatsApp, or use the system share sheet. Stories transfers the background and a separate transparent PNG sticker to Instagram's real composer. Publishing remains the user's action.
4. Dismiss by dragging the handle, tapping outside, close, or the platform back action. Preserve the player/queue. Respect Reduce Motion and safe areas.

There is no verified lyrics dataset in the catalog. Do not label captions as lyrics or create a fake lyrics tab. Instagram requires Coverlane's registered Meta App ID. Never substitute another app's ID or claim posting succeeded when only the editor opened.

## Verification

- Unit checks: canonical links, recipient-safe URLs, backdrop choices, export bounds and app-ID validation.
- Native export: upright 9:16 video, at most 15 seconds, with the selected song muxed into the otherwise-silent Reel preview. No audio-session takeover; separate transparent card and background.
- iPhone 16e: both entry points, correct artwork/title, background switching, expand/close, swipe dismissal, Copy Link, system sheet cancellation, Instagram draft handoff and return, playback state preserved.
- Lint, TypeScript, production JS bundle, local Xcode device build, signing and install in place. Matthew requested local compilation after the EAS free iOS quota was exhausted.

## External setup

`expo.extra.instagramAppId` is the registered **Coverlane** Meta App ID, `1842997200311623`. Its saved iOS bundle ID is `com.songify.prototype`; the privacy, terms and deletion links point to Coverlane. This identifier is public; no Meta secret or account token belongs in the app. Schemes/package visibility are configured by `react-native-share` in `app.json`.

## Checks completed before device installation

- 189 Node tests, lint and TypeScript pass.
- iOS production JavaScript/Hermes export passes.
- A real hosted Reel exports through the Swift implementation as 720×1280, 15 seconds, with one audio track. Its orientation was visually checked; no laptop audio was played.
- Browser checks pass for song-menu navigation, the canonical copied URL, themes, expansion, closing to the original playlist, a clear native-only message on web, and a 320×568 viewport. Screenshots were inspected.
- The SDK 58 development env-module loader reloads `.env.local` even with `EXPO_NO_DOTENV`; the browser check runs Metro with `--no-dev` and the public API environment to match release configuration. No local API fallback was added to release code.
- Evidence: `.data/story-sharing/`, `/tmp/coverlane-story-{tests,types,lint,bundle,native-export}.log`. Native device results are recorded after installation; browser results do not verify the Instagram composer.

References: [Meta Stories](https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories), [Expo SDK 58 captureRef](https://docs.expo.dev/versions/v58.0.0/sdk/captureRef/), [react-native-share](https://react-native-share.github.io/react-native-share/docs/share-single).

## Installed and verified on iPhone 16e

Version **1.0.0 (17)** was built with local Xcode, signed with Matthew’s existing Apple development identity, and installed in place on December 1. No EAS build quota or paid upgrade was used. The public API endpoint and native modules were verified in the signed bundle; Apple Sign-In entitlements remain present. This is the phone development build; this task did not upload a new TestFlight artifact.

Final physical-device checks passed:

- `testInstagramStoryDraftHandoff`: Instagram receives the upright video and separate Coverlane sticker, reaches its real editor, and returns to Coverlane. The installed Instagram version first displays its native trim screen; Done leads into the editor. No Story was published.
- `testStoryThemeSelectionRemainsConsistent`: blue stays selected and visually centred before and after expanding/collapsing. The failing-before screenshot regression reproduced a controlled `contentOffset` update competing with animated `scrollTo`; carousel positioning now has one owner.
- `testStorySharePanelAndPlayer`: song ellipsis → preview, copied link, native More sheet, cancellation back to preview, Messages link attachment, WhatsApp handoff, Now Playing → preview, drag dismissal, unchanged paused playback position. No message was sent.
- UIKit’s system-sheet dismissal tap was reaching the underlying React backdrop. The panel now consumes that dismissal gesture instead of closing both layers.

Evidence: `.data/story-sharing/final-device-tests.xcresult` (Instagram case), `theme-regression-before.xcresult`, `theme-regression-after.xcresult`, and `panel-player-verified.xcresult`. The final browser run passed all five checks with zero page errors, and all disposable Story QA users were removed. A temporary Supabase timeout interrupted one cold-start run; later physical-device and browser runs completed successfully. Lint and TypeScript pass; 189 Node tests and the production Hermes bundle passed.

Regenerable caches/obsolete packages totalling approximately 7.87 GiB were removed to make room for local compilation; see `.data/story-sharing/storage-cleanup.json`. Source files, recordings, Xcode archives, simulator app data and the phone’s account/library were retained. The tested signed app is `.data/story-sharing/device/Payload/Coverlane.app`.

A final pixel-based return-to-player check also passed (`return-cover-before.xcresult`). One earlier screenshot showed a black paused cover at 0:00; extracting the source Reel’s first frame confirmed it is black in the media itself, while its one-second frame contains the performance. No additional player code change was needed.
