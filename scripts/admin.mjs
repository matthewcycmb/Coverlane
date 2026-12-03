import { existsSync, readFileSync } from 'node:fs';
import { meetsLikeMinimum } from '../supabase/functions/_shared/catalog.mjs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const args = process.argv.slice(2);
const hosted = args[0] === '--hosted'; if (hosted) args.shift();
const [command, username, value] = args;
const key = hosted ? readFileSync('.data/private/songify-cloud-admin', 'utf8').trim() : process.env.SONGIFY_ADMIN_TOKEN;
if (!key) throw new Error('Run npm run setup to create the private developer credential.');
const base = process.env.SONGIFY_ADMIN_URL || (hosted ? 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify' : `http://127.0.0.1:${process.env.SONGIFY_PORT || 8787}`);
if (hosted && ['creator-code', 'revoke'].includes(command)) {
  const r = await fetch(base.replace(/\/songify$/, '/mobile-account') + (command === 'creator-code' ? '/issue' : '/revoke'), { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ username, email: value }) });
  const data = await r.json(); if (!r.ok) throw new Error(data.error);
  if (command === 'creator-code') console.log(`Private creator code for @${data.username}: ${data.code}\nRecipient: ${value}\nExpires: ${data.expiresAt}\nSingle use. The recipient must sign in with this verified email. Share privately.`);
  else console.log('Creator access and all creator sessions revoked.');
  process.exit(0);
}
const commands = {
  import: ['/api/imports', { profile: username }],
  invite: ['/api/admin/invites', { username }],
  revoke: ['/api/admin/revoke', { username }],
  sync: ['/api/admin/sync', { username, enabled: value !== 'off', mode: value === 'review' ? 'review' : 'auto_songs' }],
  publish: ['/api/admin/tracks', { username, trackId: value, status: 'published' }],
  hide: ['/api/admin/tracks', { username, trackId: value, status: 'hidden' }],
  remove: ['/api/admin/remove', { username, confirmUsername: username }],
  review: ['/api/admin/creators'],
  status: ['/api/admin/creators'],
};
if (!commands[command] || !username && !['status', 'review'].includes(command)) {
  console.log('npm run admin -- import <profile-link>\nnpm run admin -- --hosted invite <username>\nnpm run admin -- sync <username> [auto_songs|review|off]\nnpm run admin -- --hosted review [username]\nnpm run admin -- --hosted publish|hide <username> <track-id>\nnpm run admin -- --hosted revoke <username>\nnpm run admin -- remove <username>');
  process.exit(command ? 1 : 0);
}
const [route, body] = commands[command];
const response = await fetch(`${base}${route}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
const data = await response.json();
if (!response.ok) throw new Error(data.error);
if (data.creators) console.log(JSON.stringify(data.creators.filter(p => !username || p.username === username).map(p => ({ username: p.username, sync: p.sync, published: p.tracks.filter(t => meetsLikeMinimum(t) && (!t.publication || t.publication.status === 'published')).length, review: command === 'review' ? p.tracks.filter(t => t.publication?.status === 'pending').map(t => ({ id: t.id, title: t.title, reason: t.publication.reason, sourceUrl: t.sourceUrl })) : undefined })), null, 2));
else if (command === 'invite') console.log(`Private one-time access code for @${data.username}:\n${data.code}\nExpires ${new Date(data.expiresAt).toISOString()}. Share only with the verified creator; never put it on their public profile.`);
else console.log(JSON.stringify(data.tracks ? { username: data.username, changed: value } : data, null, 2));
