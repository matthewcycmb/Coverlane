import { meetsImportMinimum, withCreatorPolicy, engagementCount } from '../supabase/functions/_shared/catalog.mjs';
import { createHash, randomInt } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import { parseProfile } from './domain.mjs';

export const OUTREACH_SENDER = 'matthewchan071010@gmail.com';
export const OUTREACH_VERSION = 3;
export const profileLink = username => `https://coverlane.app/artist/${parseProfile(username)}/`;
export const digest = value => createHash('sha256').update(value).digest('hex');
export const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function publicContacts(profile) {
  // Only evidence from this creator's public profile; never generate addresses.
  const evidence = [profile.biography || '', profile.businessEmail || '', profile.publicEmail || ''].join('\n');
  // Social links such as www.tiktok.com/@guitar.les are URLs, not email
  // addresses. Keep the original evidence for the contact's source text.
  const biography = String(profile.biography || '').replace(/\b(?:https?:\/\/|www\.[^\s/@<>]+\/)[^\s<>]+/gi, ' ');
  const addressEvidence = [biography, profile.businessEmail || '', profile.publicEmail || ''].join('\n');
  const emails = [...new Set((addressEvidence.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}/gi) || []).map(x => x.toLowerCase()))];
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

export function composeOutreach({ name, greetingName, artistType = 'cover artists', attachmentCount, manualAttachments = false }) {
  if (!attachmentCount && !manualAttachments) throw new Error('Attach a verified profile preview before composing the email.');
  const creatorName = String(name || '').replace(/[\r\n]+/g, ' ').trim();
  const greeting = String(greetingName ?? name ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (!creatorName || !greeting) throw new Error('A real creator name is required.');
  const creators = String(artistType || 'cover artists').replace(/[\r\n]+/g, ' ').trim() || 'cover artists';
  const paragraphs = [
    greetingName === undefined ? `Hey ${greeting},` : `Hey, ${greeting}`,
    "I'm Matthew. I'm 16 and I previously built an app (konvoinstall.com) to 30K+ downloads, and I have 13.1K followers on Instagram.",
    'I came across your profile and loved the covers you’ve made, so I put together a playlist of your music covers on Coverlane, the Spotify for Instagram cover artists.',
    "It's a free centralised platform for Instagram cover artists like you to have your own playlist.",
    `The app is currently in beta and I’m inviting a few ${creators} to help shape the product, because it is currently in its very early stages and I’d love to include you!`,
    'I think your work is going to be the next big thing',
    "I've already set up your profile and how your playlist would look like, so please see the attachments below",
    'If you are interested, let me know by replying to this email!',
    '(P.S I reply in under 5 minutes)',
    'Best,\nMatthew',
  ];
  const text = paragraphs.join('\n\n');
  const body = paragraphs.map((p, index) => {
    let content = escapeHtml(p).replace(/\n/g, '<br>');
    if (index === 1) content = content.replace('konvoinstall.com', '<a href="https://konvoinstall.com" style="color:#1155cc;text-decoration:underline;font-family:inherit;font-size:inherit;font-weight:inherit;">konvoinstall.com</a>');
    return `<p style="margin:0 0 16px;">${content}</p>`;
  }).join('\n');
  const html = `<div dir="auto" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:400;font-style:normal;line-height:1.38;color:#000000;">${body}</div>`;
  return { subject: `${creatorName}, I made a playlist for you`, text, html };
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
  if (!Array.isArray(state.attachments) || (!state.attachments.length && state.draftPreferences?.manualAttachments !== true) || !state.message) throw new Error('Preview attachments and email text are required unless Matthew will add the attachments himself.');
}

export function gmailPayload(state) {
  return { from_address: OUTREACH_SENDER, to: state.contact.email, subject: state.message.subject,
    payload: { mime_type: 'multipart/alternative', parts: [
      { mime_type: 'text/plain', charset: 'UTF-8', body: { content: state.message.text } },
      { mime_type: 'text/html', charset: 'UTF-8', body: { content: state.message.html } },
    ] }, ...(state.attachments.length ? { attachment_files: state.attachments.map(a => a.path) } : {}) };
}
