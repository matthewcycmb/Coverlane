# External content links

Coverlane keeps the content destination when a fan opens a creator profile, song,
creator playlist, curated playlist, or public listener playlist from outside the
app. Creator profile links open that creator’s full playlist in the app. Song
links open and play the specified song; unavailable songs never silently select
another song. Revoked public playlist links show an unavailable state.

## Installed app

The associated domain is `applinks:coverlane.app`, for application
`JBTFJ7JD4R.com.songify.prototype`. The AASA document lives at
`website/public/.well-known/apple-app-site-association`. It covers `/artist/*`,
`/playlist/artist/*`, `/shared/*` and `/open`, and excludes `#web` requests.
Authentication and private playlist routes are not claimed.

Expo Router’s `+native-intent` normalizes external URLs into the public `/open`
screen. A pending destination is retained in SQLite until the account and
onboarding are ready, then delivered through Expo Router. OAuth callbacks keep
their existing handling. New taps on the same song receive a new intent ID.

An incoming link dismisses previous player/share presentations before routing.
Player dismissal animations stop on unmount and only pop a still-focused screen,
so an older animation cannot dismiss newly opened content. Custom-scheme website
fallbacks retain the public route (`coverlane:///artist/...`) for compatibility
with existing installed builds; the new native-intent handler preserves the exact
song or playlist in build 33.

Both Instagram Story payload fields (`contentURL` and `linkURL`) now carry the
real content URL. This replaces the older Konvo App Store placeholder. Copy,
Messages, and other shares use the same canonical content destination. Instagram
controls whether a posted Story exposes these links. A picture’s drawn button
does not itself create an interactive Story link.

## First installation

The user approved an explicit one-tap continuation instead of a paid deferred
link provider. On the webpage, **Open in app** tries the app and offers installation.
**Copy link & get Coverlane** copies only the public content URL before opening
the install destination. If copying fails, the page stays open and offers manual
copying and a separate continuation.

On the first launch, Coverlane checks only whether the clipboard contains a URL.
The native **Paste** control in **Open shared music** reads the URL after the
user taps it. No passive clipboard reads, device fingerprinting, or attribution
service are used. The pending content survives sign-in and process restarts for
seven days. The same paste action remains available on Welcome and in Settings.
The first-launch confirmation uses an ordinary overlay on the navigation surface,
so accepting it does not depend on UIKit modal presentation/dismissal callbacks
during startup redirects.

This requires the copied link to remain in the clipboard. If another app replaces
it during installation, the fan can reopen the original shared link. This is an
explicit clipboard handoff, not automatic App Store install attribution.

## Release configuration

Apple’s Associated Domains capability is enabled for the existing Coverlane App
ID. Build 33 uses a new App Store distribution profile with the domain entitlement;
older builds without that entitlement cannot gain Universal Links through a
JavaScript update alone.

`website/config.json` contains the real Coverlane App Store URL, ID `6840829973`.
While `appStoreReleased` is false, installation uses the existing TestFlight
invitation. Switch it to true and redeploy when the public App Store version is
available. Build 33 is available in the private **Coverlane Device Testing**
group. The public TestFlight invitation still delivers build 24, and the App
Store submission still uses build 13. A public rollout of build 33 or later is
required before new fans using those installation destinations receive this flow.

The URL parser lives in `website/shared/content-links.ts`, shared with the native
app and included in the website’s deployment root. Only approved public routes
and Coverlane hosts are accepted. Tracking parameters and authentication tokens
are discarded. Private listener playlists must first use the existing public,
revocable share-token API.

## Verification

Tests cover canonical destinations, unsafe URLs, OAuth preservation, expiration,
persisted intents, and AASA identity/path configuration. Browser checks cover
mobile and desktop Chrome and WebKit, exact copy-before-install behavior, clipboard
failure, domain association delivery, and safe fallback redirects.

iPhone simulator checks use an isolated account and local media: cold and warm
links, curated and public listener playlists, removed songs, revoked shares,
explicit paste, restart before sign-in, and resumption after account setup. The
Story receiver validates exported profile/song payloads without publishing them.
Playback, scrolling, queue controls, and mini-player responsiveness are also
checked. Physical Instagram posting and an actual App Store installation remain
device/release checks; a simulator cannot establish those third-party behaviors.

Artifacts and the signed package are recorded under `.data/dec6-content-links/`.

### December 6 verification and package

- App and website lint/typecheck passed, as did the production website build.
- 64 app/link/sharing regression tests and 16 website server tests passed.
- All 16 mobile/desktop Chrome and WebKit handoff scenarios passed.
- Eight native scenarios passed: four content-link scenarios in
  `links-stable.xcresult`, and four playback/Story regressions in
  `links-verified.xcresult`. `links-install-final.xcresult` separately verifies
  plain-text clipboard recovery through restart and completed account setup.
- A later simulator run stalled while producing an incomplete result bundle;
  a clean simulator restart and the full four-scenario sequence passed without
  further app changes. Only completed passing result bundles are used in the
  package verification report.
- Build **1.0.0 (33)** is signed for App Store distribution. Its fresh production
  Hermes bundle is combined with the unchanged, verified native archive; guards
  compare native implementations, dependencies, plugins, patches and assets
  against the archive before reuse. The package includes the Associated Domains
  entitlement and new provisioning profile, and passes deep signature validation.
- IPA: `.data/dec6-content-links/Coverlane-1.0.0-33.ipa`.
  Uploaded directly to Apple on December 6, 2026. Apple processing is **VALID**,
  beta review is **APPROVED**, and the build is **IN_BETA_TESTING** in the private
  **Coverlane Device Testing** group. Verified December 7 at 01:47 UTC
  (December 6 locally). The public beta and App Store review submission are
  unchanged. Apple build ID: `bc640d32-64d4-41f6-9f49-2fa42b24460d`.

The website deployment `dpl_EzyoEfcXD3gbRn9B6mrRKZusWxWM` is live at
<https://coverlane.app>. Live checks verified the exact song fallback, safe
rejection of external redirects, song/public-playlist metadata, and updated
player assets. The AASA URL returns `200 application/json` without a redirect;
Apple's association CDN also returns the matching document. Verification JSON,
browser logs, screenshots and the package signing report are kept with the IPA.
