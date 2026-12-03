# Coverlane mobile onboarding

Requested: the approved HTML flow in the native app, working Google/Apple/email authentication and email verification/recovery, and developer-issued creator access through a two-finger, three-second hold.

- [x] Centered circular Coverlane launch mark: fade in, hold, crossfade to welcome; respect Reduce Motion.
- [x] Port the approved welcome, account forms, notifications, artist grid, sounds, and first mix screens to Expo Router.
- [x] Secure persistent sessions; Google PKCE, native Apple sign-in, email confirmation, resend, login, recovery, and logout.
- [x] Save onboarding progress and selections to the authenticated account; isolate local data between accounts.
- [x] Two-finger hold with movement/cancellation handling; four-digit creator code entry.
- [x] Developer-only code issuance, verified recipient binding, expiry, attempt limits, single-use atomic redemption, ownership and revocation.
- [x] Account settings and deletion; retain existing creator editing tools.
- [x] Real email round trip and backend access-control checks; UI, lint, typecheck, export, native build verification.
- [ ] Complete a real Google account sign-in on the physical phone (provider configuration and redirect checks pass).

Confirmed providers: Google, Apple, email. No Facebook. Use existing Coverlane Supabase and Resend services; do not change the website's source or deployment. Laptop audio stays muted during verification.

Four-digit codes are not passwords: claiming requires the intended recipient's verified Coverlane account. The hidden gesture is a shortcut, not an authorization boundary.

## Implementation and verification

- Native launch: 132-point circular C; 600 ms logo fade-in, 650 ms hold, 720 ms crossfade. The logo stays centered. Reduce Motion removes the extended animation.
- Real email confirmation and recovery codes are delivered by the existing Coverlane Resend/Supabase service. Both code and web-link versions are retained in the email templates.
- First mix is created transactionally from the selected creators. Account data uses RLS; device caches and pending collection writes are scoped by user.
- Apple Sign In is enabled on the app identifier and Supabase. Matthew completed the native Apple prompt; his verified session resumes the birthday screen on the iPhone 16e, including after background/foreground.
- Google uses PKCE and the allowlisted native callback. The live authorize endpoint redirects to Google with the expected callback. A real Google account round trip on the phone remains a manual check.
- 94 server/unit tests passed, including the hold controller and creator-code handler. 21 live backend checks passed for ownership, recipient binding, expiry, one-time redemption, revocation, onboarding, and account isolation.
- Actual app UI checks passed email signup/confirmation, artist selection, first-mix creation, login/restart, real password recovery, and login with the new password. Launch crossfade, fixed circular geometry, Reduce Motion, and the two-finger hold passed in the mobile release preview.
- Fixed the post-Apple black screen: protected routes now have explicit destinations, and transient account loading no longer removes the navigator. Recovery navigation waits for the authenticated account to load. Inactive onboarding screens cannot redirect the active screen.
- Three additional regression checks passed: a signed-in cold deep link retains its destination, a delayed sign-out response cannot erase a new account form, and an immediate new sign-in remains signed in. Evidence: `.data/mobile-auth/session-race-result.json`.
- Final EAS cloud build `629cd947-5f16-445e-9825-e092435e4038` was installed on Matthew's iPhone 16e on November 30, 2026. Its Apple-session cold launch, interactive birthday screen, and background/foreground checks passed with zero failures. Evidence: `.data/mobile-auth/native-final.xcresult`, `verified-install.log`. The app was compiled in EAS; the existing local XCTest harness tested the installed build.
- Email and motion evidence: `.data/mobile-auth/email-stage.json`, `motion-verification.json`. Lint and typecheck passed. The isolated QA account and temporary email codes were removed; Matthew's real Apple account was retained. No laptop audio was played.

## Developer creator-code workflow

Run privately on the developer machine:

```sh
npm run admin -- --hosted creator-code CREATOR_USERNAME VERIFIED_RECIPIENT_EMAIL
npm run admin -- --hosted revoke CREATOR_USERNAME
```

The four-digit code expires after 24 hours, accepts at most five incorrect attempts, and can only be claimed once by its assigned verified email account. Never put codes or admin credentials in the client. Revocation invalidates existing creator sessions. Do not give out the legacy developer administration credential.

## Scope notes

Notification consent and per-account device-token registration are implemented. Sending release-notification campaigns is a separate backend task; this change does not send unsolicited notifications. Google still needs the real-account device check above. No TestFlight upload or App Store submission was requested for this onboarding change.
