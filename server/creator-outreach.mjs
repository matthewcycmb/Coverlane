import { meetsImportMinimum, withCreatorPolicy, engagementCount } from '../supabase/functions/_shared/catalog.mjs';
import { createHash, randomInt } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import { parseProfile } from './domain.mjs';

export const OUTREACH_SENDER = 'matthewchan071010@gmail.com';
export const OUTREACH_VERSION = 1;
export const profileLink = username => `https://coverlane.app/artist/${parseProfile(username)}/`;
export const digest = value => createHash('sha256').update(value).digest('hex');
export const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function publicContacts(profile) {
  // Only evidence from this creator's public profile; never generate addresses.
  const evidence = [profile.biography || '', profile.businessEmail || '', profile.publicEmail || ''].join('\n');
  const emails = [...new Set((evidence.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}/gi) || []).map(x => x.toLowerCase()))];
  return emails.map(email => ({ email, source: `https://www.instagram.com/${parseProfile(profile.username)}/`, evidence: evidence.split('\n').find(line => line.toLowerCase().includes(email))?.trim() }));
}

export function verifyProfileShape(profile, username, { allowStaged = false } = {}) {
  username = parseProfile(username);
  if (profile.username !== username || profile.source && profile.source !== 'instagram' || !profile.name || !profile.avatar || profile.deleting || profile.reviewOnly && !allowStaged) throw new Error('Creator profile is missing, hidden, or does not match the requested Instagram account.');
  const tracks = profile.tracks || [];
  if (!tracks.length) throw new Error('No eligible songs are published; outreach is not ready.');
  const ids = new Set();
  for (const t of tracks) {
    if (!/^[\w-]{5,20}$/.test(t.id) || ids.has(t.id)) throw new Error('Invalid or duplicate track.');
    ids.add(t.id);
    if (!meetsImportMinimum(withCreatorPolicy(t, username)) || t.publication && t.publication.status !== 'published') throw new Error('Ineligible or unpublished track.');
    for (const key of ['audio','video','artwork']) if (!t[key] || path.basename(t[key]) !== t[key] || !t[key].startsWith(`${username}-`)) throw new Error('Missing or incorrect media file.');
    const source = new URL(t.sourceUrl);
    if (source.protocol !== 'https:' || !['www.instagram.com','instagram.com'].includes(source.hostname) || source.pathname !== `/reel/${t.id}/` || source.username || source.password) throw new Error('Track source does not match the imported Reel.');
  }
  if (tracks.some((t, i) => i && engagementCount(withCreatorPolicy(tracks[i - 1], username)) < engagementCount(withCreatorPolicy(t, username)))) throw new Error('Playlist must be ranked by its engagement metric.');
  return tracks;
}

export function selectCover(tracks, savedId, pick = randomInt) {
  const saved = tracks.find(t => t.id === savedId);
  if (saved) return saved;
  if (!tracks.length) throw new Error('No verified cover available.');
  return tracks[pick(tracks.length)];
}

export function composeOutreach({ name, username, coverUrl, attachmentCount }) {
  if (!attachmentCount) throw new Error('Attach a verified profile preview before composing the email.');
  if (!/^https:\/\/(?:www\.)?instagram\.com\/reel\/[\w-]{5,20}\/$/.test(coverUrl)) throw new Error('Use a verified Instagram Reel link.');
  const preview = profileLink(username);
  const greeting = String(name || '').replace(/[\r\n]+/g, ' ').trim();
  if (!greeting) throw new Error('A real creator name is required.');
  const paragraphs = [
    `Hey ${greeting},`,
    'I know you’re busy, so I’ll keep this short.',
    'I’m Matthew, I’m in high school and I love building products people actually use (and listening to good music)',
    'I previously built and grew konvoinstall.com solo, an app that removes Reels from Instagram and only shows your Messages.\n(It has 30K+ downloads across 100 countries and growing on the appstore)',
    'I’m also a content creator with 13.1K+ followers https://www.instagram.com/matthewasherelol/ where I post videos about the side projects I built.',
    'And currently, I’m building Coverlane, the Spotify for Instagram Cover Artists',
    'Its a free platform for Instagram cover artists like you to have your own playlist, imported from the Reels you post so your fans can listen to your work on repeat in one place.',
    'The app is not out yet but I’m inviting a few guitarists to help shape the product, because it is currently in its very early stages and I’d love to include you!',
    `I think your work is going to be the next big thing, and I really like this cover you made: ${coverUrl}`,
    `I’ve already set up what your profile would look like and imported the music you made, you can check the attachments below, and a preview link: ${preview}`,
    'If you are interested, would you be down for a quick 15-minute call this week? I would love your honest take!',
    'Best, Matthew Chan',
  ];
  const text = paragraphs.join('\n\n');
  const html = paragraphs.map(p => `<p>${escapeHtml(p).replace(/https:\/\/[^\s<]+/g, u => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>')}</p>`).join('\n');
  return { subject: `I built your Coverlane profile, ${greeting}`, text, html };
}

export async function readState(dir) {
  try { return JSON.parse(await readFile(path.join(dir, 'state.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}
export async function saveState(dir, state) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const next = path.join(dir, `state.${process.pid}.tmp`);
  await writeFile(next, JSON.stringify(state, null, 2), { mode: 0o600 });
  await rename(next, path.join(dir, 'state.json'));
}
export async function withOutreachLock(dir, work) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const lock = path.join(dir, 'lock');
  let handle;
  try { handle = await open(lock, 'wx', 0o600); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    // A killed CLI can resume, but a second live process cannot race it.
    const pid = Number(await readFile(lock, 'utf8'));
    let alive = true;
    try { process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') alive = false; }
    if (!pid || alive) throw new Error('This outreach job is already running.');
    await unlink(lock); handle = await open(lock, 'wx', 0o600);
  }
  await handle.writeFile(String(process.pid));
  try { return await work(); } finally { await handle.close(); await unlink(lock); }
}

export function assertDraftReady(state, now = Date.now()) {
  if (state.draft?.id) throw new Error('A Gmail draft already exists; reuse it instead of creating a duplicate.');
  if (state.draftIntent) throw new Error('A draft creation is pending reconciliation. Search Gmail before retrying.');
  if (state.stage !== 'ready_to_draft' || state.error) throw new Error('The outreach job is not ready to draft.');
  const checkedAt = Date.parse(state.verification?.checkedAt);
  if (!Number.isFinite(checkedAt) || now < checkedAt || now - checkedAt > 86400000) throw new Error('Refresh profile/media verification before drafting.');
  if (!state.contact?.email || !state.contact?.source || !state.contact?.evidence) throw new Error('A verified public contact email is required.');
  if (!state.attachments?.length || !state.message) throw new Error('Preview attachments and email text are required.');
}

export function gmailPayload(state) {
  return { from_address: OUTREACH_SENDER, to: state.contact.email, subject: state.message.subject,
    payload: { mime_type: 'multipart/alternative', parts: [
      { mime_type: 'text/plain', charset: 'UTF-8', body: { content: state.message.text } },
      { mime_type: 'text/html', charset: 'UTF-8', body: { content: state.message.html } },
    ] }, attachment_files: state.attachments.map(a => a.path) };
}
