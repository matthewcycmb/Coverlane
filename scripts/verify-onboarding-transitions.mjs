// Runs the real mobile web export against an isolated, disposable backend user.
// Use COVERLANE_MOBILE_PREVIEW to point at the exported app, never the website.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const { supabaseUrl, supabaseKey } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const admin = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const email = `transition-${Date.now()}@example.invalid`, password = randomBytes(24).toString('base64url') + 'aA1!';
const root = '.data/onboarding-loading'; mkdirSync(root, { recursive: true });
const reducedMotion = process.argv.includes('--reduce-motion');
let uid, browser, page;
const checks = [];
try {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: 'Transition QA' } });
  if (created.error) throw created.error; uid = created.data.user.id;
  const catalog = await (await fetch(supabaseUrl + '/functions/v1/songify/api/library')).json();
  const artists = catalog.playlists.slice(0, 3).map(p => p.username);
  const seed = await admin.from('cl_onboarding').insert({ user_id: uid, birthday: '2000-01-01', gender: 'Prefer not to say', step: 'name', artists });
  if (seed.error) throw seed.error;
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  page.setDefaultTimeout(20000);
  const faults = []; page.on('pageerror', e => faults.push(e.message));
  await page.addInitScript(() => {
    window.transitionSamples = [];
    setInterval(() => { const t = document.body?.innerText || ''; window.transitionSamples.push({ t: performance.now(), wait: /Please wait|One moment|Opening your account/.test(t), opacity: Number(getComputedStyle(document.querySelector('[data-testid="account-content"]') || document.body).opacity) }); }, 16);
  });
  await page.goto((process.env.COVERLANE_MOBILE_PREVIEW || 'http://localhost:8084') + '/onboarding/login');
  await page.getByLabel('Email address').fill(email); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.getByRole('textbox', { name: 'What’s your name?' }).waitFor();
  await delay(400);
  let nameWrites = 0;
  await page.route('**/auth/v1/user', async route => { if (route.request().method() === 'PUT') { nameWrites++; await delay(1200); } await route.continue(); });
  const button = page.getByRole('button', { name: 'Continue', exact: true });
  const before = await button.boundingBox(); await button.click();
  await delay(250);
  const stable = await button.count() > 0;
  checks.push({ name: 'Continue label remains unchanged while saving', passed: stable });
  if (stable) {
    const after = await button.boundingBox();
    checks.push({ name: 'Button geometry stays fixed and is disabled while saving', passed: Math.abs(before.width - after.width) < 0.5 && await button.getAttribute('aria-disabled') === 'true' });
    await button.evaluate(b => { b.click(); b.click(); });
  }
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const start = page.getByRole('button', { name: 'Start listening', exact: true }); await start.waitFor();
  await delay(350);
  let finishWrites = 0;
  await page.route('**/rest/v1/rpc/cl_complete_onboarding', async route => {
    finishWrites++; await delay(1000);
    if (finishWrites === 1) await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Test save interrupted. Please try again.' }) });
    else await route.continue();
  });
  await page.route('**/rest/v1/cl_onboarding?*', async route => { if (route.request().method() === 'GET') await delay(1200); await route.continue(); });
  await page.evaluate(() => { window.transitionSamples = []; });
  await start.click(); await delay(250);
  checks.push({ name: 'Start listening stays visible during completion', passed: await start.count() > 0 });
  await page.getByRole('alert').filter({ hasText: 'Please try again' }).waitFor();
  checks.push({ name: 'A failed save keeps the form and exposes a retry', passed: await start.isEnabled() && page.url().endsWith('/onboarding/ready') });
  await start.click();
  await page.getByTestId('home-artist-grid').waitFor(); await delay(650);
  const samples = await page.evaluate(() => window.transitionSamples);
  checks.push({ name: 'No intermediate loading text during account completion', passed: !samples.some(s => s.wait) });
  const intermediate = samples.some(s => s.opacity > 0.01 && s.opacity < 0.99);
  checks.push({ name: reducedMotion ? 'Reduce Motion skips the entry fade' : 'Home fades through intermediate opacity', passed: reducedMotion ? !intermediate : intermediate });
  checks.push({ name: 'Exactly one name save and one completion per attempt', passed: nameWrites === 1 && finishWrites === 2 });
  checks.push({ name: 'No runtime errors', passed: faults.length === 0 });
  await page.screenshot({ path: root + '/completed-home.png' });
  writeFileSync(root + (reducedMotion ? '/reduced-motion-results.json' : '/transition-results.json'), JSON.stringify({ checks, samples, faults }, null, 2));
  for (const check of checks) console.log(`${check.passed ? 'PASS' : 'FAIL'} ${check.name}`);
  assert.ok(checks.every(c => c.passed), 'Onboarding transition checks failed');
} catch (error) {
  if (page) {
    await page.screenshot({ path: root + '/transition-failure.png' }).catch(() => {});
    writeFileSync(root + '/transition-failure.txt', await page.locator('body').innerText().catch(() => ''));
  }
  throw error;
} finally {
  await browser?.close();
  if (uid) { const r = await admin.auth.admin.deleteUser(uid); if (r.error) throw r.error; }
}
