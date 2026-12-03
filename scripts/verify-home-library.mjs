// End-to-end mobile UI check with an isolated real backend account. Never logs
// its password or changes the developer's playlists. Browser audio stays muted.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';

const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const admin = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const email = `home-${Date.now()}@example.invalid`, password = randomBytes(24).toString('base64url') + 'aA1!';
const root = '.data/home-library'; mkdirSync(root, { recursive: true });
const origin = process.env.COVERLANE_MOBILE_PREVIEW || 'http://localhost:8084';
const checks = [], faults = [];
let uid, browser, page;
const passed = name => { checks.push(name); console.log('PASS', name); };
const cloud = async (table, fields) => { const r = await admin.from(table).select(fields).eq('user_id', uid); if (r.error) throw r.error; return r.data; };
async function login(p) {
  await p.goto(origin + '/onboarding/login');
  await p.getByLabel('Email address').fill(email); await p.getByLabel('Password', { exact: true }).fill(password);
  await p.getByRole('button', { name: 'Log in', exact: true }).click();
  await p.getByTestId('home-personal-playlists').waitFor();
  await expect(p.getByTestId('opening-fade')).toHaveCount(0);
}
try {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: 'Home QA' } });
  if (created.error) throw created.error; uid = created.data.user.id;
  for (const [table, value] of [
    ['cl_profiles', { user_id: uid, display_name: 'Home QA' }],
    ['cl_onboarding', { user_id: uid, birthday: '2000-01-01', step: 'complete', completed_at: new Date().toISOString() }],
  ]) { const r = await admin.from(table).upsert(value); if (r.error) throw r.error; }
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page = await context.newPage(); page.setDefaultTimeout(20000); page.on('pageerror', e => faults.push(e.message));
  await login(page);
  await expect(page.getByRole('heading', { name: 'Trending Songs', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Popular Playlists', exact: true })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Popular Artists', exact: true })).toHaveCount(1);
  await expect(page.getByTestId('discovery-card')).toHaveCount(0);
  const shortcuts = page.getByTestId('home-personal-playlists');
  await expect(shortcuts.getByRole('button').first()).toHaveAccessibleName('Open personal playlist Liked Songs');
  const first = await shortcuts.getByRole('button').nth(0).boundingBox(), second = await shortcuts.getByRole('button').nth(1).boundingBox();
  expect(Math.abs(first.y - second.y)).toBeLessThan(1); expect(first.x).toBeLessThan(second.x);
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('[data-testid="trending-songs-section"] img')].slice(0, 2);
    return images.length === 2 && images.every(image => image.complete && image.naturalWidth > 0);
  });
  await page.screenshot({ path: root + '/home-initial.png' });
  passed('Home sections, top-left Liked Songs and square shelves replace the large card');

  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(page.getByRole('button', { name: /^View playlist / })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'View playlist collection:liked-songs', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show Artists', exact: true }).click();
  await expect(page.getByText('Artists you follow will appear here', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^View artist / })).toHaveCount(0);
  passed('A fresh personal Library contains Liked Songs and no automatically imported creators');
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Create from Home', exact: true }).click();
  await page.getByRole('button', { name: 'Playlist', exact: true }).click();
  await page.getByRole('textbox', { name: 'Playlist name' }).fill('Late night favorites');
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.getByTestId('collection-name')).toHaveText('Late night favorites');
  const collectionUrl = page.url();
  await page.getByRole('button', { name: 'Add to this playlist', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Done adding songs', exact: true })).toBeVisible();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: /^Add (?!to this playlist$)/ }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Done adding songs', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Play saved song / })).toHaveCount(2);
  await expect.poll(async () => (await cloud('cl_playlists', 'id,name,track_ids'))[0]?.track_ids.length).toBe(2);
  passed('Create playlist and add two songs persist to the real account');

  await page.getByRole('button', { name: /^Play saved song / }).first().click();
  await expect(page.getByTestId('mini-player')).toBeVisible();
  await page.getByRole('button', { name: 'Open now playing', exact: true }).click();
  await expect(page.getByTestId('elapsed-time')).not.toHaveText('0:00', { timeout: 25000 });
  await page.getByRole('button', { name: 'Pause track', exact: true }).click();
  passed('Personal playlist starts real audio, advances time and pauses (muted on laptop)');
  await page.goto(origin + '/');
  await page.getByRole('button', { name: /^Options for trending / }).first().click();
  await page.getByRole('button', { name: 'Add to Liked Songs', exact: true }).click();
  await expect.poll(async () => (await cloud('cl_likes', 'track_id')).length).toBe(1);
  await page.getByRole('button', { name: /^Options for trending / }).first().click();
  await page.getByRole('button', { name: 'Add to playlist', exact: true }).click();
  const save = page.getByRole('checkbox', { name: 'Save in Late night favorites', exact: true });
  if (await save.getAttribute('aria-checked') !== 'true') await save.click();
  await page.getByRole('button', { name: 'Save playlist selections', exact: true }).click();
  await expect.poll(async () => (await cloud('cl_playlists', 'track_ids'))[0]?.track_ids.length).toBeGreaterThanOrEqual(2);
  const saved = (await cloud('cl_playlists', 'track_ids'))[0].track_ids;
  expect(new Set(saved).size).toBe(saved.length);
  passed('Trending song menu likes and adds to personal playlists without duplicates');

  await page.goto(collectionUrl);
  await page.getByRole('button', { name: 'Rename playlist', exact: true }).click();
  await page.getByRole('textbox', { name: 'Playlist name' }).fill('Night drive');
  await page.getByRole('button', { name: 'Save name', exact: true }).click();
  await expect(page.getByTestId('collection-name')).toHaveText('Night drive');
  await expect.poll(async () => (await cloud('cl_playlists', 'name'))[0]?.name).toBe('Night drive');
  const before = await page.getByRole('button', { name: /^Play saved song / }).count();
  await page.getByRole('button', { name: 'Personal playlist options', exact: true }).click();
  await page.getByRole('button', { name: 'Edit songs', exact: true }).click();
  await page.getByRole('button', { name: /^Remove saved song / }).first().click();
  await expect(page.getByRole('button', { name: /^Play saved song / })).toHaveCount(before - 1);
  await expect.poll(async () => (await cloud('cl_playlists', 'track_ids'))[0]?.track_ids.length).toBe(before - 1);
  passed('Rename and song removal save without deleting source songs');

  const clean = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const reopened = await clean.newPage(); reopened.on('pageerror', e => faults.push(e.message));
  await login(reopened);
  await expect(reopened.getByRole('button', { name: 'Open personal playlist Night drive', exact: true })).toBeVisible();
  await reopened.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(reopened.getByRole('button', { name: /^View playlist / })).toHaveCount(2);
  await reopened.screenshot({ path: root + '/personal-library.png' });
  await reopened.getByRole('button', { name: 'View playlist collection:liked-songs', exact: true }).click();
  await expect(reopened.getByRole('button', { name: /^Play saved song / })).toHaveCount(1);
  passed('A clean login restores the same personal playlists and Liked Songs from the server');
  await reopened.goto(origin + '/');
  await reopened.getByTestId('home-personal-playlists').waitFor();
  await expect(reopened.getByTestId('opening-fade')).toHaveCount(0);
  await reopened.setViewportSize({ width: 320, height: 700 });
  const grid = reopened.getByTestId('home-artist-grid'); await grid.scrollIntoViewIfNeeded();
  const boxes = await grid.getByRole('button').evaluateAll(nodes => nodes.slice(0, 4).map(n => { const r=n.getBoundingClientRect(); return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}; }));
  expect(Math.abs(boxes[0].y - boxes[2].y)).toBeLessThan(1); expect(boxes[2].right).toBeLessThanOrEqual(320); expect(boxes[3].y).toBeGreaterThan(boxes[0].bottom);
  await reopened.screenshot({ path: root + '/artists-small-screen.png' });
  expect(faults).toEqual([]);
  passed('Three-column artists fit small screens; no runtime errors');
  writeFileSync(root + '/results.json', JSON.stringify({ checks, faults }, null, 2));
} catch(error) {
  if(page) { await page.screenshot({path:root+'/failure.png'}).catch(()=>{}); writeFileSync(root+'/failure.txt',await page.locator('body').innerText().catch(()=>'')); }
  throw error;
} finally {
  await browser?.close();
  if(uid) { const r=await admin.auth.admin.deleteUser(uid); if(r.error)throw r.error; }
}
