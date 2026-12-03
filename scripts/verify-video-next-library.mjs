// Isolated mobile-web smoke test. Audio output is disabled in Chrome; the
// disposable listener and their playlists are removed even if a check fails.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const admin = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = r => { if (r.error) throw r.error; return r.data; };
const root = '.data/video-next-library', origin = 'http://localhost:4182';
mkdirSync(root, { recursive: true });
const checks = [], faults = [], email = `video-${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa9!';
let uid, browser, page, failure;
try {
  uid = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  ok(await admin.from('cl_profiles').upsert({ user_id: uid, display_name: 'Library QA' }));
  ok(await admin.from('cl_onboarding').upsert({ user_id: uid, birthday: '2000-01-01', step: 'complete', completed_at: new Date().toISOString() }));
  const personalIds = [randomUUID(), randomUUID()];
  ok(await admin.from('cl_playlists').insert(personalIds.map((id, i) => ({ id, user_id: uid, name: ['Night drive', 'Acoustic favorites'][i], track_ids: [] }))));
  const catalog = await (await fetch(`${supabaseUrl}/functions/v1/songify/api/library`)).json();
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page = await context.newPage(); page.setDefaultTimeout(30000); page.on('pageerror', e => faults.push(e.message));
  await page.goto(origin + '/onboarding/login');
  await page.getByLabel('Email address').fill(email); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.waitForURL(origin + '/');
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  const divider = page.getByTestId('library-catalog-divider');
  const liked = page.getByRole('button', { name: 'View playlist collection:liked-songs', exact: true });
  const personal = personalIds.map(id => page.getByRole('button', { name: `View playlist collection:${id}`, exact: true }));
  await expect(divider).toBeVisible(); await expect(liked).toBeVisible();
  for (const p of personal) expect((await p.boundingBox()).y).toBeLessThan((await divider.boundingBox()).y);
  const list = page.getByTestId('library-playlists-list');
  await page.screenshot({ path: root + '/library-list.png' });
  const rendered = new Set();
  for (let step = 0; step < 20 && rendered.size < catalog.playlists.length; step++) {
    for (const name of await page.getByRole('button', { name: /^View playlist (?!collection:)/ }).evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label').slice(14)))) rendered.add(name);
    await list.evaluate(el => { el.scrollTop += 550; });
    await page.waitForTimeout(180);
  }
  expect([...rendered].sort()).toEqual(catalog.playlists.map(p => p.username).sort());
  await list.evaluate(el => { el.scrollTop = 0; });
  await page.getByRole('button', { name: 'Show grid', exact: true }).click();
  await expect(divider).toBeVisible();
  for (const p of personal) { const r = await p.boundingBox(); expect(r.y + r.height).toBeLessThanOrEqual((await divider.boundingBox()).y); }
  expect((await divider.boundingBox()).width).toBeGreaterThan(300);
  await page.screenshot({ path: root + '/library-grid.png' });
  await page.getByRole('button', { name: 'Show Artists', exact: true }).click();
  await expect(divider).toHaveCount(0);
  await expect(page.getByText('Artists you follow will appear here', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show Playlists', exact: true }).click();
  await page.getByRole('button', { name: 'Show list', exact: true }).click();
  await page.getByRole('button', { name: 'Sort library', exact: true }).click();
  await page.getByRole('button', { name: 'Alphabetical', exact: true }).click();
  expect(await page.getByRole('button', { name: /^View playlist / }).first().getAttribute('aria-label')).toBe('View playlist collection:liked-songs');
  await personal[0].click(); await expect(page.getByTestId('collection-name')).toHaveText('Night drive');
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  const firstCatalog = page.getByRole('button', { name: /^View playlist (?!collection:)/ }).first();
  const firstUsername = (await firstCatalog.getAttribute('aria-label')).slice(14);
  await firstCatalog.click(); await page.waitForURL(`${origin}/playlist/${firstUsername}`);
  expect(ok(await admin.from('cl_playlists').select('id').eq('user_id', uid)).map(p => p.id).sort()).toEqual(personalIds.sort());
  checks.push(`All ${catalog.playlists.length} catalog playlists below personal collections; divider spans odd-count grid; sorting, Artist filter and both routes work without saving catalog copies`);

  await page.getByRole('button', { name: 'Home', exact: true }).click();
  const card = page.getByTestId('random-song-card');
  await page.getByRole('button', { name: 'Play random song', exact: true }).click();
  await expect(page.getByTestId('discovery-elapsed-time')).not.toHaveText('0:00', { timeout: 20000 });
  const history = [];
  for (let pass = 0; pass < 4; pass++) {
    await expect(card.getByTestId('video-cover')).toBeVisible({ timeout: 20000 });
    const source = await card.getByTestId('video-cover').getAttribute('src');
    const title = await page.getByTestId('random-song-title').innerText();
    const file = decodeURIComponent(new URL(source).pathname.split('/').at(-1));
    expect(catalog.playlists.flatMap(p => p.tracks).some(t => t.video === file && t.title === title)).toBe(true);
    if (history.length) expect(source).not.toBe(history.at(-1).source);
    await expect.poll(async () => card.getByTestId('video-cover').evaluate(v => v.currentTime)).toBeGreaterThan(0);
    history.push({ title, file, source });
    await page.screenshot({ path: `${root}/web-next-${pass}.png` });
    if (pass < 3) await page.getByRole('button', { name: 'Next random song', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Pause random song', exact: true }).click();
  checks.push('Four real audio selections show matching changing video sources/titles and moving video clocks');
  writeFileSync(root + '/web-video-selections.json', JSON.stringify(history.map(({ title, file }) => ({ title, file })), null, 2));
  expect(faults).toEqual([]);
} catch (e) { failure = e.message; if (page) await page.screenshot({ path: root + '/browser-failure.png' }).catch(() => {}); throw e; }
finally {
  await browser?.close(); if (uid) ok(await admin.auth.admin.deleteUser(uid));
  writeFileSync(root + '/browser.json', JSON.stringify({ checks, faults, failure }, null, 2));
  console.log(JSON.stringify({ checks, faults, failure }));
}
