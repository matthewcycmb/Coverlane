# Coverlane web player

Approved scope: replace the landing-only website with a working web player using Coverlane's C logo, black surfaces and #90B8F0 blue. Keep public creator/track links. Public browsing remains available; every playback entry point requires a real listener account. The sign-up gate uses the selected cover and excludes app-download promotion.

## Implementation

1. Retain the Vercel site and live catalog handlers. Render the app shell and metadata for public artist links; load first-screen artwork eagerly. Keep policy pages and removal/404 behavior.
2. Add a standalone React/TypeScript web client: library sidebar, home recommendations (only each creator's top 15), artist/playlist views sorted by likes, search and recent searches, responsive mobile navigation, persistent player and queue panel.
3. Use Supabase Auth with Google as the main registration/login flow, plus email/password registration, verification and password recovery. Google uses a dedicated Coverlane OAuth client, basic identity scopes and PKCE. Configure exact callback URLs. Never treat a local flag as authentication. Prepare Resend with a verified sending domain for public signup emails.
4. Add owner-only RLS tables for listener profiles, playlists, likes, follows and listening/search history. Save changes to Supabase. Keep creator administration separate from listener privileges. New listeners always have Liked Songs.
5. Add a web streaming endpoint that validates the Supabase user, checks current publication/like thresholds and returns short-lived private media URLs. One audio engine survives navigation, handles automatic next, seek, shuffle/repeat, loading/errors and stale play requests. Videos stay muted. No media preload for signed-out visitors.
6. Add playlist creation/renaming/deletion, song add/remove, profile editing, theme settings and account deletion. Preserve deep-link intent through sign-in.

## Verification

- Lint, strict website/root typechecks and production bundle build.
- Browser tests for account gates, auth success/errors/recovery, route/queue persistence, likes/playlists, search, seek/next/shuffle/repeat and responsive keyboard/dialog behavior.
- Backend tests for unauthenticated playback, hidden/deleted media and account isolation. Verify RLS using two disposable authenticated test accounts, then remove them.
- Kimi visual/interaction checks of reference, local build and production. Keep all test media muted; do not play sound through the laptop.
- Report production email delivery separately if domain verification or account sign-in needs the user. Do not claim public registration is ready until a real email round trip succeeds.

## Boundaries

This introduces real web listener accounts; the existing mobile prototype's local listener profile is not an authenticated web account. Creator imports remain developer-only, and creator ownership is never inferred from a public Instagram handle. Preserve existing App Store review notes and native playback behavior.
