import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';

const { supabaseUrl, supabaseKey } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(supabaseUrl, JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key, options);
const client = createClient(supabaseUrl, supabaseKey, options);
const origin = process.env.COVERLANE_VERIFY_ORIGIN || 'http://127.0.0.1:4192';
const ok = response => { if (response.error) throw response.error; return response.data; };
let uid, photo, browser;
const checks = [], errors = [];
try {
  const email = `share-${Date.now()}@qa.invalid`, password = randomBytes(18).toString('hex');
  uid = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: 'Share check' } })).user.id;
  ok(await client.auth.signInWithPassword({ email, password }));
  const creator = ok(await admin.from('sf_creators').select('username,data').eq('username', 'christianlittleguitar').single());
  const tracks = creator.data.tracks.filter(t => t.audio && t.likeCount >= 1000 && (!t.publication || t.publication.status === 'published')).slice(0, 3).map(t => creator.username + '/' + t.id);
  const playlist = ok(await client.from('cl_playlists').insert({ name: 'Shared morning covers', track_ids: tracks }).select('id').single());
  photo = uid + '/playlist-' + playlist.id + '-verify.png';
  ok(await client.storage.from('coverlane-listeners').upload(photo, readFileSync('/Users/matthewchan/Desktop/Blue_90B8F0.png'), { contentType: 'image/png' }));
  ok(await client.from('cl_playlists').update({ cover_path: photo }).eq('id', playlist.id));
  const token = ok(await client.rpc('cl_share_playlist', { playlist: playlist.id }));
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/shared/' + token);
  await expect(page.getByRole('heading', { name: 'Shared morning covers', exact: true })).toBeVisible({ timeout: 30000 });
  const image = page.getByRole('img', { name: 'Playlist cover', exact: true });
  await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByRole('button', { name: 'Play Shared morning covers', exact: true })).toBeEnabled({ timeout: 30000 });
  await page.screenshot({ path: '.data/personalized-home/shared-web.png' });
  checks.push('Anonymous shared link renders the real playlist and uploaded cover');
  await page.getByRole('button', { name: 'Play Shared morning covers', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Sign up for free', exact: true })).toBeVisible();
  checks.push('Shared playlist playback uses the existing account gate');
  ok(await client.rpc('cl_share_playlist', { playlist: playlist.id, enabled: false }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'This playlist is no longer shared.', exact: true })).toBeVisible();
  checks.push('Revoked links stop exposing the shared playlist');
  expect(errors).toEqual([]);
  checks.forEach(check => console.log('PASS', check));
} finally {
  await browser?.close();
  if (photo) await admin.storage.from('coverlane-listeners').remove([photo]);
  if (uid) await admin.auth.admin.deleteUser(uid);
  writeFileSync('.data/personalized-home/shared-web-checks.json', JSON.stringify({ origin, checks, errors }, null, 2));
}
