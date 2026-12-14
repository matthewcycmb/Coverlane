# Mobile web scrolling — December 5, 2026

Matthew clarified the requested behavior with a 1.73-second Spotify mobile-web
recording: content carries momentum, stretches beyond the top edge, and returns
smoothly. The page must not stop abruptly at the boundary. This supersedes the
December 4 decision to disable vertical rubber-banding to prevent dock movement.

## Change

At phone widths, `website/src/styles.css` explicitly assigns vertical scrolling
to the document (`html { overflow-y: auto }`). The body has visible overflow and
passes gestures to the document. Both allow native vertical overscroll; the
browser supplies the elastic motion without custom drag handlers or timers.
Horizontal overflow remains blocked. An open dialog or expanded player still
temporarily locks the underlying page, and closing it restores scrolling.

The initial report of a completely locked page did not reproduce in fresh
Chrome or iPhone Safari sessions. The later recording identified a distinct,
reproducible mismatch: the global `overscroll-behavior-y: none` rule deliberately
suppressed the elastic edge motion. The final change removes that suppression.

## Verification

- Website build, root and website lint, and both TypeScript checks pass.
- Ten Chromium mobile tests pass, including actual finger swipes on Home,
  creator profiles and playlists, swipes beginning on fixed bottom controls,
  viewport changes, return from the bottom, and scrolling after dialog/player
  dismissal.
- Five WebKit mobile layout and dismissal tests pass. Five Chrome-protocol
  touch tests are intentionally skipped in that engine; synthetic DOM touch
  events are not treated as proof of native scrolling.
- A separate signed XCTest runner exercises Safari on a physical iPhone 16e.
  It uses the real web bundle with a small isolated catalog and records scroll
  positions every animation frame. Test artifacts are private under
  `.data/dec5-mobile-swipe/`; no test routes or instrumentation ship to production.

The phone test checks fast swipes at both boundaries, ordinary scrolling, and a
settled return to zero. The exact overshoot distance depends on finger velocity
and browser chrome. Instagram uses the same page CSS, but its in-app browser is
not directly controlled by this XCTest runner.

The physical test passed on all three routes. Frame sampling recorded native
overshoot of 80–86 CSS pixels past the lower edge, and each route returned to
`scrollY = 0` after swiping back to the top. Horizontal displacement stayed zero.

## Release

Production deployment `dpl_AmH82AVXXp5f4ZTZqANfa1ai8NSr` was promoted to
`coverlane.app` after verifying populated server functions and HTTP 200 responses
with the expected content for Home, an artist profile, Library, JavaScript, CSS,
and the sitemap. The deployed stylesheet matches the tested build byte for byte.
Post-promotion checks rendered Home, Aibel's profile, and Aibel's playlist in
Chromium and WebKit on `coverlane.app`. All returned HTTP 200 with vertical
overscroll enabled and normal document scrolling; Chromium also received actual
touch input. The temporary local test servers were stopped afterwards.
