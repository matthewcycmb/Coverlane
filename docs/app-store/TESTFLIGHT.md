# Coverlane public TestFlight

- Public invitation: https://testflight.apple.com/join/dhdDe69J
- App: **Coverlane**, Apple app ID `6840829973`.
- External group: **Coverlane Public Beta** (`4043bf00-8c75-40f5-bcea-1182308e0fb7`). The invitation remains enabled, with no tester criteria or tester limit.
- Internal group: **Coverlane Internal**.

## Latest private TestFlight delivery — build 43

Build **1.0.0 (43)** was uploaded directly to App Store Connect on December 8, 2026.
Apple accepted delivery `02498c76-a3bc-443e-819d-e70e96928dfa` and reports
**VALID**. It is assigned to **Coverlane Device Testing** with automatic tester notification
enabled. TestFlight state: **IN_BETA_TESTING**; beta review:
**APPROVED**. Final readback: `2026-12-08T19:54:06.662Z`.
Apple build ID: `02498c76-a3bc-443e-819d-e70e96928dfa`. Existing public beta membership, App Store release
selection and review notes remain unchanged. The only upload warning is the
future April 2027 requirement to use the iOS 27 SDK.

Creators can select a phone video, add the song title/original artist and cropped
artwork, then upload and publish through the private media pipeline. Transfer can
resume after leaving the app. Processing continues on the server. Push is active:
“Your cover is ready 🎶” opens the published cover’s Story preview. A native token
registration loop discovered during device testing is fixed.

- Package: `.data/testflight-uploads-dec8/Coverlane-1.0.0-43.ipa`.
- IPA SHA-256: `d89d407243f0bd93906a1660073b8a090aae6d6b530694cbbf5621f7b0339976`.
- Production bundle SHA-256: `df951a7963e55b941728e103423b47a2e81b69614a92f0e37bbf2bd583b15fe7`.
- All 198 bundled project source files match the workspace. Matching native code
  from build 42 is retained; distribution signing, production push entitlement,
  production endpoint, and all 16 native binaries passed artifact verification.
- Lint, typecheck and ten focused tests passed. Matty16E verified real Photos
  selection/crop, a 30-second HEVC upload, pause/resume, publication, physical push
  delivery/tap, and native Story export to its Instagram link prompt. No Story
  was posted. The upload test used an isolated private creator and context wrapper.
- The exact production JS bundle passed three cold launches and signup navigation
  under an isolated development identity. The launch test first encountered the
  saved-link prompt created by our Story test; dismissing it fixed the test.
- Synthetic backend data, the two test Photos assets, and temporary phone apps
  were removed. No EAS cloud build was used.

Private release evidence: `.data/testflight-uploads-dec8/`, including
`native-verification.json`, `package-verification.json`, `cold-final.xcresult`,
`push-final-events.json`, `final-published-status.json`, and `qa-cleanup.json`.

## Previous private TestFlight delivery — build 42

Build **1.0.0 (42)** was uploaded directly to App Store Connect on December 7,
2026. Apple reports **VALID**, **APPROVED**, and **IN_BETA_TESTING** in the existing
one-person **Coverlane Device Testing** group. Final readback: `2026-12-08T01:03:55.475Z`.

The welcome screen now uses a larger Coverlane logo, matching outlined Google
and Apple buttons, and removes the Open shared music row. Song Stories prepare
while the preview is open and retain the selected export for repeated shares.
Prepared shares reached the link prompt in about 1.65 seconds on the paired
iPhone; an immediate first tap can still wait for preparation. Export quality,
music and transparent video support are retained.

This also fixes the pre-logo startup crash by restoring six missing native
image frameworks. Future native builds embed those dependencies explicitly,
and the final IPA is audited recursively for missing libraries.

- Apple build ID: `462c87eb-a616-4372-b71e-2489b6409351`.
- Package: `.data/logo-crash-dec7/Coverlane-1.0.0-42.ipa`.
- IPA SHA-256: `5ac985b67760f6d3857f91ed02b0f605cf807a250fe8252bedd3f5f0b7c0f31c`.
- Production bundle SHA-256: `b4d7d3522b99a5a822e13ba7b9171cc33277422695302e2c69df62f7d2c65d00`.
- All 187 bundled project source files match the workspace; distribution
  signing, production endpoint, and 16 native binaries passed artifact checks.
- Lint, typecheck, 22 focused JavaScript tests, and four real Mach-O regression
  tests passed. iPhone cold launches, welcome navigation, and prepared/repeated
  Story checks passed. See [verification details](../ios-release-verification.md)
  for the final device-disconnection limitation and exact timing conditions.
- Apple accepted the upload before local disk pressure interrupted its status
  check. Disposable build copies were cleared; the same delivery receipt was
  reconciled through Apple's API without uploading again.
- Existing public beta membership, App Store release selection and review notes
  remain unchanged. No EAS cloud build was used.

Private release evidence: `.data/logo-crash-dec7/`, including
`apple-final-verification.json` and `native-verification.json`.

## Previous private TestFlight delivery — build 41

Build **1.0.0 (41)** was uploaded directly to App Store Connect on December 7, 2026. Apple accepted delivery `30aa58b1-f567-45f2-b797-4d6613c324bc` at `2026-12-07T23:52:35Z`; Apple now reports **VALID**, **APPROVED**, and **IN_BETA_TESTING** in the existing one-person **Coverlane Device Testing** group. Final readback: `2026-12-07T23:57:21.752Z`. The new logo extracted and served by Apple was visually verified.

> Subsequent device crash reports identified missing native image frameworks in
> this package. Build 41 is not the recommended build. See the
> [build 42 repair and verification](../ios-release-verification.md).

The new C/play logo replaces the website mark, primary store/app icon, native launch image, and all six onboarding/settings color options. The website is live at https://coverlane.app. The previous primary Sky selection migrates to a native blue alternate; the old Graphite alternate name remains available to existing installations.

- Package: `.data/logo-release-dec7/Coverlane-1.0.0-41.ipa`.
- IPA SHA-256: `19043a7d2968bd58903f1c005561a22b0ce0d1e5c56f66108d9cde51235a48f3`.
- Production bundle SHA-256: `838b24782c406b92190f9fdb08af6e10c322b5b8cbceb8ddd2313c00b8c29846`.
- Native icons and launch storyboard were freshly compiled with Apple asset tools. The verified build 37 executable and matching dSYM are reused: `UUID: 72310377-5CFD-379D-94F6-C2A50DEC9C37`. All native implementation/dependency inputs match build 37; the icon catalog plugin is the only native configuration change.
- All 187 bundled project files match current source. Distribution signing, production endpoint, icon catalog entries for iPhone/iPad, and exclusion of QA fixtures were verified. Root/website lint and typecheck, 21 focused unit checks, ten real app onboarding/settings checks, and the website regression checks passed. Physical iPhone icon switching was not tested during packaging.
- The pending legal migration was deployed and verified before this upload; older app terms versions remain supported. The current policy links and terms version are included.
- Expo's monthly free iOS build quota was exhausted; no subscription was purchased. Matthew requested direct Apple upload, and the existing native resource/signing workflow was used.

Public beta group membership and the App Store release/review selection remain unchanged. Apple returned only the existing non-blocking SDK notice: iOS 27 SDK will be required starting April 2027.

Release evidence: `.data/logo-release-dec7/`. Branding details: [brand-assets.md](../brand-assets.md).

## Previous private TestFlight delivery — build 37

Build **1.0.0 (37)** was uploaded directly to App Store Connect on December 7,
2026. Apple reports **VALID**, **APPROVED**, and **IN_BETA_TESTING** in the existing
one-person **Coverlane Device Testing** group. Final verification:
`2026-12-07T22:54:45.753Z`.

Song Stories now have a fourth **Transparent** background for **Cover + music**
and **Video + music**. It removes the outer backdrop while retaining the black
card, artwork or moving cover, title, artist, branding, and selected song audio.
The export is an HEVC-with-alpha QuickTime movie. Instagram may fill its outer
area; real Instagram compositing and playback still require a physical-device
check. Previous Home navigation and sharing fixes remain included.

- Apple build ID: `f146b22e-1f59-4f7c-950f-216ccab4a86d`.
- Package: `.data/testflight-transparent-dec7/Coverlane-1.0.0-37.ipa`.
- IPA SHA-256: `70561d08fab71343579383a83400dcc247e1dca73f90d71334c8cc9ca991d19b`.
- Production bundle SHA-256: `73cebca13c4435a29ae41982bfa8374ccf086069fd23c9f4ee94ddcb01c7ab4c`.
- Fresh native Release archive and matching dSYM: `UUID: 72310377-5CFD-379D-94F6-C2A50DEC9C37`.
  Distribution signatures, production endpoint, localization, app links, new
  transparent exporter, and exclusion of test fixtures passed verification.
- All 185 bundled project source files match the current source snapshot.
  Lint, typecheck, 23 focused JavaScript checks, native export checks, and two
  iPhone simulator sharing checks passed. Both delivered movies were independently
  decoded to confirm transparent outer pixels, an opaque black frame, audible
  music, and the correct still or moving cover. Physical-device Instagram
  publishing was not tested in this release workflow.
- Apple status, private group membership, notifications, test notes, package
  checksum, and source hashes were read back. Public beta membership and the
  App Store submission/review notes remain unchanged. No EAS build was used.

Private release evidence: `.data/testflight-transparent-dec7/`, including
`apple-final-verification.json`. Simulator exports and results:
`.data/dec7-transparent-story/`. See [Song Stories](../song-story-video.md).

## Previous private TestFlight delivery — build 36

Build **1.0.0 (36)** was uploaded directly to App Store Connect on December 7,
2026. Apple reports **VALID**, **APPROVED**, and **IN_BETA_TESTING** in the existing
one-person **Coverlane Device Testing** group. Final verification:
`2026-12-07T17:58:03.876Z`.

Tapping Home again from a creator profile or playlist opened within Home now
slides back to the Home feed. Switching tabs preserves their existing positions,
Library retains its playlist, and audio continues playing during the return.
Build 35's song Story sharing remains included.

- Apple build ID: `e5de38bb-012e-49fa-82eb-9f2810b4875d`.
- Package: `.data/testflight-home-tab-dec7/Coverlane-1.0.0-36.ipa`.
- IPA SHA-256: `89d98d8fa646234bfd0f3c9690880f75de69bbfd27eb23600dfdc7950a1d07bb`.
- Production bundle SHA-256: `b336bd41ea8e597ab187336623b8aa242605eb68e900bbc3cbcf3fc283ec7665`.
- Fresh production Hermes bundle; all 185 bundled project source files match the
  workspace. Native inputs match the verified build 35 archive, whose native
  binary and matching dSYM are reused. App Store distribution signatures, build
  metadata, production endpoint, and exclusion of QA fixtures were verified.
- Lint, typecheck, four tab navigation unit checks, and four iPhone simulator
  behavior checks passed. The slide animation was visually inspected. This
  release was not installed or tested on a physical iPhone during upload.
- Apple approval, private group membership, automatic notifications, test notes,
  package checksum, and source hashes were read back and verified. The public
  beta and App Store review submission remain unchanged. No EAS build was used.

Private release evidence: `.data/testflight-home-tab-dec7/`, including
`apple-final-verification.json`. Simulator results and the animation recording:
`.data/dec7-home-tab/VERIFICATION.md`.

## Previous private TestFlight delivery — build 35

Build **1.0.0 (35)** was uploaded directly to App Store Connect on December 7,
2026. Apple reports **VALID**, **APPROVED**, and **IN_BETA_TESTING** in the existing
one-person **Coverlane Device Testing** group. Final verification:
`2026-12-07T15:59:48.906Z`.

Song Stories now support **Cover + music** and **Video + music** across Artwork,
Blue, and Midnight styles. The selected song plays in a 1080 × 1920 movie, up to
15 seconds; Reel motion stays inside the cover. The copied content link and
manual Instagram Link-sticker flow remain available.

- Apple build ID: `192d19d4-c601-4f9a-b286-ea724347e315`.
- Package: `.data/testflight-song-story-dec7/Coverlane-1.0.0-35.ipa`.
- IPA SHA-256: `677e8ca4cead10824b79b9e70209d048e00a1d688939dc28c080cbd9ecfec2fd`.
- Production bundle SHA-256: `b7c54ea757077f2479df4ec4961cb67123d89bc532fab2d08eac1592b0e00100`.
- Fresh native Release archive and matching dSYM UUID:
  `0EEED1F8-0232-39E2-A40B-A15D9250B3BF`. Distribution signatures, production
  endpoint, localization, app-link entitlements, new exporter, and exclusion of
  QA fixtures passed verification.
- Lint, typecheck, 23 focused JavaScript checks, native media checks, and iPhone
  simulator sharing checks passed. The simulator covered all six style/media
  combinations, a song without a Reel, download failure/retry, cancellation,
  and the system share sheet. Real Instagram publishing and sound still require
  a physical-device check; the test notes state this limitation.
- A shared Metro cache initially resolved routes from an earlier staging folder.
  That unsigned bundle was discarded. The release uses an isolated Metro cache;
  source-map validation matched all 185 bundled project files to current source,
  and the final Hermes bundle contains the new sharing controls. Future isolated
  builds must retain this cache isolation and final-bundle feature checks.
- Apple approval, private group membership, test notes, automatic notifications,
  and package/source hashes were read back and verified. Public beta membership
  and the existing App Store submission/review notes remain unchanged. No EAS
  build was used. Regenerable compiler caches were removed; the signed IPA,
  native archive, dSYMs, source snapshot, and verification evidence are retained.

Private evidence: `.data/testflight-song-story-dec7/`, including
`apple-final-verification.json` and `bundle-source-verification.json`.
See [Song Stories with music and moving covers](../song-story-video.md).

## Previous private TestFlight delivery — build 34

Build **1.0.0 (34)** was uploaded directly to App Store Connect on December 6,
2026, processed as **VALID**, and **APPROVED** for external testing. Apple reports
**IN_BETA_TESTING** in the existing one-person **Coverlane Device Testing** group.
Final status was verified December 7 at 03:02 UTC (December 6 locally).

Creator profile Stories now crop out the black letterboxed background. Song,
profile, and playlist sharing explains Instagram's manual Link sticker step and
preserves the exact pasteable URL alongside the shared artwork/video. Manage
songs refresh now shows loading, success, and retryable errors while preserving
existing songs. Refresh reloads saved status; automatic imports remain separate.

- Apple build ID: `bd5c4c03-770b-425a-9f2c-c73f8cb8c258`.
- Package: `.data/testflight-story-links-dec6/Coverlane-1.0.0-34.ipa`.
- IPA SHA-256: `4599a30f628bccc047affefc377c09379527a72affdb3deab1032a50888eacb4`.
- Production bundle SHA-256: `6c8171d89670a26b102f0f3ab51d815e89a9cc9b854875d3da907735ffb52460`.
- A fresh native Release archive compiles the Instagram pasteboard patch. Native
  binary/dSYM UUID: `53DF9301-32EF-3C8D-8FEF-E6813DD4E010`. Deep distribution
  signature validation, production endpoint, localization, content-link
  entitlements, bundle markers, and exclusion of QA fixtures passed.
- Lint and typecheck passed. The packaged source matches the 33 passing focused
  regression tests, iPhone simulator Story/refresh checks, and five native
  pasteboard cases. Real published Instagram Story taps still require a device
  check and a manually placed Link sticker.
- Apple processing, approval, private group membership, test notes, notifications,
  and package/source checksums were read back and verified. The public beta and
  existing App Store submission/review notes remain unchanged. No EAS build was
  used. Regenerable caches were removed to provide build space; the signed IPA,
  native archive, dSYMs, and verification evidence are retained.

Private release evidence is in `.data/testflight-story-links-dec6/`, including
`apple-final-verification.json`. See [Story links and refresh](../story-links-and-refresh.md).

## Previous private TestFlight delivery — build 33

Build **1.0.0 (33)** was uploaded directly to App Store Connect on December 6,
2026, processed as **VALID**, and **APPROVED** for external testing. Apple reports
**IN_BETA_TESTING** in the existing one-person **Coverlane Device Testing** group.
Final status was verified December 7 at 01:47 UTC (December 6 locally).

Shared creator, song, and playlist links now retain their destination when
opening the app. First-time installs can copy the content link on the website,
then use **Paste** in **Open shared music**; the destination survives signup and
app restarts. This build also includes the updated creator Story cards, Korean
device-language support, startup improvements, and mini-player responsiveness
fixes.

- Apple build ID: `bc640d32-64d4-41f6-9f49-2fa42b24460d`.
- Package: `.data/dec6-content-links/Coverlane-1.0.0-33.ipa`.
- IPA SHA-256: `afd90babfc2d7c451d802d0fb8d769f51e2be64a2dafa6feb2ede78bc1858354`.
- Production bundle SHA-256: `6ccf6c8aa09eeffcbf7800cafdd14467090c27add68cda6b041bb2b1ec5f5e26`.
- The fresh production Hermes bundle uses the verified unchanged native archive,
  localized resources, and a new distribution profile with the
  `applinks:coverlane.app` entitlement. Deep signature validation passed;
  simulator fixtures are excluded.
- App and website lint/typecheck, 80 regression/server tests, 16 Chrome/WebKit
  browser scenarios, and eight distinct iPhone simulator scenarios passed.
  A separate simulator check verified first-install recovery through restart and
  completed account setup. See the linked verification record for result bundles
  and the physical-device/Instagram testing limitations.
- Processing, beta approval, private group membership, automatic notifications,
  and build-specific test notes were read back from Apple. The uploaded IPA
  checksum and tested source hashes match. The public invitation remains on
  build 24; the App Store build 13 submission and review notes remain unchanged.

Private release evidence is in `.data/dec6-content-links/`, including
`apple-final-verification.json`. See [external content links](../external-content-links.md).

## Previous private TestFlight delivery — build 31

Build **1.0.0 (31)** was uploaded directly to App Store Connect on December 5,
2026, processed as **VALID**, and **APPROVED** for external testing. Apple reports
**IN_BETA_TESTING** in the existing one-person **Coverlane Device Testing** group.
Final status was verified December 6 at 03:21 UTC (December 5 locally).

Published songs in Manage songs now have **Newest**, **Oldest**, and **Most liked**
sorting. Creator profiles no longer show Recent listening. Reopening the app
restores the selected creator without briefly displaying the personal profile;
connection failures preserve the choice and offer retry. Previous creator access,
playback, navigation, and sharing fixes remain included.

- Apple build ID: `14e5864f-d0b9-4253-b5ee-ea96e5e9e664`.
- Package: `.data/testflight-creator-refinement-dec5/Coverlane-1.0.0-31.ipa`.
- IPA SHA-256: `1edfc4eeccd6b9408f41cb364bdc4a895d45146286fbda9d13824c70a919dbb9`.
- Production bundle SHA-256: `5640a32dae88c69177cc61da044de7a1893634760545a2277a19d4f00683dc55`.
- Native inputs match the verified build 26 archive. The fresh production Hermes
  bundle, build 31 metadata, signed package, and tested source hashes were verified;
  simulator fixtures are excluded.
- Lint, typecheck, 337 application tests (one existing skip), and two iPhone
  simulator scenarios passed. The simulator checks cover delayed cold restoration,
  a second cold launch, foreground refresh, all three song orders, and removal of
  Recent listening from the creator profile.
- Processing, approval, private group membership, automatic notifications, and
  build-specific test notes were read back from Apple. The public beta, App Store
  build 13 submission, and review notes remain unchanged.

Private release evidence is in `.data/testflight-creator-refinement-dec5/`;
regression results are in `.data/creator-studio-refinement/`.
See [creator profile restoration and song ordering](../creator-accounts.md#creator-profile-restoration-and-song-ordering).

## Previous private TestFlight delivery — build 30

Build **1.0.0 (30)** was uploaded directly to App Store Connect on December 5,
2026, processed as **VALID**, and **APPROVED** for external testing. Apple reports
**IN_BETA_TESTING** in the existing one-person **Coverlane Device Testing** group.
Final status was verified December 6 at 02:53 UTC (December 5 locally).

It adds **Creator accounts** to Profile and Settings. Verified accounts can choose
an assigned creator, edit their profile/photos/songs/public playlists, and return
to their listener profile. Administrators can grant and revoke exact-email access
with a confirmation step. Every operation uses the existing authorized creator
service. Account switches, revocation, sign-out, and foreground refresh cannot
install stale editor responses. Previous playback, navigation, and sharing fixes
remain included.

- Apple build ID: `4150e674-351d-4a9d-a075-56ddee103477`.
- Package: `.data/testflight-creator-access-dec5/Coverlane-1.0.0-30.ipa`.
- IPA SHA-256: `5ca4768a8f75aa313b197fcb2b365335935b2bfeb5a5692ce1fd3a4454723f07`.
- Production bundle SHA-256: `a9ccc5b474663b23769d4dae978f4146c9071d31540652fb932c8e78f1f47a73`.
- Native inputs match the verified build 26 archive. A fresh production Hermes
  bundle and build 30 metadata were signed for App Store distribution. The final
  signed IPA, production bundle, and source hashes match; QA fixtures are excluded.
- Lint, typecheck, 331 application tests (one existing skip), eight WebKit studio
  scenarios, 26 live permission checks, the rollback SQL suite, and two iPhone
  simulator account-management flows passed.
- Build-specific test notes, private group membership, automatic notifications,
  processing status, and beta approval were read back. The public beta, App Store
  build 13 submission, and review notes remain unchanged. No EAS build or physical
  device reinstall was performed.

Private delivery evidence is in `.data/testflight-creator-access-dec5/`;
integration and test evidence is in `.data/creator-account-link/`.
See [creator account access](../creator-accounts.md).

## Previous private TestFlight delivery — build 29

Build **1.0.0 (29)** was uploaded directly to App Store Connect on December 5,
2026, processed as **VALID**, and **APPROVED** for external testing. It is
available through the existing one-person **Coverlane Device Testing** group;
Apple reports **IN_BETA_TESTING**. Verified December 6 at 01:43 UTC
(December 5 locally).

It fixes the app becoming unresponsive after starting playback by yielding
between bounded recommendation-index tasks and removing redundant catalog
parsing. The player sheet now starts its entrance animation immediately.
Tapping the artist name in the full-screen player opens their profile while
music continues; Back returns to the originating playlist.

- Apple build ID: `a5a7b61c-fdcf-41d1-98b6-0d1d935dbd07`.
- Package: `.data/testflight-playback-dec5/Coverlane-1.0.0-29.ipa`.
- IPA SHA-256: `a65ac6cd21011fa8e71c5d65a34a986c0ae1366ad98c31250871ef54eab813b6`.
- Production bundle SHA-256: `5775716b093a63dd0123f09da2317bc7b2645ec35e750487c3bb8318dbdd6479`.
- Native inputs match the verified build 26 archive. A fresh production Hermes
  bundle and build 29 metadata were packaged with that native binary, signed
  for App Store distribution, and checked against the resulting IPA. The
  compiled fixes and production endpoint were verified; QA fixtures are excluded.
- Lint, typecheck, and 324 application tests passed (one existing skip).
  Four native iPhone simulator scenarios passed, including eight cold starts,
  playback, scrolling, pause/resume, tab navigation, player dismissal, and
  artist-profile navigation with music continuing.
- Build-specific What to Test notes, private group membership, and automatic
  notifications were verified. The public beta, App Store build 13 submission,
  and review notes remain unchanged. No EAS build or physical-device reinstall
  was performed.

Private packaging and Apple verification evidence is under
`.data/testflight-playback-dec5/`; simulator results and diagnosis evidence are
under `.data/dec5-playback-freeze/`.

## Previous private TestFlight delivery — build 28

Build **1.0.0 (28)** was uploaded directly to App Store Connect on December 5,
2026, processed as **VALID**, and made available through the existing one-person
**Coverlane Device Testing** group. Apple reports **IN_BETA_TESTING**. It includes
the new creator, curated, and personal playlist sharing flow: swipeable cover
and track-list cards, background choices, expanded previews, link copying,
the iOS share sheet, and Instagram Stories handoff.

- Apple build ID: `6cdf4c7b-ab1a-4479-9d4d-212195442477`.
- Package: `.data/testflight-latest-dec5/Coverlane-1.0.0-28.ipa`.
- IPA SHA-256: `8b081d395fd640d3d385b3dbfa6a6d02603a093fd218cf60cb3d63a6cd25c82f`.
- Production bundle SHA-256: `f546fd8c6ac4bd762ade5975c44f4844d2509432fa2b1eb2d9435f7174f28cbf`.
- All native inputs match the verified build 26 archive. A fresh production
  Hermes bundle and build 28 metadata were packaged with that native binary,
  signed for App Store distribution, and verified against the resulting IPA.
  Production endpoints and the new sharing functions were checked; simulator
  fixtures are excluded.
- Lint, typecheck, and 321 application tests passed (one existing skip).
  The sharing flow has five passing iPhone simulator scenarios; the native
  Stories payload was verified using a local receiver, not real Instagram.
- Build-specific What to Test notes and private group membership were read
  back. The public beta, App Store build 13 submission, and review notes remain
  unchanged. No EAS build or physical-device reinstall was performed.

See [playlist sharing and simulator verification](../playlist-sharing.md).
Private packaging, upload, and Apple status evidence is under
`.data/testflight-latest-dec5/`.

## Previous private device delivery — build 27

Build **1.0.0 (27)** was uploaded directly to App Store Connect, processed as
**VALID**, and installed in place on Matthew's iPhone 16e through the existing
one-person **Coverlane Device Testing** group. It includes bounded native video
recovery and the corrected JavaScript for retained Library playlist navigation.
The native last-song replay/Next fix is preserved from build 26. Real-device
checks pass for the reported moving video, repeated Home/Library switching,
completed-song replay, and Next wrapping with Repeat Off.

- Apple build ID: `368e2338-1b88-46a9-8d39-ae60d6ad309b`.
- Package: `.data/dec4-video-fix/Coverlane-1.0.0-27.ipa`.
- IPA SHA-256: `69dbcc5f8467eaa500b7e231e47bc3ab0559ea87243db1abcc09476e43758c65`.
- The fresh production Hermes bundle was disassembled to verify the new retry
  and removal of obsolete tab-reset callbacks, then matched to the signed IPA.
- No EAS build was used. The public group and App Store build 13 submission were
  compared with their baseline and remain unchanged. App data was preserved.
- Lint, typecheck and 306 application tests pass (one skip).

See [video diagnosis and verification](../native-video-playback-repair.md) and
[playlist/replay verification](../playlist-return-and-completion.md). Private
evidence, including Apple processing and device installation receipts, is under
`.data/dec4-video-fix/`.

## Latest public delivery — build 24

Build **1.0.0 (24)** was signed locally, uploaded directly to App Store Connect, and processed as **VALID**. Apple approved external TestFlight testing, with external state **IN_BETA_TESTING**. The build is assigned to both **Coverlane Public Beta** and **Coverlane Internal**, with automatic notifications enabled. Verified **2026-12-04 17:35 UTC**.

The selected theme now applies to the listener profile's default banner, avatar, and Edit Profile screen. Custom profile and banner photos remain intact. This build also includes build 23's theme picker, Home Screen icon and in-app logo color choices, themed Home cards, and startup fixes.

- Apple build / delivery ID: `eaf1c870-fb43-4acd-88f4-3cfe2d68098c`.
- Package: `.data/testflight-24/Coverlane-1.0.0-24.ipa`, SHA-256 `40d69921ee366d27ac26a7a8a2669585de68fd0bc8478f1f857752492ecba6e0`.
- Production Hermes bundle SHA-256: `e2ab239f32bf5eae1826ec58552d8eef4af128e274f5c68853ee4a4d01716950`.
- Lint and typecheck passed for this release. The profile fix was verified across all six themes on the iPhone, including a separate passing cold-launch check, plus eight browser checks covering palette changes, persistence, and custom photos. Three palette tests passed.
- Native inputs were compared with the previously verified archive and are unchanged apart from the build number. The release repack preserves that native binary, includes the fresh production bundle and build 24 metadata, and passes strict signing checks. QA fixtures are excluded.
- The existing public invitation remains enabled. Both group assignments and the build-specific What to Test notes were read back. App Store and TestFlight review notes remain unchanged; the App Store review submission still uses build **13**.

Apple reported no upload errors. Its warning concerns the future April 2027 requirement for iOS 27 SDK; this build uses iOS 26.5 SDK and is approved for testing.

Private evidence is in `.data/testflight-24/` and `.data/profile-theme/`, including package verification, the Apple upload receipt, TestFlight status, final Apple readback, and profile test results. Signing credentials remain local.

## Previous upload — build 23

Build **1.0.0 (23)** was built and signed locally, uploaded directly to App Store Connect, and processed as **VALID** by Apple on **2026-12-04 04:10 UTC** (December 3 locally).

It adds six app themes in onboarding and Settings, plus an independent six-color picker that changes both the iPhone Home Screen icon and the logo inside Coverlane. The opening now remains visible until account restoration and the destination layout are ready, removing the intermediate “Your library / Connecting to your account…” screen. Theme cards keep a constant text scale while sliding, and the Settings carousel no longer conflicts with the native back gesture.

The recommendation card previously used a fixed blue gradient and blue play button. Its gradient, text, seek bar, save/shuffle controls, and play action now use the selected palette. Liked Songs artwork follows the same palette, including after changing themes in Settings and reopening the app.

- Apple build / delivery ID: `3dbb8cdf-628f-4e0c-88ea-b6a6b6ff657d`.
- Package: `.data/testflight-23/Coverlane-1.0.0-23.ipa`, SHA-256 `ccdba5c302f01321f35597afa5671b7da4d43908e9506e1d7fa1cc0d6e987ad0`.
- Lint, typecheck, **279 application tests** (one existing skip), **10 browser flow checks**, **7 card color/persistence checks**, and **4 startup cases** passed.
- Seven native scenarios passed across two runs on the iPhone 16e. The final run verified all six Home Screen icon colors across cold launches, all six card palettes with screenshot pixel checks, and a five-second account-restoration delay with only the opening visible. Earlier passing scenarios cover onboarding, Settings persistence/swipes, status-bar contrast, and theme transitions. The final icon run also resolved a prior test interruption caused by navigating outside the QA app.
- The release preserves the tested native binary UUID, includes all five alternate icon asset sets plus the default Sky icon, and contains the final production Hermes bundle. Development fixture endpoints and QA account data are excluded.
- This delivery uploaded the build without changing the existing App Store review submission or making beta-group assignment writes. It does not establish external TestFlight approval for build 23.

Apple reported no upload errors. Its single warning concerns the future April 2027 requirement to use the iOS 27 SDK; this build uses iOS 26.5 SDK and is accepted as VALID.

Private evidence is in `.data/testflight-23/` and `.data/startup-logo/`, including `package-verification.json`, `apple-upload.log`, `final-status.json`, `apple-final-verification.json`, `native-verification.json`, and `native-cards-final.xcresult`. Signing credentials remain local.

## Previous public delivery — build 21

Build **1.0.0 (21)** is installed and verified on Matthew’s iPhone 16e, processed as **VALID** by Apple, and **APPROVED** for external TestFlight testing. It is assigned to both Coverlane Public Beta and Coverlane Internal. External state is **IN_BETA_TESTING**, and automatic notifications are enabled. Verified **2026-12-02 05:05 UTC** (December 1 locally).

It includes matching Reel videos when changing songs, playback recovery on slow connections, the brief opening fade, draggable Liquid Glass menus, personalized recommendations, Instagram Story sharing, and a Library divider separating personal playlists from the creator catalog. The new `nbdrummerr` profile contains **449 songs** and is already live in the shared mobile/web catalog without requiring this update.

- Uploaded directly with Apple's `altool`, using local distribution signing; no EAS build or paid upgrade.
- Apple build / delivery ID: `aa72fd7f-b454-4772-89c6-5c35bc3230a4`.
- Package: `.data/testflight-21/Coverlane-1.0.0-21.ipa`, SHA-256 `11a40383d40274e76cc81238a6d60c422c0b9ab666caf1b622103de9c34c28c4`.
- The existing public invitation is unchanged. Group membership was read back for both beta groups.
- The App Store version remains attached to build **13** (`72c59e23-b7ee-4e90-a21c-84818f6b1349`). Both App Store and TestFlight review notes were compared against the pre-upload baseline and are unchanged. Only TestFlight's build-specific **What to Test** was updated.

At Matthew's request, the phone installation was explicitly deleted and reinstalled, then signed out locally. A physical-device test verified the welcome screen immediately and after terminating/reopening the app. The cloud account was not deleted.

### Build 21 verification

Lint, typecheck, **220 application tests**, the existing native queue/network checks, and the physical-iPhone reinstall/sign-out check passed. The distribution package preserves all 162 checked resources and the Mach-O UUIDs of the phone-tested build. Its JavaScript bundle SHA-256 is `4a9c6374f875ecb68cee4620fd151c0bfaccd6a90c91b3ed9a5dc1776c855a16`. See [Video and Library verification](../video-next-and-library.md).

The creator import verified all **1,348 media files**, matching song IDs/order in mobile and web catalogs, and real Kimi browser previews with loaded artwork. A database timeout exposed by the 449-song publication was fixed by migration `20261203062000_music_index_linear.sql`: eligibility is computed once during recommendation-index cleanup. The deployed 450-song rollback fixture completed in **42 ms**, versus **9.29 seconds** before the fix. Tests cover unchanged and replacement audio, removal/eligibility rules, and private access; existing recommendation SQL checks also passed.

Apple's only upload warning was the future SDK deadline: starting April 2027, uploads will require iOS 27 SDK or later. This build uses iOS 26.5 SDK and was accepted as VALID and approved for testing.

Private delivery evidence is in `.data/testflight-21/`, including `package-verification.json`, `final-status.json`, `groups-after.json`, and `phone-reset-verified.xcresult`. Creator evidence is in `.data/outreach/nbdrummerr/`. Signing material remains local and is excluded from the repository and deployment.

## Earlier delivery — build 15

Build **15** was approved and delivered through EAS Submit `6ad4a933-6abc-404b-a37a-5d3a67dee311`; Apple build ID `516c0e11-0503-4216-b8e7-b6be3e340254`. Its historical evidence remains in `.data/previews/round18/testflight/` and [Library recovery verification](../round18-library-recovery.md).
