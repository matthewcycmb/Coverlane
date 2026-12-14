# App Store Connect review audit — December 9, 2026

Inspected the live Coverlane record through Matthew's Kimi WebBridge browser. The user explicitly instructed that the app must not be submitted for review. Only the **App Review Notes** field was changed and saved. No Update Review, Resubmit, release, reply, or attachment action was taken.

## Confirmed live settings

- App `6840829973`, bundle `com.songify.prototype`, version `1.0.0`, selected build **43**. Earlier local records saying build 13 was selected are historical; the current browser shows build 43.
- Submission `600ba6cd-22d2-4b96-94a4-6f8d81a5befb` remains **Rejected**, citing guideline 2.5.19 and undocumented third-party video streaming. The editable version page says Prepare for Submission.
- Manual release is selected. All 175 territories remain selected. Mac and Vision Pro availability are off.
- Age ratings are populated, primarily 13+. User-generated content and social media are declared. App Privacy is published with 11 data types, including audio and photos/videos.
- Existing support and privacy URLs return HTTP 200. The video test URL added to the notes returns a redirect followed by HTTP 200 with `video/mp4`.
- App Compliance shows existing non-trader status for the Digital Services Act, two China declarations marked Active, and no ICP filing number entered. These are recorded settings, not independently verified legal classifications or confirmation of eligibility in all 175 territories.

## Saved review notes

The notes now describe third-party audio/video streaming, imported Instagram content, developer-operated imports/sync, listener sign-in, creator account navigation, the two-finger shortcut, video uploads and processing, push notifications, and user-initiated Instagram Story sharing. They include a stable existing catalogue video URL for testing.

At Matthew's follow-up request, dedicated sections explain **Continue with Apple** on the iPhone welcome screen for account creation/sign-in, and **Profile menu > Settings and privacy > Account > Delete my Coverlane account > Permanently delete my account**. The deletion section accurately distinguishes removal of the listener account from separate removal of public creator content. These paths were checked against the implementation; no real account was deleted and no new physical-device Apple sign-in test was performed for this metadata update.

The permission statement says the developer confirms creator permission from all 27 retained public creators. It explicitly distinguishes that statement from unconfirmed rights in underlying compositions and separately required source-platform downloading/conversion permissions. No blanket licensing or complete-clearance claim was made. No agreement or consent message was invented or attached.

Saved notes are 3,952 UTF-8 bytes and were reloaded and compared with the intended text. All other text fields matched the pre-edit backup. Private notes and browser evidence are in `.data/app-store-audit-dec9/`; keep these files out of Git because the raw review snapshots contain credentials and contact details.

## Outstanding before any future resubmission

1. **Reviewer login:** the saved `songify_review` credentials are a legacy creator username/code. Build 43's current listener login requires email/password, and its creator-code screen accepts a four-digit invitation after sign-in. Supply and test a dedicated email/password review account with creator access. Existing credentials were preserved, not certified as working.
2. **Screenshots:** Media Manager currently labels the medium Dynamic Island iPhone slot Required and displays **0 of 10 screenshots**. The expanded large Dynamic Island iPhone slot also displays zero. Add current screenshots in the required dimensions and review the remaining device sizes. The complete image inventory was not visually audited.
3. **Rights evidence:** App Information already states that the app has necessary third-party rights. That saved declaration was not changed or independently validated. Actual creator consent records defining the grant have not been attached, and composition/source-service rights and territorial coverage remain unverified. Do not treat the checkbox or catalogue restriction as a licence.

The catalogue restriction applies globally and remains in place; see [the restriction record](../catalog-permission-restriction.md). This metadata audit is not a new device test, legal clearance, or assurance of App Store approval. Lint and typecheck passed; no product source or binary was changed by this audit.
