// Exercise the real mobile export and backend with a disposable account. All audio is muted.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';

const baseline = process.argv.includes('--baseline');
const reduced = process.argv.includes('--reduce-motion');
const newAccount = process.argv.includes('--new-account');
const retrySave = process.argv.includes('--retry-save');
const root = '.data/onboarding-refinement';
mkdirSync(root, { recursive: true });
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const admin = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = r => { if (r.error) throw r.error; return r.data; };
const checks = [], faults = [], measurements = {};
const selectedCount = page => page.getByRole('checkbox').evaluateAll(es => es.filter(e => e.getAttribute('aria-checked') === 'true' || [...e.querySelectorAll('*')].some(n => getComputedStyle(n).backgroundColor === 'rgb(144, 184, 240)')).length);
let uid, browser, page;
try {
  const email = `picker-${Date.now()}@qa.invalid`, password = randomBytes(20).toString('hex');
  const catalog = await (await fetch(supabaseUrl + '/functions/v1/songify/api/library')).json();
  const artists = catalog.playlists.filter(p => p.tracks.length).slice(0, 3);
  uid = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: 'Picker QA', birthday: '2000-01-01', gender: 'Prefer not to say', terms_version: '2026-11-30' } })).user.id;
  // Reproduce a restart that retained old preferences. They must not preselect this new run.
  if (!newAccount) ok(await admin.from('cl_onboarding').insert({ user_id: uid, step: 'birthday', birthday: '2000-01-01', gender: 'Prefer not to say', artists: artists.map(a => a.username), sounds: ['guitar', 'acoustic', 'pop'] }));
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => faults.push(e.message));
  await page.goto((process.env.COVERLANE_MOBILE_PREVIEW || 'http://127.0.0.1:8086') + '/onboarding/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByText('What’s your date of birth?', { exact: true })).toBeVisible();
  checks.push(newAccount ? 'New account with old provider metadata still enters birthday' : 'Successful sign-in resumes at birthday');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/gender$/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/name$/);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/notifications$/);
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/artists$/);
  await page.waitForTimeout(500);
  await expect(page.getByRole('checkbox').nth(4)).toBeVisible();
  measurements.initialArtistSelections = await selectedCount(page);
  if (!baseline) expect(measurements.initialArtistSelections).toBe(0);
  await page.screenshot({ path: `${root}/${baseline ? 'before' : 'after'}-artists.png` });
  // A burst in one task catches stale render-closure updates, rather than relying on test-runner waits.
  const burst = await page.getByRole('checkbox').all();
  await page.getByRole('checkbox').evaluateAll(es => es.slice(0, 3).forEach(e => e.click()));
  await page.waitForTimeout(300);
  measurements.artistAccessibility = await page.getByRole('checkbox').evaluateAll(es => es.slice(0,4).map(e=>({name:e.getAttribute('aria-label'),checked:e.getAttribute('aria-checked'),attrs:[...e.attributes].map(a=>[a.name,a.value]).filter(([n])=>n.startsWith('aria-'))})));
  measurements.afterRapidArtistTaps = await selectedCount(page);
  if (!baseline) expect(measurements.afterRapidArtistTaps).toBe(3);
  for (let i = 0; i < 3; i++) if (!await burst[i].evaluate(e => e.getAttribute('aria-checked') === 'true' || [...e.querySelectorAll('*')].some(n => getComputedStyle(n).backgroundColor === 'rgb(144, 184, 240)'))) await burst[i].click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  measurements.artistFeedbackMs = await page.getByRole('checkbox').nth(3).evaluate(async e => {
    const selected = () => e.getAttribute('aria-checked') === 'true' || [...e.querySelectorAll('*')].some(n => getComputedStyle(n).backgroundColor === 'rgb(144, 184, 240)');
    const before = selected(), start = performance.now(); e.click();
    while (selected() === before && performance.now() - start < 3000) await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame); return performance.now() - start;
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.getByRole('button', { name: 'Choose covers', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/styles$/);
  await page.getByRole('checkbox', { name: 'Remixes', exact: true }).waitFor();
  await page.waitForTimeout(300);
  measurements.initialCoverSelections = await selectedCount(page);
  measurements.coverImages = await page.getByRole('checkbox').evaluateAll(es => es.map(e => ({ name: e.getAttribute('aria-label'), loaded: [...e.querySelectorAll('img')].some(i => i.complete && i.naturalWidth > 0) })));
  await page.screenshot({ path: `${root}/${baseline ? 'before' : 'after'}-covers.png` });
  if (!baseline) {
    await page.context().setOffline(true);
    await page.getByRole('checkbox', { name: 'Indie', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Indie', exact: true })).toBeChecked();
    await page.getByRole('checkbox', { name: 'Indie', exact: true }).click();
    await page.context().setOffline(false);
    checks.push('Indie is instantly selectable with networking disabled');
  }
  if (!baseline) {
    expect(measurements.initialCoverSelections).toBe(0);
    expect(measurements.coverImages).toHaveLength(9);
    expect(measurements.coverImages.every(i => i.loaded)).toBe(true);
    await expect(page.locator('[data-testid="onboarding-discovery-title"]:visible')).toHaveText('Now choose\nyour favorite covers.');
  }
  await page.getByRole('checkbox').evaluateAll(es => es.slice(0, 3).forEach(e => e.click()));
  await page.waitForTimeout(150);
  measurements.afterRapidCoverTaps = await selectedCount(page);
  if (!baseline) {
    expect(measurements.afterRapidCoverTaps).toBe(3);
    checks.push('Artist and cover bursts preserve every tap; no automatic preferences; nine local cover images');
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
    await page.getByRole('textbox', { name: 'Playlist name' }).fill('Picker verification');
    await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Add first playlist song / }).first().click();
    let saveAttempts = 0;
    if (retrySave) await page.route('**/rest/v1/rpc/cl_prepare_first_playlist', async route => {
      if (++saveAttempts === 1) await route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({message:'Test interruption. Please retry.'})});
      else await route.continue();
    });
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByText('Great picks!', { exact: true })).toBeVisible();
    if (retrySave) {
      await expect(page.getByRole('alert')).toContainText('Try again');
      await page.getByRole('button', {name:'Try again',exact:true}).click();
      checks.push('Save errors remain on Great picks with a working retry');
    }
    const start = performance.now();
    await expect(page.getByText('Congratulations!\nYour playlist is Ready', { exact: true })).toBeVisible();
    measurements.greatPicksMs = performance.now() - start;
    expect(measurements.greatPicksMs).toBeGreaterThan(1500);
    checks.push('Great picks stays visible while the real first playlist is saved');
    const saved = ok(await admin.from('cl_playlists').select('track_ids').eq('user_id', uid));
    expect(saved).toHaveLength(1); expect(saved[0].track_ids).toHaveLength(3);
    if (retrySave) expect(saveAttempts).toBe(2);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    expect(ok(await admin.from('cl_onboarding').select('completed_at,artists,sounds').eq('user_id', uid).single()).completed_at).toBeTruthy();
    checks.push('Onboarding completes with a single real playlist and opens Home');
  }
  expect(faults).toEqual([]);
  console.log(JSON.stringify({ baseline, checks, measurements, faults }, null, 2));
} catch (error) {
  if (page) { await page.screenshot({ path: root + (baseline ? '/baseline-failure.png' : '/failure.png') }).catch(() => {}); writeFileSync(root + (baseline ? '/baseline-failure.txt' : '/failure.txt'), await page.locator('body').innerText().catch(() => '')); }
  throw error;
} finally {
  await browser?.close();
  if (uid) ok(await admin.auth.admin.deleteUser(uid));
  writeFileSync(`${root}/${baseline ? 'baseline' : newAccount ? 'new-account-verification' : 'verification'}${reduced ? '-reduced-motion' : ''}${retrySave ? '-retry' : ''}.json`, JSON.stringify({ checks, measurements, faults }, null, 2));
}
