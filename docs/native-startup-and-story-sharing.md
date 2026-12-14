# Native startup, mini-player and Story sharing — December 6, 2026

For the later black-background and pasteable-link fixes, see [Story links and creator refresh](story-links-and-refresh.md). Instagram Link stickers require a step in Instagram’s composer; the card image is not automatically interactive.

The iOS profile Story card now uses the creator's banner (or song artwork), overlapping avatar, name, handle, bio, track/follower/listener statistics, blue playlist callout and Coverlane branding. Its default background is blurred creator artwork. Preview and export use the same layout; the sticker retains transparency around the rounded card.

The original build 32 used the requested temporary App Store destination for Instagram handoffs. Build 33 replaces it with the actual creator/song URL in both `contentURL` and `linkURL`; see [external content links](external-content-links.md). The graphic itself is a bitmap, not an interactive button. Instagram controls attribution/link availability; a real Instagram installation must verify the final posted Story's tap behavior. The simulator receiver does not publish anything.

## Diagnosis and changes

- The mini-player's title/artwork previously owned the open action, leaving visible padding and progress areas untappable. A full-card background Pressable now owns opening; queue, next and play/pause keep separate 44-point targets. Decorative children do not intercept these targets. Shared icon buttons also explicitly own their touch target, while using release-based presses so a scroll can cancel a tap.
- Home synchronously parsed multilingual captions to prepare recommendations during rendering. An actual Hermes simulator trace with 121 creators and 10,839 songs measured individual `personalizedHome` calls at 2.48 and 3.19 seconds. This blocked all JavaScript press handlers. Home now shares an incremental recommendation index, yields between small batches and uses prepared results during rendering. Top-fifteen song pools and session ordering are reused for an unchanged catalog. Discovery sort hashes are computed once per track.
- The equivalent post-change trace had no `personalizedHome` call over the 16 ms instrumentation threshold. Initial trending-pool calculations were approximately 65–69 ms, then cached. These are component-operation measurements, not a guarantee of total app startup time or parity with Spotify on every device/network.
- A long discovery queue exposed a second large render: the player used `queue.map` inside a ScrollView, creating every song row on opening. Its outer scroll container is now a FlatList with a small initial batch and window. The artwork/header and playback controls remain list header/footer content, avoiding nested vertical lists. The native check requires the queue to open promptly and exposes fewer than 80 song buttons for a queue of over a thousand tracks.
- The opening logo no longer waits for a minimum hold. After the destination has laid out and account restoration is ready, it fades using a 160 ms native animation. Reduced-motion launches reveal immediately when ready. Account restoration remains a prerequisite so the listener profile cannot flash before the assigned creator account.

## Verification and artifacts

Focused Node coverage exercises startup readiness/reduced motion, recommendation yielding and catalog replacement, session ordering, sharing URLs/assets, navigation retention, localization, playback intent and recommendation behavior. Lint and TypeScript checks are required before packaging.

`tests/native/StoryStartupChecks.swift` uses the actual native app screens with isolated account/catalog fixtures and local media on an iPhone 17e simulator, iOS 26.5. It covers three cold-launch/first-play cycles, mini-player edge taps, separate playback controls, Home scrolling, Library navigation, and profile/song Story exports through a local receiver. The play button is first scrolled clear of the floating tab bar's hit region. Fixture data includes native creator timestamps; the website's reduced profile response omits those fields.

Evidence is saved under `.data/dec6-story-startup/`: before/after performance traces, check logs, native result bundles, reviewed Story images, receiver payloads and package verification. No test account, local endpoint or instrumentation is permitted in the production bundle.

Final verification passed: 71 focused Node tests, all four native simulator tests (including three cold-launch first-tap cycles), lint, TypeScript and whitespace checks. The final native result is `release-checks.xcresult`; `native-verification.json` records its scope. Both exported backgrounds are 1080 × 1920, both stickers are 1080 pixels wide, and both handoffs contain the requested App Store URL in `contentURL` and `linkURL`. Actual posted-Story taps remain unverified without a real Instagram installation.

Build 32 uses a fresh production Hermes bundle and new English/Korean localization resources with the existing native executable. The packaging guard compares every native implementation, dependency, plugin, patch and asset against the archived source before allowing reuse. It then signs with the App Store distribution profile, verifies signatures/entitlements and inspects the IPA contents. Packaging does not upload to TestFlight.
