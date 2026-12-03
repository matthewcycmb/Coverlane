# Coverlane submission preparation

Public metadata was renamed to Coverlane on 2026-11-30. See [branding](../BRANDING.md) and [TestFlight status](TESTFLIGHT.md) for the current release. The preparation record below retains historical artifact names and approval evidence.


Updated November 29, 2026. **Build uploaded and attached.** Subsequent account state now reports the App Store version as `WAITING_FOR_REVIEW`; the checklist below records the earlier preparation handoff. External TestFlight testing has also been configured and submitted for beta review: see [current TestFlight status](TESTFLIGHT.md).

[App Store Connect draft](https://appstoreconnect.apple.com/apps/6840829973/distribution/ios/version/inflight)

## Completed

- App **Songify: Creator Music**, ID `6840829973`, bundle `com.songify.prototype`, version **1.0.0 (2)**. Apple processed the build as **VALID** and it is attached to the draft.
- The supplied waveform S logo is compiled into the app icon; the generated iOS icon is opaque, 1024 × 1024.
- The release uses the live Supabase HTTPS service. The bundled local pairing token and broad arbitrary-load exception are absent. See [deployment details](../supabase-deployment.md).
- Creator account deletion and isolated App Review creator access are implemented. Demo credentials are entered in App Store Connect; secrets are not in tracked documentation.
- Review contact information is supplied. **Review notes were retained verbatim at Matthew's explicit request.** Do not overwrite them with the earlier `metadata.json` draft text.
- Metadata, support/privacy URLs, category, copyright, and free price are configured. Mac and Vision Pro availability are disabled. Matthew selected Worldwide: all 175 current territories and future territories are selected; the current price is verified as 0.0. Manual release is verified through Apple's API; approval will not automatically release the app.
- Privacy declarations are published: Name, Email Address, Photos or Videos, Audio Data, Customer Support, Other User Content, User ID, Device ID, Product Interaction, Other Diagnostic Data, and Other Data. Declared linked to identity; no tracking. Functionality is the purpose, with analytics also declared for monthly-listener identifiers/interactions. Local-only listener profiles/playlists/search history are not declared as off-device collection.
- Privacy policy now describes Supabase, creator accounts, deletion, and actual retention. Privacy choices URL is saved. Marketing download/banner references now use Songify's own App Store ID.
- Age questionnaire uses Matthew's clarification: occasional explicit lyrics/suggestive themes, no nudity/graphic sexual content, drugs, or violence. Current App Store rating is **13+ in 171 territories**, with higher regional ratings. Apple shows a legacy 9+ classification on operating systems earlier than version 26; this is not an in-app age-verification mechanism.
- Non-exempt encryption is false in the binary and in Apple's processed build. No custom encryption implementation is bundled; the app uses OS networking/secure storage.
- Build installed in place on Matty16E. Existing local profile and playlists are retained.

## Remaining before submission

1. **Screenshots:** Matthew will attach the final store screenshots. `supportsTablet` is enabled; supply each required iPhone/iPad display set shown in App Store Connect.
2. **Content/source rights and territories:** Matthew confirmed creator permission alone, without written documentation. The catalog includes covers. Apple's Content Rights field remains unset because permission for the recordings alone does not establish every necessary underlying-song, video/artwork, or source-service right. Establish the rights for the selected worldwide distribution before certifying the declaration.
3. **Release operations:** Confirm the curated-catalog moderation/report-handling process and any regional business declarations for the territories selected. The current app links to copyright/reporting support; the songs-only heuristic does not review lyrics or every video frame. No claim of App Review approval is made.

Optional accessibility claims remain unselected until formally audited. No paid feature or subscription is configured.

## Evidence

- `.data/previews/round9/app-store-verification.json`: processed/attached build, manual release, unchanged review notes.
- `.data/previews/round9/upload.log`: Apple upload succeeded. Non-blocking warnings concern missing precompiled React/Hermes framework symbols and the April 2027 SDK deadline; this November 2026 upload is accepted. App crash symbolication for those frameworks is limited until matching dSYMs are supplied.
- `.data/builds/Songify-1.0.0-2.xcarchive`: preserved release archive.
- Typecheck, lint, 24 server tests, separate Edge Function typecheck, and live hosted access/streaming/deletion checks pass. Eight focused access-control regressions also pass after the final backend changes.
- Website suite: 46 initially passed; two old placeholder-app-ID expectations were updated to Songify's ID and both reruns passed. Public policy/support deployment succeeded.
- `.data/native-checks/round9-hosted.xcresult`: two physical iPhone checks passed with zero failures: hosted background playback and native seek/remaining-rail/square-liked-artwork verification. The runner was removed and Songify relaunched standalone.

## References

[Apple build upload](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/), [age ratings](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/), [privacy definitions](https://developer.apple.com/app-store/app-privacy-details/), [content/source rights](https://developer.apple.com/app-store/review/guidelines/#intellectual-property).
