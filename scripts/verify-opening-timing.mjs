import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';

// Measure the actual mounted overlay, not navigation/network completion.
// Browser audio is muted throughout; the temporary account is always removed.
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const admin = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = result => { if (result.error) throw result.error; return result.data; };
const root = '.data/opening-timing', phase = process.env.QA_PHASE || 'after';
mkdirSync(root, { recursive: true });
const email = `opening-${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa9!';
const checks = [], faults = []; let uid, browser, page, failure;
try {
  uid = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  ok(await admin.from('cl_profiles').upsert({ user_id: uid, display_name: 'Opening QA' }));
  ok(await admin.from('cl_onboarding').upsert({ user_id: uid, birthday: '2000-01-01', step: 'complete', completed_at: new Date().toISOString() }));
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    window.openingFrames = [];
    const sample = () => {
      const overlay = document.querySelector('[data-testid="opening-fade"]');
      window.openingFrames.push({ t: performance.now(), opacity: overlay ? Number(getComputedStyle(overlay).opacity) : null,
        home: !!document.querySelector('[data-testid="home-screen"]'), connecting: !!document.querySelector('[data-testid="account-connecting"]') });
      if (performance.now() < 15000) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  page = await context.newPage(); page.setDefaultTimeout(45000);
  page.on('pageerror', error => faults.push(error.message));
  const measure = async name => {
    await page.waitForFunction(() => window.openingFrames.some(f => f.opacity !== null));
    await page.waitForFunction(() => {
      const frames = window.openingFrames, first = frames.findIndex(f => f.opacity !== null);
      return first >= 0 && frames.slice(first).some(f => f.opacity === null || f.opacity <= 0.01);
    });
    const result = await page.evaluate(() => {
      const frames = window.openingFrames, first = frames.find(f => f.opacity !== null), end = frames.find(f => f.t >= first.t && (f.opacity === null || f.opacity <= 0.01));
      return { visibleMs: Math.round(end.t - first.t), mountedMs: Math.round(first.t), homeAtReveal: end.home, connectingAtReveal: end.connecting, frames };
    });
    writeFileSync(`${root}/${phase}-${name}-frames.json`, JSON.stringify(result.frames));
    delete result.frames; checks.push({ name, ...result });
    await expect(page.getByTestId('opening-fade')).toHaveCount(0);
    await page.screenshot({ path: `${root}/${phase}-${name}.png` });
  };
  await page.goto('http://localhost:4182/onboarding/login');
  await measure('signed-out');
  await page.getByLabel('Email address').fill(email); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.waitForURL('http://localhost:4182/');
  await expect(page.getByTestId('random-song-card')).toBeVisible({ timeout: 60000 });
  await page.route('**/rest/v1/cl_onboarding?*', async route => { await new Promise(r => setTimeout(r, 10000)); await route.abort().catch(() => {}); });
  for (let pass = 0; pass < 2; pass++) {
    await page.reload(); await measure(`cached-${pass}`);
    await expect(page.getByTestId('random-song-card')).toBeVisible({ timeout: 500 });
  }
  await page.route('**/functions/v1/songify/api/library', route => route.abort('internetdisconnected'));
  await page.reload(); await measure('catalog-offline');
  await expect(page.getByTestId('random-song-card')).toBeVisible({ timeout: 500 });
  // A new install/no catalog must reveal in-page placeholders, then fill them
  // without remounting/replaying the launch screen when the response arrives.
  await page.unroute('**/functions/v1/songify/api/library');
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('songify.library.')) localStorage.removeItem(key); });
  await page.route('**/functions/v1/songify/api/library', async route => { await new Promise(r => setTimeout(r, 5000)); await route.continue().catch(() => {}); });
  await page.reload(); await measure('empty-catalog');
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 500 });
  await expect(page.getByTestId('music-placeholder').first()).toBeVisible({ timeout: 500 });
  await expect(page.getByTestId('random-song-card')).toBeVisible({ timeout: 45000 });
  await expect(page.getByTestId('opening-fade')).toHaveCount(0);
  await page.screenshot({ path: `${root}/${phase}-catalog-arrived.png` });
  expect(faults).toEqual([]);
  for (const check of checks) expect(check.visibleMs, `${check.name} launch overlay exceeds the reference timing budget`).toBeLessThan(850);
} catch (error) { failure = error.message; if (page) await page.screenshot({ path: `${root}/${phase}-failure.png` }).catch(() => {}); throw error; }
finally {
  await browser?.close(); if (uid) ok(await admin.auth.admin.deleteUser(uid));
  writeFileSync(`${root}/${phase}.json`, JSON.stringify({ checks, faults, failure }, null, 2));
  console.log(JSON.stringify({ checks, faults, failure }));
}
