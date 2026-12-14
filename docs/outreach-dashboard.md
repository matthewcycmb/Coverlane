# Private outreach dashboard

Find Coverlane Outreach in the owner’s private Sites workspace. The dashboard URL, project ID and automation ID are kept in the local copy at `.data/outreach-dashboard/outreach-dashboard-private.md`.

This is an owner-only Sites application, separate from the Expo app and public Coverlane website. Its dedicated source checkout is `.data/sites/coverlane-outreach-desk/`, synchronized to the Site's private source repository. Recover it with Sites source tools if that local checkout is missing. Do not publish the source or mail snapshots into the Coverlane repository.

The dashboard tracks Gmail Sent history, human replies, current drafts, last contact dates and follow-up suggestions. Coverlane outreach is the default view; all email is a secondary view. Counters, dates, conversation history and follow-ups are scoped to the selected view. Draft categories are verified against full message text and cached by Gmail message ID. Follow-up timing and private notes persist in separate runtime storage. It never sends or modifies email.

An hourly Sites automation refreshes the data. Always inspect `get_site` and its linked automations before making schedule changes; do not duplicate the schedule. The page refreshes persisted data every minute and shows the last completed Gmail sync.

Read the versioned runtime update instructions through `outreach_read_instructions`. The supported service endpoint is `POST /api/agent`; `/mcp` uses native plugin authentication. Obtain existing service access through Sites `get_site`, hold it only in memory, and send it exclusively to this Site using `OAI-Sites-Authorization`. Never create or rotate credentials just to check access. Preserve owner-only access.

Syncs fully paginate Sent IDs and drafts, merge new/changed conversations, validate counts and coverage, and atomically replace the snapshot. Partial or conflicting syncs leave the previous complete snapshot visible. Gmail data belongs only in private runtime storage and ignored local checkpoints under `.data/outreach-dashboard/`, never in source or deployment assets.

Reply metrics are based on a human sender replying within a conversation after an outgoing message addressed to that sender. Bounces and automatic responses are excluded; unrelated new threads are not inferred to be replies. Each recipient is a separate contact, while a multi-recipient message counts once as sent.

Validation at initial release: 13 domain/sync tests; desktop and phone browser checks; private service writer and readback; anonymous access rejected; root lint and typecheck passed. No Coverlane mobile code was changed for this dashboard.

Dashboard-only draft removal uses persistent `hiddenDraftIds` in settings. It leaves Gmail untouched and survives later syncs and draft edits. Hide or restore exact stable draft IDs with `outreach_set_draft_visibility` after a user request. Keep hidden IDs out of source files.

The headline outreach counter is People contacted: unique recipient email addresses with at least one sent message in the selected Coverlane scope and date range. Follow-ups do not increase that count. The former raw Emails sent card is removed; replies and visible drafts remain alongside the contact counter.

Saved follow-ups use persistent contact preferences, independently of the seven-day default cadence. Use `outreach_set_follow_ups` with reviewed contact emails, exact `lastSent` values and current settings revision after user authorization. Replies or later outgoing messages retire the saved selection on the next Gmail sync. The direct saved-list link is `/?view=due&queue=saved`; the default Follow-ups view also includes contacts due by the configured schedule. Preserve contact notes and hidden drafts when updating this list.
