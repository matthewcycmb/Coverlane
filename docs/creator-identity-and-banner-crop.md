# Creator identity and banner cropping — December 8, 2026

The Home/Library profile button and drawer were reading the saved listener
preferences even when the Profile tab showed the selected creator. They now
share `useActiveProfile`, including the creator's signed avatar URL, name and
username. During creator restoration they show a loading identity instead of
briefly presenting the listener. Accessibility values identify the active
profile too. Listener preferences and playlist ownership are preserved.

Banner selection previously set `allowsEditing: false` and saved the entire
photo. Simply enabling the system editor would still give a square crop on iOS.
The new banner editor supports dragging, pinch and slider zoom, reset, cancel,
and adjusting an existing banner. Its aspect ratio matches the displayed
creator/listener header. It saves a 1200-pixel-wide JPEG after confirmation;
the crop guides and controls are outside the exported view. Native capture
uses the existing `react-native-view-shot` module; web capture uses a canvas.
No native dependency or production API change is required.

The profile editor waits for creator restoration. A photo selection or upload
that finishes after the selected account changes cannot change the new profile.
Failed uploads leave the crop editor open for retry. Native file operations are
awaited before publishing their URI.

## Verification

- `node --test server/tests/banner-crop.test.mjs server/tests/creator-accounts.test.mjs`:
  16 passing tests, including crop bounds, account isolation, restoration and revocation.
- `node scripts/verify-profile-ui.mjs`: six passing UI scenarios against the
  actual components, with local account, API and photo-picker fixtures. They
  cover creator/listener switches, avatar/name updates, restoration, actual JPEG
  pixels and dimensions, zoom/reset, re-cropping, cancellation, failed uploads,
  and account changes while a picker/upload is pending. No live requests.
- The same harness with `--baseline` reproduced both original symptoms against
  the immutable build-42 source snapshot: Matthew in Alice's creator drawer and
  an immediate full-photo upload without a crop editor.
- `tests/native/ProfileIdentityCropChecks.swift` exercises the actual React Native
  components, touch gestures, JPEG capture and file persistence on Matty16E.
  Both tests pass: creator/listener identity switching and banner drag, pinch,
  zoom, reset, save and cancel. Exported JPEGs were read back from the device:
  creator 1200 × 744 and listener 1200 × 754; pixel checks confirm the selected
  regions and that crop guides are absent.
  Its app uses isolated identity `com.coverlane.profilecheck`; account services
  and the image picker return fixture data. It does not edit live profiles or
  replace the user's TestFlight installation.
- `npm run lint` and `npm run typecheck` pass.

Evidence, original recording contact sheets, UI screenshots, exports and test
logs are in `.data/creator-profile-dec8/`. This task changes source only; it does
not submit another TestFlight build.

The native fixture must use `EXPO_OVERRIDE_METRO_CONFIG` with its fixture Metro
configuration: SDK 58's `export:embed --config` does not forward that option to
Metro. Assert that the fixture bundle includes its test service and excludes
the production endpoint before installing. The production entry point never
imports the fixtures.
