# Coverlane legal implementation review — 7 December 2026

This is an engineering implementation and issue register, not legal clearance, a security certification, or a lawyer's opinion. Matthew confirmed that he has **creator permissions only**, not confirmed licences for the underlying songs. Policy wording and acceptance receipts do not supply those missing rights.

## Sources and adaptation

Reviewed General Legal's [legal-templates](https://github.com/General-Legal/legal-templates/tree/078989315d1ed79476ceeb141120be7631ee7b55) at commit `078989315d1ed79476ceeb141120be7631ee7b55`: Terms of Use, GDPR-enhanced Privacy Policy, Cookie Notice, README, and CC0 licence. Credit is retained in the adapted public pages. The templates themselves say General Legal has not reviewed adaptations and no attorney-client relationship results.

The applicable material is the structure for accounts, ownership, restrictions, termination, purpose-specific data disclosures, retention, user rights, tracking choices, and contacts. Coverlane keeps its confirmed Canadian operator (Matthew Chan in Vancouver) and BC/applicable Canadian governing law. The templates' assumed US company, 18+ audience, US arbitration alternatives, class-action waiver, liability cap, advertising, Flash cookies, health-data agreements, and unverified transfer safeguards were not copied into Coverlane. Employee, advisor, NDA, BAA, and B2B DPA templates are not public consumer policies; no agreement with a provider or creator is executed by this implementation.

Primary references checked:

- [Canadian and BC/Alberta commissioners' meaningful-consent guidance](https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/appropriate-handling-of-personal-information/collecting-personal-information-and-consent/consent/gl_omc_201805/).
- [ICO cookies and similar technologies guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/cookies-and-similar-technologies/) (the page notes guidance is being revised).
- [US Copyright Office: musical works and recordings are distinct](https://www.copyright.gov/engage/musicians/).
- [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), [PostHog browser SDK](https://posthog.com/docs/libraries/js/usage), and [Supabase sign-up metadata](https://supabase.com/docs/reference/javascript/auth-signup).

## Implemented controls

- Privacy, Terms and Copyright pages updated to actual account, library, social sign-in, sharing, notification, recommendation, import and support behaviour. Cookie/storage notice added to policy navigation and footers. The privacy notice no longer claims mobile libraries are device-only or that the app never asks for a birth date.
- Browser analytics defaults off. An old `coverlane-analytics-opt-out=0` is not treated as consent. Usage analytics and masked public-page recordings have separate unchecked controls. A versioned local choice expires after 180 days; GPC/DNT override an opt-in. Disabled or unavailable storage fails closed.
- Refusal does not block playback or sign-in. Browser listener measurement and its persistent ID also require the usage-analytics choice. Unconsented playback can use a random in-memory request identifier without submitting listener-count events. This will reduce web analytics/listener totals relative to the previous always-on implementation.
- Withdrawal stops recording/capture, clears local analytics identifiers and pending analytics state, and preserves auth/library storage. It also propagates between tabs. Already received server data is handled through a separate privacy request; this UI is not a retrospective provider deletion API. Server-level catalogue-failure telemetry uses a fixed service identifier and is separate from visitor analytics.
- Native Settings uses canonical `coverlane.app` policy links, offers a data-request mail link, and allows changing the existing optional marketing preference. Opening an email link does not submit a request until the user sends it. No marketing mail was sent by this task.
- One policy version in `website/legal.config.json` is used by web signup and native onboarding. Social sign-in/returning web sign-in without that version presents explicit acknowledgment; a URL or OAuth callback alone cannot create that UI acknowledgment. This is not a backend access-control rule or verified parental-consent mechanism.
- Migration `20261207230000_legal_acknowledgments.sql` stores first server-received acknowledgments per user/version/source. Clients can read only their own receipts, cannot directly create/update/delete receipts or supply timestamps, and account deletion cascades. No historical consent is backfilled. The record is a user assertion, not proof of identity, age, ownership, or a signed music agreement.
- Fixed SQL null handling: the old `termsVersion <> value` check did not reject a missing/null version. The completion function now accepts only explicit supported versions and stores the actual version rather than always overwriting it with `2026-11-30`. Existing app builds remain compatible. The migration changes only those fragments, preserving intervening catalogue/onboarding fixes.
- Browser security headers cover static legal pages as well as the player: MIME sniffing protection, referrer policy, framing restrictions, and CSP. This does not replace a full application/infrastructure security audit.

## Rights review: unresolved and material

Creator permissions must be read for their actual grant and the grantor's authority. A performer may control the recording but not the composition, lyrics, backing track, collaborators' contributions, video, or artwork. Instagram availability/licensing, an outreach response, a creator editing account, and an import are not proof of clearance for Coverlane's separate copying, extraction, storage, streaming, display, or exported story clips.

For each intended published work, keep a **private** rights register outside Git, website assets and public catalogues with:

1. Creator/track IDs, source URLs, exact recording/assets and versions covered.
2. Grantor and authority; signed permission/evidence reference; date and agreement version. If the creator or operator lacks contractual capacity, obtain counsel's advice on appropriate adult/entity involvement.
3. Separate evidence for recording/performance, composition/lyrics, video/artwork, backing tracks/samples and other contributors, as applicable. An unknown right is unresolved, not approved.
4. Authorized delivery/source access and each permitted use (including conversion/audio extraction, hosting, interactive audio/video streaming, promotional clips and social sharing).
5. Countries, platforms, duration/expiry, attribution, payment/reporting obligations, withdrawal/termination terms and restrictions.
6. Reviewer, decision/date, disputed works, takedown actions and restrictions on future imports. Recheck when content or licence scope changes.

Have a Canadian music-licensing lawyer assess the relevant rights, territories and licensing route before treating the catalogue as cleared. Disable uses for which adequate permission/licensing is absent; the operator must decide scope using actual records. **This task did not remove the live catalogue, change automatic publication schedules, audit private agreements, or deploy a rights-approval gate.** The existing engagement/duration checks and publication status are not a legal-clearance ledger. That remains an explicit operational gap, not something the new Terms cure.

Review source-platform access terms independently. Music permission does not automatically authorize automated collection. Do not describe Coverlane as DMCA-safe or claim a registered US agent without establishing the applicable requirements and registration.

## Privacy and security operations still requiring owner/counsel verification

- Verify provider contracts, transfer safeguards, production access permissions, backup and log retention, analytics retention/deletion settings, and app-store privacy disclosures against the final deployed behaviour. No unsupported claim that SCCs, a DPA or a specific analytics retention period is already in force was added.
- Confirm the intended countries/age audience, the operator's legal capacity/entity, and any additional consent, consumer, representative, contact-address or child-privacy obligations. A self-declared birth date/checkbox is not verified parental consent. Existing minimum age was not silently changed from 13 to the template's 18.
- Monitor the public contact inbox; log and investigate copyright/security/privacy requests privately, verify authority proportionately, meet applicable response deadlines, document restrictions/removals and repeat-infringer decisions, and prevent unresolved disputed material from being re-imported. Do not publish claimant identity/evidence in the catalogue.
- Honor marketing withdrawal in any future sending process; the app toggle stores the preference but does not itself implement an email campaign/unsubscribe service. Review creator outreach and anti-spam obligations separately before sending campaigns.
- Complete an incident-response and access review, including secrets, staff/admin access, breach assessment/notification duties and verified provider deletion. This task does not claim every security vulnerability has been found.

## Rollout and maintenance

1. Apply and verify the legal migration **before** releasing the changed mobile client. The new version is rejected by the old completion function. A transactional test is not a deployment.
2. Deploy website assets/functions/headers and verify real HTTPS `/privacy/`, `/terms/`, `/copyright/`, `/cookies/`, sign-in and consent flows. Submit/build the native changes separately using the existing release process. The original implementation was local; see the deployment record below for the subsequent authorized rollout.
3. Preserve source snapshots for future policy changes. The previous website documents and config are in `docs/legal/versions/2026-12-02/`. The earlier native string `2026-11-30` is retained as a legacy reported version; the December 2 website snapshot is not proof of the exact text a historical native user saw.
4. Advance versions deliberately for material changes. Do not overwrite historical receipts or assert existing sessions accepted revised terms. Web users without the current version acknowledge on their next completed sign-in; existing mobile sessions are not forced through onboarding again.

## Verification

Run `npm run typecheck`, `npm run lint`, `npm run website:typecheck`, `npm run website:lint`, `npm run website:build`, and the targeted `analytics`, `auth-navigation`, and `legal` Playwright suites on desktop and mobile. `node scripts/test-legal-db.mjs` tests the real database function/permissions in one short transaction with a 3-second lock timeout; all schema changes and fixtures roll back. Do not confuse it with applying the migration. Exact results are recorded at completion.

Completed verification on December 7:

- Root and website typechecks/lint passed; the production website build passed.
- All 66 distinct desktop/mobile cases passed across the targeted runs. The first full run passed 64 and exposed two test-fixture teardown errors (a request response disposed while a page reloaded); waiting for pending mocked routes fixed the fixture. The final affected run passed all 28 consent/acceptance cases on both viewports, including cross-tab withdrawal, re-enabling, legacy/expired choices, blocked storage, GPC and DNT. No production account was created by browser fixtures.
- All 11 existing onboarding-state/localization checks passed.
- Database receipt/version/RLS/deletion checks passed and rolled back. No production migration, policy deployment, App Store upload, email, or catalogue publication occurred.
- Inspected screenshots of the actual mobile privacy choices and terms acknowledgment screen, as well as rendered legal-page checks at mobile/desktop widths and 320px without JavaScript. A fresh native binary was not built; native edits were checked by typecheck/lint and relevant state/database tests.

### Authorized production rollout with the December 7 logo release

Matthew subsequently requested deployment of the updated website and app. Migration `20261207230000` was applied atomically with its migration-history receipt, then read back. `node scripts/test-legal-db.mjs --deployed` passed against the installed functions and permissions; all fixtures rolled back. Old and current terms versions remain supported.

The website was promoted to `https://coverlane.app` from deployment `dpl_9d5SELJWM7wTAJNBFRxKyYUW39DS` after route/asset verification. During the release regression run, a cross-tab withdrawal race exposed a PostHog persistence write after opt-out. The handler now explicitly disables SDK persistence before stopping capture. Twelve repeated withdrawal/re-enable checks and all 26 analytics tests passed afterward. Live policy headers, legal routes and the mobile page were verified. Native build 41 contains the current terms version and policy links; its upload/TestFlight status is tracked in `docs/app-store/TESTFLIGHT.md`.

## Website privacy controls — December 7 follow-up

At Matthew's request, the automatic Your privacy choices pop-up and the floating
privacy button were removed. Choices are available on request through the
shared website footer and the policy pages. Optional analytics and recordings
still require explicit, separate choices; expiry, storage failures, browser
privacy signals and cross-tab withdrawal retain their existing behavior.

Root and website lint/typecheck passed, along with 16 focused desktop/mobile
checks. Deployment `dpl_6w2Gvz2LvRcb2L47CK7jmzw45Vrn` was verified and promoted to
`https://coverlane.app`. Live Chrome confirmed no open privacy panel, no floating
control, footer controls and the verified player-bundle checksum. Evidence:
`.data/google-branding-dec7/website-verification.json`.
