# Story links, profile artwork, and creator refresh

December 6, 2026. These changes are included in TestFlight **1.0.0 (34)**, approved and available in the existing Coverlane Device Testing group. Build 33 does not include them.

## Diagnosis and changes

The black area above Nove’s profile Story card came from letterboxing baked into the square Reel poster. The decorative portrait background now uses a centered 2× crop with blur, inside a clipped, noninteractive layer. The creator’s sharp banner, avatar, text and statistics remain separate. This is shared by all creator profile Story previews and exports.

Manage songs’ **Refresh status** already made real requests: it reloaded creator access and the selected creator’s saved catalog/sync status. It did not start an Instagram scan. The email-grant account store caught network errors for background refreshes, preventing the manual button from detecting failure; the button also had no visible success state. Manual refresh now propagates errors, shows its loading state, prevents duplicate requests and confirms completion. Offline failures retain the existing songs and allow retry. Background refreshes retain their nonthrowing behavior. The help text explains that new Reels are checked automatically.

## What Instagram permits

The public [Meta Sharing to Stories documentation](https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories/) describes background image/video, sticker-image, colors and app ID. It does not document an API that creates an interactive Link sticker or makes arbitrary card pixels clickable. A bitmap’s rendered “Open playlist” text cannot itself carry a hyperlink.

[Meta’s guidance](https://www.facebook.com/business/learn/lessons/make-ig-posts) directs users to the Instagram Story **Link sticker** for a destination URL. That is the supported workflow implemented here: share the card, open Instagram’s sticker tray, choose Link, paste, then position that sticker over the card before publishing. Instructions are shown before handoff, in the device’s app language. Cancel keeps the share panel open.

Build 33 already supplied the correct content URL in both `contentURL` and `linkURL`. Adding those same fields again would not fix the reported behavior. They remain best-effort attribution, without promising that Instagram renders them. The [upstream SDK issue](https://github.com/facebook/facebook-ios-sdk/issues/2559) also reports attribution-link uncertainty. Spotify’s [announced Instagram integration](https://newsroom.spotify.com/2025-08-21/spotify-takes-instagram-sharing-to-the-next-level-with-audio-previews-and-real-time-listening-notes/) is not evidence of a generally available public API for identical interactive cards.

## Clipboard fix

On iOS, react-native-share writes Story assets with `UIPasteboard.setItems`. That replaces a separate prior clipboard write. Writing plain text after handoff would instead risk erasing assets before Instagram reads them. The native patch adds UTF-8 text and URL representations to the **same pasteboard item** as the Story assets, atomically. Existing Instagram-specific representations remain intact. The [Apple pasteboard API](https://developer.apple.com/documentation/uikit/uipasteboard/setitems(_:options:)) supports items with multiple representations.

`withInstagramStoryLink` applies the patch during iOS prebuild and postinstall, is idempotent, and fails if the expected source anchor changes. It requires a fresh native build; replacing only the JavaScript bundle in build 33 is insufficient. Android copies the URL before the native intent. Both Story components use the same helper, covering songs, profiles, creator playlists and personal playlists, with their existing canonical content URLs.

## Verification and limits

Evidence is in `.data/dec6-story-links-refresh/`. Account-store regression tests reproduce the previously swallowed manual error, verify retry, preserve offline data and clear revoked access. Native checks use isolated fixtures and a receiver app that cannot publish Stories.

Verified results:

- TypeScript and app lint passed; all 33 focused Node tests passed.
- Song and playlist guide/handoff tests passed in `ui-checks.xcresult`.
- Refresh loading, disabled duplicate action, changed data, visible error, preserved songs and successful retry passed in `ui-verified.xcresult`.
- Profile expansion, the cropped background, guide cancellation/reopening and image handoff passed in `profile-verified.xcresult`. The original letterboxed Nove poster was used. Background output is 1080 × 1920; the transparent sticker is 1080 pixels wide.
- Five native pasteboard cases passed: profile, song, creator playlist, personal playlist and song video. Each retains its original media and exact URL as both text and URL in one pasteboard item. The unpatched version reproduced the missing pasteable URL. Image comparison uses decoded pixels because UIKit re-encodes PNGs.
- The patch is idempotent and rejects an unrecognized upstream source shape. The isolated simulator bundle was restored and the temporary receiver removed after verification.

The iOS clipboard harness compiles the actual patched `InstagramStories.m`; minimal React conversion stubs pass already-normalized input strings and URLs through. UIKit performs the real pasteboard writes and reads. A separate existing simulator host runs the updated app JavaScript for visual and interaction checks. This is not a newly archived full production binary.

The complete published-Story interaction still requires a real Instagram account/device and a manually placed Link sticker. No test publishes on the user’s behalf.

## TestFlight release verification

A fresh native Release archive was subsequently built for **1.0.0 (34)** after reclaiming regenerable simulator and dependency caches. It compiles the patched Instagram sharing implementation and includes the tested production JavaScript. The native binary, dSYMs, distribution signature, production endpoint, English/Korean resources, content-link entitlements, and absence of QA fixtures were verified. Lint and typecheck passed again, and the packaged source hashes match the tested source.

Apple accepted the upload, processed it as **VALID**, approved external testing, and reports **IN_BETA_TESTING** in the existing Coverlane Device Testing group. These states, build-specific notes, notification settings, package checksum, and unchanged App Store/public-beta settings were read back at **2026-12-07 03:02 UTC**. The release evidence and signed package are retained under `.data/testflight-story-links-dec6/`. See [TestFlight delivery](app-store/TESTFLIGHT.md).
