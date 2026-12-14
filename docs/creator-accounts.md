# Creator accounts and the public catalog

Creators use the same Home, Search, Library, Liked Songs, personal playlists, playback, and listening history as listeners. A private creator session adds editing controls to their own Profile tab:

- Change name, Instagram-default profile photo, banner, biography, and main playlist name.
- Create named public playlists from their published songs. Add/remove songs, arrange their order, rename, or delete a playlist.
- Review imports held manually, publish eligible songs, hide songs, or delete songs from Coverlane.

Deleting a public playlist keeps its songs. Deleting a song removes it from the public catalog and public playlists. A retained deletion record prevents subsequent full or partial imports from restoring it. Instagram content is unchanged. Publishing requires a verified integer like count of at least 1,000. Missing/hidden counts fail that rule. Existing tracks below it are retained privately and excluded from playback and public pages.

## Granting access

Open **[Manage creator access](https://coverlane.app/creator/access)** while signed
in to Matthew's verified administrator account. Choose the creator, enter the
recipient's exact Coverlane signup email, and grant access. The recipient opens
**[Creator studio](https://coverlane.app/creator)** to edit the assigned profile.
Google sign-in or a confirmed email signup is required. Grants can be prepared
before signup; unverified accounts cannot use them. Revoke an assignment from the
same page. This does not change the recipient's personal library or Instagram account.

The developer can prepare a public creator profile without giving that creator access. An imported Instagram link does not prove ownership. The older native code flow also remains available for existing accounts:

```sh
npm run admin -- --hosted invite christianlittleguitar
```

The code is printed only to that terminal. Send it privately to the verified creator. In the app they open Settings → Creator access and enter it. Codes expire after seven days and can be used once; native sessions are stored in Keychain/Keystore and expire after 30 days. Revoke access with `npm run admin -- --hosted revoke <username>`.

The creator account cannot alter another creator, import profiles, change Instagram like counts, or bypass the 1,000-like rule. Matthew's own account remains a listener account unless he explicitly connects a verified creator identity.

## Catalog operations

```sh
npm run admin -- import https://www.instagram.com/example/
npm run admin -- remove example
npm run admin -- --hosted review example
npm run admin -- --hosted publish example REEL_ID
```

Import and removal run on the developer service. The integrated publisher synchronizes the hosted catalog every minute. Explicit profile removals purge hosted media and create a tombstone against stale imports. Public owner edits are retained during subsequent synchronization. Re-adding an intentionally removed creator requires an explicit operator recovery; routine imports do not silently undo removal.

Likely songs publish automatically only when they also meet the like threshold. Ambiguous content remains in Review. Classification uses caption/title/duration signals; it is not an audio transcription or a guarantee that every Reel is a song. Instagram can expose only the public profile grid; the job records when Reels hidden from that grid could not be enumerated. Hourly new-Reel checks still require the developer Mac, import service, and connected Instagram browser. Existing playback is hosted independently.

## Personal links

All profiles share one current catalog with the mobile app:

- `https://coverlane.vercel.app/artist/<username>/`
- `https://coverlane.vercel.app/artist/<username>/?track=<reel-id>`
- `https://coverlane.vercel.app/artist/<username>/?playlist=<playlist-id>`

The website homepage, artist pages, and sitemap read the public API at request time with `Cache-Control: no-store`. Adding, editing, or deleting a creator needs no website rebuild. Removed creators, unavailable songs, and removed public playlist IDs return 404. Legal/support pages remain static; report links resolve their context from the live catalog.

## Verification

Automated checks cover tab-stack and scroll preservation, creator editing and playlist UI, cross-owner rejection, media/photo ownership, ordered playlist lifecycle, 999/1,000/hidden-count boundaries, and deleted-song retention during full and partial synchronization. Live hosted checks use temporary private QA profiles and remove them afterward.

## Website creator studio (December 2, 2026)

Matthew's verified Coverlane account has administrator access at
`https://coverlane.app/creator/access` (also Profile → Manage creator access).
Choose a creator and enter the exact email used for Coverlane, then **Grant access**.
Grants can be made before signup. Google login or a confirmed email signup binds the
pending grant to the verified user ID. No invitation email is sent automatically.

Artists open **Profile → Creator studio** or `https://coverlane.app/creator`, choose
an assigned creator, and edit:

- Display name, multiline biography, profile photo, banner, main playlist name/cover.
- Song titles and artwork; publish eligible songs, hide them, or remove them.
- Public playlists: names, descriptions, covers, selected songs and their order.
  Deleting a playlist retains its songs.

A person can manage several creators, and a creator can have several assigned people.
The connected Instagram username, imported engagement/listener counts, audio sources,
and publication eligibility remain system-managed. This does not transfer control
of the Instagram account. Listener libraries remain separate from creator playlists.

**Revoke access** takes effect on the next request, including an already open editor.
The older operator-wide revoke command also removes website email grants. Existing
native ownership is honored; revoking that recipient from the website removes their
native ownership and credentials too. A deleted user account cannot automatically
reclaim a previously bound grant by creating a replacement account with the same email;
the administrator must explicitly grant access again.

`creator-console` verifies each bearer token with Supabase Auth. The service-only
`cl_web_creator_access` function reads the verified identity, checks administrator or
creator grants, locks authorization during writes, and calls the existing validated
catalog mutations. There are no client-readable grant/admin tables and no public
self-claim or administrator-role update endpoint. Administrator IDs are provisioned
through the database, never browser metadata. Grants and edits create private audit
records. Imported snapshots preserve profile overrides, public playlists and song edits.

The studio and access management routes are excluded from session recording. Their
content is additionally marked `data-private`. Form values, recipient emails and
uploaded image data are not analytics events.

Verification commands:

```sh
node scripts/test-web-creator-access-db.mjs --deployed
node scripts/verify-web-creator-access.mjs
npx playwright test --config website/playwright.config.ts creator-studio.spec.ts --workers=1
npx playwright test --config website/playwright.webkit.config.ts creator-studio.spec.ts --workers=1
```

The SQL check rolls back its fixtures. The live check uses disposable verified accounts
and private QA creator profiles, and removes accounts, grants, uploaded images and
fixture audit entries in `finally`. Results are saved without credentials in
`.data/creator-studio/live-verification.json`.

## Native email-granted creator accounts (December 5, 2026)

The app now exposes **Creator accounts** from the Profile menu, listener profile,
and Settings in private TestFlight **1.0.0 (30)**. It lists the verified account's server-authorized creators. Selecting
one makes the Profile tab its editable creator profile; **Use my listener profile**
returns to the personal profile without changing likes, follows, or saved playlists.
The last selection is remembered separately for each login. Administrators can
manage all creators and see **Manage creator access**, with email assignment,
confirmation, pending/active status, and revocation.

Email-granted edits and photo uploads use the same `creator-console` JWT endpoint
as the website. They never exchange a grant for a reusable creator credential.
Permissions refresh when the app resumes and when Creator accounts opens; the
server checks every operation regardless of the displayed list. Failed authorization
clears the active editor. Requests from an earlier login or creator selection
cannot replace the current profile. An open profile form stops saving if its
account changes or access disappears. Private image previews are scoped to the
current account and discarded on switching/sign-out.

Existing native code-based ownership and its account-deletion flow remain supported.
Email assignments grant profile/catalog editing; deleting the entire imported
creator account remains with the existing owner/operator flow. No Instagram
credentials, recipient passwords, emails, or admin secrets are bundled in the app.

Local release evidence and test results for this integration are in
`.data/creator-account-link/`. The explicit Christian Little assignment requested
in this session was applied through the existing audited grant function, with the
verified recipient and active assignment read back. Recipient details remain in
private evidence, not this document.

Verification passed: lint, typecheck, 331 application tests (one existing skip),
eight WebKit mobile/desktop studio scenarios, 26 live permission checks, and the
rolled-back SQL authorization suite. Two iPhone simulator flows cover exact-email
grant/revoke, switching between creators, saving a creator profile, and returning
to the unchanged listener profile. The simulator uses isolated service fixtures;
the separate live checks verify the deployed authorization service with disposable
accounts. A regression check covers foreground refresh during an in-flight edit.

## Creator profile restoration and song ordering

The Profile tab distinguishes a saved creator that is still loading from an
explicit listener selection. Previously, it rendered the personal profile whenever
`account` was null. Cold starts therefore flashed the personal profile during the
access-list request and the subsequent creator-profile request, despite preserving
the correct creator choice on disk. `profileReady` now waits for the selected
creator's profile, scoped to the current login. A connection failure retains the
selection and offers retry/account selection. Foreground refresh keeps the loaded
creator visible; revoked access still clears the editor.

Published songs in Manage songs have Newest, Oldest and Most liked controls.
Newest is the default; dates use the original `publishedAt`, and Most liked uses
`likeCount` with newest first for ties. Unknown values stay last. Sorting copies
the displayed list without rewriting the public playlist, and song previews follow
that displayed order. Creator profiles no longer show the Recent listening button.

Regression coverage: `server/tests/creator-accounts.test.mjs` checks both phases
of cold restoration, offline/retry, foreground refresh, listener selection and
login isolation. `server/tests/creator-song-order.test.mjs` checks date/like order,
missing metadata and catalog immutability. `tests/native/CreatorRefinementChecks.swift`
uses an isolated account with delayed access/profile responses to exercise the
actual screens and persisted selection in the iPhone simulator. The original
screen failed this test by displaying `own-profile` before the creator loaded.
Local evidence is saved in `.data/creator-studio-refinement/`.

Verified locally: both iPhone simulator scenarios pass, including a second cold
launch and foreground refresh. All 337 application tests pass (one existing skip),
as do lint and TypeScript checks. These refinements shipped in private TestFlight
**1.0.0 (31)**. Apple processing is VALID, beta review is APPROVED, and the build is
IN_BETA_TESTING in Coverlane Device Testing, verified December 6 at 03:21 UTC.
Release evidence is in `.data/testflight-creator-refinement-dec5/`.
