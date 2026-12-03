# Coverlane branding

Coverlane is the public product name as of 2026-11-30. The app, website, creator share links, policies, App Store metadata, and TestFlight groups use this name.

- Website: https://coverlane.vercel.app/
- Creator profiles: https://coverlane.vercel.app/artist/{instagram_username}/
- Existing public TestFlight invitation: https://testflight.apple.com/join/dhdDe69J
- App icon and launch image: `assets/icon.png`
- Website logo and browser icon: `website/assets/coverlane.png`

## Upgrade compatibility

The iOS bundle ID and Android application ID remain `com.songify.prototype`. The EAS project ID, Apple app ID, old `songify` URL scheme, stored preference/session keys, backend route, database/storage identifiers, and environment-variable names remain stable. Renaming these implementation identifiers would risk breaking installed apps, saved libraries, authentication, or published music. The app also accepts the new `coverlane` URL scheme.

Old `songify-profile.vercel.app` links redirect to the matching Coverlane path, retaining track/query parameters. Historical build records, native patch sentinels, source file paths used by existing tools, and Apple review notes are deliberately retained.

## Icon

Created using the built-in image generation tool, adapting the existing blue-and-black S icon into a clear waveform C. Final prompt: “Edit the existing music-app icon to a single unmistakable capital C, open on the right, with rounded waveform notches on its inner contour. Preserve the blue square background, solid black silhouette, bold rounded geometry, generous margins and small-size legibility. No words, mockup, border, shadow, or extra letters.”

The original supplied icon is preserved in the private rebrand backup. Generated source: `/Users/matthewchan/.codex/generated_images/01a228fc-95b5-72c1-8fd0-3c4763c177f8/exec-a0d98ee9-a85b-4bb0-a3d0-aae57cde3cea.png`.
