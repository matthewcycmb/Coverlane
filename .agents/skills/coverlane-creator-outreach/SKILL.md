---
name: coverlane-creator-outreach
description: Import a supplied public Instagram cover artist into Coverlane, verify the songs and live profile, capture preview attachments, and create a personalized unsent Gmail outreach draft using Matthew's approved pitch. Use for Coverlane creator outreach or a creator link supplied for this workflow; not for unrelated Instagram research or bulk sending.
---

# Coverlane creator outreach

The user supplies one public Instagram creator URL at a time. Work in `/Users/matthewchan/Songify/Songify`. The user has authorized profile creation/import and **Gmail drafts**, not sending. Run the sequence through the connected Gmail tools; no Gmail password or new OAuth app is needed. There is no automatic send operation.

## Prepare the creator

1. Run `npm run outreach -- prepare '<profile URL>'`. This resumes or creates the hosted import, verifies every published audio/video/poster and the actual public/mobile catalogs, finds public contact evidence, and stores a verified imported Reel reference in the checkpoint. State is under `.data/outreach/<username>/`. Never print private credentials or raw provider media URLs.
2. Wait for completion and inspect `stage`, the actual song count and `contactCandidates`. Respect the established 1,000-like minimum and 20-second measured audio minimum (inclusive; unknown durations cannot publish), public profiles only, descending likes, and creator/admin deletions. The explicitly approved `_bloodydrums_` exception imports all available Reels ≥20 seconds without a like minimum and ranks only by verified views; never apply this exception to another account. Existing public profiles are reused without downloading their media again. Cloud imports have bounded free-credit spending. An incomplete/capped/failed import is not successful: preserve progress and report the specific obstacle. Don't silently raise budgets or reset failed provider runs.
3. Confirm the contact still appears in that creator's public bio/contact section using Kimi, or use the just-completed profile lookup's timestamped `public-contact-evidence.json`. For older imported profiles, don't assume an old stored email is current. If `needs_contact`, don't guess; inspect their public contact information or ask Matthew. Two different published addresses are ambiguous; ask which one. After inspecting evidence, update only `state.contact` with `{email,source,evidence}`, then set `stage` to `awaiting_previews`. Keep the original candidate evidence. Never infer first names from an ambiguous display name; the template uses the verified full display name. Set `state.artistType` to a verified plural such as `cellists` or `guitarists` only when supported by the profile or actual previews; otherwise the template uses `cover artists`.
4. Use the Kimi WebBridge skill's health check, then `npm run outreach:previews -- '<username>'`. The helper uses installed Chrome through Playwright in an isolated, muted browser, captures the actual public page at 1280 × 1000 without Kimi’s blue automation outline, and closes the browser. The first image shows the profile banner and top songs; the second starts at the play/follow controls with more songs. It waits for fonts, the banner and visible artwork, and saves preview-capture.json. Kimi remains the interactive profile/Reel verification tool. View the saved image to confirm it contains the correct name, loaded artwork and song list. No media should play aloud. If rendering is broken, fix/retry the preview before drafting.
5. Run `npm run outreach -- attach '<username>' '<absolute screenshot path>'` (up to three PNG/JPEG screenshots). This creates `email.txt` and `email.html` from Matthew's supplied wording. It mentions attachments only when actual preview files exist. No audio/video attachments are needed. The approved December 4 format uses the subject `<creator name>, I made a playlist for you`, Arial at 16 px in regular weight, and the exact wording in `server/creator-outreach.mjs`. It asks for an email reply and refers to attached previews; do not add the old call request, Reel link, or profile URL to the body.

## Create and verify the Gmail draft

Discover the connected Gmail tool schemas through `ALL_TOOLS`. Prefer the Gmail connector over browser automation.

1. Call `gmail_get_profile`; verify the account is `matthewchan071010@gmail.com`.
2. Search Gmail drafts **and sent mail** for the exact creator preview URL; also search the exact recipient and subject to catch interrupted saves. Read potential matches. The explicitly labeled `Coverlane outreach system — QA (unsent)` draft addressed to Matthew is a test, not an artist outreach record. Reuse an existing artist draft; if already sent, stop and report it. Don't overwrite Matthew's edits or create a follow-up without instruction.
3. If no match, save `.data/outreach/<username>/gmail-check.json`:
   ```json
   {"account":"matthewchan071010@gmail.com","username":"the_handle","recipient":"verified-address@example.com","checkedAt":"ISO timestamp","matches":[]}
   ```
   Populate this from the actual Gmail results, never fabricate a check. Run `npm run outreach -- begin-draft '<username>' '<check path>'`. It records the pending attempt before returning the exact Gmail `create_draft` arguments. Call **create_draft**, never send_email/send_draft. Attachment paths are provided as `attachment_files`; if the connector cannot access local files, use Kimi's Gmail compose/upload UI as described below.
4. Read back the saved Gmail message. Verify the actual To, Subject, personalized body/links, DRAFT label with no SENT label, and each attachment's filename/size. Save the tool response privately. Normalize a receipt with `{account,to,subject,id,messageId,bodyHash,isDraft:true,isSent:false,attachments:[{filename,bytes}]}`. `id` is the stable Gmail draft ID, `messageId` its current message ID, and `bodyHash` is SHA-256 of the **read-back plain-text body**, after normalizing CRLF to LF and trimming final newlines. Do not derive the receipt hash from the expected file without comparing the real message.
5. Run `npm run outreach -- record-draft '<username>' '<receipt path>'`. Report the creator link, imported track count, recipient, and saved draft link. Nothing is sent.

After an uncertain create error, don't blindly retry. Search Gmail again. A matching existing message should be verified/recorded. If two fresh searches still find none, wait at least a minute after the attempted create, write the actual empty check and run `reconcile` before another `begin-draft`. A known saved draft remains authoritative even if it was manually deleted: ask before recreating it.

### Gmail browser fallback for local attachments

If the connector explicitly cannot upload the local screenshot, open a separate Gmail compose tab using Kimi in the confirmed account. Fill recipient, subject and the saved plain-text body; upload screenshots with Kimi's `upload` to the native file input. Wait for upload completion and Gmail's saved-draft confirmation, then close the compose window (never click Send). Search/read back through the Gmail connector and finish the same receipt checks. If access is unavailable, keep the prepared package and state pending rather than claim a saved Gmail draft.

## Commands and readiness

`npm run outreach -- status '<profile>'` reports persistent state. `payload` previews exact draft arguments without reserving a Gmail mutation. `begin-draft` prevents concurrent duplicate attempts. Imported catalogs update without a mobile build. Template prose lives in `server/creator-outreach.mjs`; change it only when Matthew requests a new pitch. User-supplied marketing claims remain his supplied copy, not claims independently verified by this workflow.

Read `references/operations.md` only for import errors, execution tests, or the per-creator artifact layout.
