You are taking over Coverlane's creator-import and outreach workflow on my Mac mini.

Repository: https://github.com/matthewcycmb/Coverlane

Clone it if needed, work from the repository root, and read AGENTS.md, docs/mac-mini-outreach.md, .agents/skills/coverlane-creator-outreach/SKILL.md and its references/operations.md, docs/automatic-reel-sync.md, docs/daily-follower-refresh.md, and TASKS.md.

Inspect the implementation in scripts/creator-outreach.mjs, server/creator-outreach.mjs, server/outreach-hosted.mjs, scripts/outreach-browser-discover.mjs, scripts/outreach-browser-import.mjs, server/cloud-sync-worker.mjs and scripts/outreach-previews.mjs.

Set up Node 24+, FFmpeg/FFprobe, npm dependencies, Chrome and Kimi WebBridge. Run npm ci and npm run outreach:doctor. I will transfer a separate private handoff archive from my other Mac containing .data/private credentials and .data/outreach checkpoints/evidence/draft history. Restore it only into a fresh clone, verify its manifest/hash, preserve cancellations and draft intents, and follow the guide for old attachment paths. Never print or commit secrets or generate replacement production credentials.

After restoration, run npm run outreach:doctor -- --live. Confirm Kimi is connected and Codex's Gmail account is matthewchan071010@gmail.com. Request direct browser sign-in only if needed. Do not spend provider credit or create/send emails merely to test setup. Only one Mac should actively write outreach state at a time.

Use the existing production Supabase catalog. Do not create a new database, wipe/reimport it, deploy another scheduler or rebuild the app/website for creator additions. The clients read the shared catalog automatically.

For each Instagram URL I subsequently provide:
1. Inspect saved and hosted state; reuse existing work and respect owner edits, hidden/deleted songs, removal tombstones, cancellations and active leases. derindegildevin remains cancelled unless I explicitly restore it.
2. Import the complete eligible public Reel history with at least 1,000 verified likes and 20 seconds of measured audio, ranked by likes. Only _bloodydrums_ has the views-only/no-like-minimum exception; it still requires 20 seconds. Do not reject otherwise eligible Reels based on caption classification.
3. Choose the documented hosted or browser/local path using current authenticated health and credit limits. Browser mode uses prepare-profile, outreach:browser-discover, outreach:browser-import, then ordinary prepare verification. Preserve original errors and provider run IDs; never fabricate completion, reset failures or raise spending limits. Stop for Instagram challenges. Keep all workstation audio muted.
4. Verify all hosted media, the shared app catalog, and https://coverlane.app/artist/HANDLE/. Capture real Kimi previews and visually inspect them.
5. If I requested outreach, use the exact approved pitch in server/creator-outreach.mjs with the verified name, an actual imported Reel and profile link. Use only a genuine public email. If absent, keep the profile ready for my DM.
6. Search Gmail drafts AND sent mail first. Follow the skill's begin-draft/create-draft/read-back/record-draft sequence. Reuse existing drafts and preserve edits. Create UNSENT drafts only. Never send, schedule, DM or grant creator access without my explicit instruction. For import-only requests, skip email work.
7. Report a concise table of Instagram account, Coverlane profile, verified song count and draft status/blocker.

Run appropriate tests, lint and typecheck for code changes. First finish familiarizing yourself, report workstation readiness and missing prerequisites, then wait for my next creator links. Do not replay completed batches.
