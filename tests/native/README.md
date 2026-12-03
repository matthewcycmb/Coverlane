# iOS playback regression checks

`npm run test:ios-queue` compiles the actual SDK 58 audio queue after applying
`withResponsiveAudioQueue`. It uses real AVFoundation/KVO with a silent fixture
and a muted player. A 452-song selection must construct only two items; random
selection, previous/next, shuffle continuity, queue wrap, clear and automatic
advancement without JavaScript are checked. The harness stubs only the Expo
bridge and lock-screen metadata dependencies, so also run the phone checks.

`testPhonePlayRespondsToSingleTap` reproduces the large Harrison playlist and
Home play controls. It requires a visible pause state within 1.5 seconds of a
single tap, then checks actual elapsed-time movement and pause/resume. XCTest
tap/query overhead is included in printed response timings; it is not a precise
audio-latency measurement. `tests/player-response.spec.ts` additionally holds
audio requests to verify that a second tap cancels pending playback.

`testPhoneArtistGridAndLibraryResume` checks the current 15-creator catalog,
absence of the two removed creators, three equal-width artist columns, vertical
access to the last artist and profile navigation. It then plays the reported
c1isk3 playlist, pauses, backgrounds/resumes the app, and verifies the paused
position is preserved and a single Play tap advances it again. Captures are
retained for visual inspection; local fault-injection tests cover offline retry
and cancellation without changing the phone's network settings.

These tests exercise the installed Coverlane release with real video covers and audio. They check elapsed-time continuity while backgrounded, Control Center play/pause, the system Now Playing card's transport controls, track metadata, and seeking while paused, two consecutive automatic track advances, player drag dismissal, Library root navigation, menu placement, keyboard focus, and appearance switching. Browser tests cannot catch native audio-session ownership regressions.

Use a paired, unlocked iPhone with Developer Mode enabled, Xcode, and XcodeGen. Install the current app first and keep its paired library service running, with the example AIBEL profile available. The tests play songs and change the current queue; they do not edit the listener profile or playlists. The appearance check finishes in Dark mode. Teardown terminates the app even after failure so tests never leave audio looping. Relaunch the app after testing.

From the repository root, generate the standalone UI test runner in the ignored build directory:

```sh
mkdir -p .data/native-playback
cp tests/native/PlaybackChecks.swift tests/native/project.yml .data/native-playback/
xcodegen generate --spec .data/native-playback/project.yml --project .data/native-playback
xcodebuild test \
  -project .data/native-playback/SongifyChecks.xcodeproj \
  -scheme SongifyChecks \
  -destination 'id=YOUR_DEVICE_UDID' \
  -derivedDataPath .data/native-playback/build \
  -jobs 2 -parallel-testing-enabled NO -allowProvisioningUpdates \
  CODE_SIGNING_ALLOWED=YES CODE_SIGN_STYLE=Automatic \
  DEVELOPMENT_TEAM=YOUR_TEAM_ID
```

The system card check opens Notification Center, where iOS displays the same Now Playing interface used on the lock screen. It does not lock the device or enter a passcode. A physical screen-off check remains useful for release validation.

The iOS 27 compact Now Playing card does not expose its seek bar as an accessibility slider. The seek test anchors a drag to the adjacent transport-control frame and compares the app's position before/after while paused; natural playback cannot make that assertion pass. Notification Center can retain its prior scroll position, so card tests first reveal its top when necessary. Revisit that gesture anchor if Apple's system-card layout changes.

`testPhoneUprightCoversAcrossNextAndResume` uses the hosted AIBEL catalog and compares the visible cover with all four orientations of its video-derived poster. It checks three consecutive tracks, returning from the background, square bounds, and a physical device-orientation change. It catches the original sideways grid-thumbnail fallback even when no view transform changes. Native captures are retained for visual inspection. The media test in `server/tests/video.test.mjs` separately imports a deliberately rotated thumbnail to verify that the actual poster consumed by the app keeps the video's orientation.

`testPhoneDJNatronPlayback` opens the imported DJ Natron playlist, checks the playing title against the hosted catalog, and verifies that native playback advances.
