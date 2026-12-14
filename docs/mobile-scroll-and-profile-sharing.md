# Mobile scrolling and profile Story sharing — December 4, 2026

**December 5 update:** Matthew supplied a Spotify recording and requested natural
vertical edge bounce. The earlier no-bounce rule below is superseded by
[the mobile scrolling update](mobile-web-scrolling.md).

## Jumping website dock

The recording shows the mini-player and navigation moving together near the end
of a page, then snapping back. The page used normal document scrolling but left
vertical overscroll enabled. iOS rubber-banding moved the visual viewport and
the fixed dock; the document height was not changing.

A Safari check on a paired iPhone 16e used the website's actual mobile CSS and
fixed-dock structure, with a static, isolated page. Before the fix, scrolling
passed the lower boundary by 86 CSS pixels and the upper boundary by 33 pixels.
The document height stayed at 1,786 pixels throughout. With only
`overscroll-behavior-y: none` added to mobile `html` and `body`, overshoot was zero,
visual-viewport offset stayed zero, and dock alignment varied by less than
0.35 pixels. Ordinary scrolling and Safari toolbar resizing continued working.

The mobile layout regression failed against the old CSS and passed after the
change. Six mobile layout/player-gesture checks passed, including normal
document scrolling, changing viewport heights, safe-area spacing, route changes,
keyboard focus and swiping down to dismiss the expanded player. Desktop-only
runs of those mobile checks are intentionally skipped. The fix adds no scroll
listeners, animation loop or viewport-height JavaScript to production.

The website fix is deployed to `https://coverlane.app`. Staged Home, creator,
Library, JavaScript, CSS and sitemap responses all passed before promotion.
The live creator page then passed dock-alignment checks at viewport heights
844, 664 and 750, at the top, middle and bottom of the document, without
JavaScript errors. Deployment: `dpl_3sXuCvpuGQnNXFhBCgMe1bgmfxbD`.

## Creator profile Stories

The creator menu's **Share profile** action now waits for menu dismissal before
opening a transparent Expo Router sharing screen. The preview uses the creator's
round portrait, name, “Artist on Coverlane” and Coverlane branding, with colour,
portrait and dark backgrounds. It supports expanded previews, link copying,
WhatsApp, Messages, Instagram Stories and the system share sheet. Owned creator
profiles use the current account's edited profile when available.

Profile links use `https://coverlane.app/artist/{username}/`; they contain neither
a song selection nor media credentials. Song and profile sharing use the same
capture, dismissal and destination flow. Profile sharing prepares only images;
it does not start a Reel export or change playback.

Verification:

- Lint and typecheck passed for the app and website. The full iOS JavaScript
  export compiled successfully.
- Six Story helper tests passed, covering public links, invalid colour fallback,
  export dimensions and small-screen preview space.
- The app UI check used isolated account/media fixtures: profile menu → preview,
  all three backgrounds, expanded preview, exact copied link, close/back, and
  existing song sharing passed without JavaScript errors or unexpected requests.
  Sharing controls also fit a 320 × 568 viewport.
- The actual profile card and capture helper ran on a paired iPhone 16e in an
  isolated QA app. Canvas/background exports are 1080 × 1920; the transparent
  sticker is 1080 × 1518. Both card and sticker were visually inspected. The
  original QA app was restored afterwards; the normal app/account was untouched.

These changes are included in iOS 1.0.0 build 25, compiled locally and uploaded
directly to App Store Connect on December 4. The release archive, distribution
signature, production endpoint and matching debug symbols were verified. Lint,
typecheck and 287 application tests passed; one test was skipped. Apple processed
the build successfully and approved it for TestFlight. A separate device-testing
group offers only build 25 through an invitation limited to one tester; the
existing public beta and App Store submission were preserved.

The requested clean reinstall on the iPhone 16e is complete. After confirming
that TestFlight offered build 25, the existing build 21 was uninstalled and
build 25 was installed through TestFlight. The device reports version 1.0.0,
build 25. The cold-launch check passed, and a subsequent screenshot confirmed
the normal player and loaded artwork after the TestFlight introduction.
Lint and typecheck also passed again before the reinstall. Release, installation
and device-check evidence are recorded locally in
`.data/dec4-reinstall/reinstall-status.json` and
`.data/dec4-reinstall/phone-tests/`.

No Instagram Story was published. Instagram's final composer was not exercised
in this task. Source portrait resolution still limits photo detail; text and
card geometry export at full resolution.

Local, ignored verification artifacts are in `.data/dec4-followup/`. The Safari
fixture and its sampling loop are test-only and are not part of the website.
