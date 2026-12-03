import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';

const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const admin = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = r => { if (r.error) throw r.error; return r.data; };
const root = '.data/story-sharing', faults = [], checks = [];
const origin = process.env.COVERLANE_MOBILE_PREVIEW || 'http://localhost:4182';
const email = `stories-${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa9!';
let uid, browser, page, failure, cleanupFailure, qaAccountRemoved = false;
try {
  uid = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  writeFileSync(root + '/qa-user-current.json', JSON.stringify({ uid, email }));
  ok(await admin.from('cl_profiles').upsert({ user_id: uid, display_name: 'Story QA' }));
  ok(await admin.from('cl_onboarding').upsert({ user_id: uid, birthday: '2000-01-01', step: 'complete', completed_at: new Date().toISOString() }));
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read','clipboard-write'] });
  page = await context.newPage(); page.setDefaultTimeout(30000); page.on('pageerror', e => faults.push(e.message));
  page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') console.log('REQUEST FAILED', new URL(r.url()).host, new URL(r.url()).pathname, r.failure()?.errorText); });
  console.log('Signing into disposable test account');
  await page.goto(origin + '/onboarding/login');
  await page.getByLabel('Email address').fill(email); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.waitForURL(origin + '/');
  console.log('Opening creator playlist');
  await page.goto(origin + '/playlist/_aaibelll__');
  const menu = page.getByRole('button', { name: /^Options for / }).first(); await menu.waitFor(); await menu.click();
  await page.getByRole('button', { name: 'Share song', exact: true }).click();
  await expect(page.getByTestId('story-share-panel')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share to Instagram Stories' })).toBeVisible();
  checks.push('Song ellipsis opens the new route');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="story-preview"] img')].filter(i=>i.src.includes('/media/')||i.src.includes('/storage/')).every(i=>i.complete&&i.naturalWidth>0));
  await page.waitForTimeout(600);
  await page.screenshot({ path: root + '/share-panel.png' });
  const panel = await page.getByTestId('story-share-panel').boundingBox();
  expect(panel.y).toBeGreaterThan(80); expect(panel.y + panel.height).toBeLessThanOrEqual(844);
  await page.getByRole('button', { name: 'Copy song link' }).click();
  await expect(page.getByText('Copied!', { exact: true })).toBeVisible();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toMatch(/^https:\/\/coverlane.app\/artist\/_aaibelll__\/\?track=/);
  checks.push('Copied URL uses Coverlane and identifies the selected song');
  await page.getByRole('radio', { name: 'Coverlane blue story background' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: root + '/share-blue.png' });
  await page.getByRole('button', { name: 'Expand story preview' }).click();
  await expect(page.getByRole('button', { name: 'Collapse story preview' })).toBeVisible();
  const expanded = await page.getByTestId('story-preview').boundingBox(); expect(expanded.height).toBeGreaterThan(450);
  await page.screenshot({ path: root + '/share-expanded.png' });
  await page.getByRole('button', { name: 'Collapse story preview' }).click();
  await page.getByRole('button', { name: 'Close song sharing' }).click();
  await expect(page).toHaveURL(/playlist\/_aaibelll__$/);
  checks.push('Theme selection, expansion and close retain the underlying playlist');
  await menu.click();
  await page.getByRole('button', { name: 'Share song', exact: true }).click();
  await page.getByRole('button', { name: 'Share to Instagram Stories' }).click();
  await expect(page.getByRole('alert')).toContainText('Open Coverlane on your phone');
  checks.push('Web reports the native-only handoff honestly');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.screenshot({ path: root + '/share-small.png' });
  const small = await page.getByTestId('story-share-panel').boundingBox(); expect(small.y).toBeGreaterThanOrEqual(0); expect(small.y + small.height).toBeLessThanOrEqual(568);
  checks.push('Small-phone controls fit without clipping');
  expect(faults).toEqual([]);
} catch (error) {
  failure = error.message;
  if (page) { await page.screenshot({ path: root + '/verification-failure.png' }).catch(()=>{}); writeFileSync(root + '/failure-page.txt', await page.locator('body').innerText().catch(()=>'')); }
  throw error;
} finally {
  if (browser) await browser.close();
  if (uid) {
    try {
      const removed = await admin.auth.admin.deleteUser(uid);
      if (removed.error && removed.error.code !== 'user_not_found') throw removed.error;
      qaAccountRemoved = true;
    } catch (error) { cleanupFailure = error.message; console.error('QA cleanup:', cleanupFailure); }
  }
  writeFileSync(root + '/ui-verification.json', JSON.stringify({ checks, faults, failure, cleanupFailure, qaAccountRemoved }, null, 2));
  console.log(JSON.stringify({ checks, faults, failure, cleanupFailure, qaAccountRemoved }));
  if (!failure && cleanupFailure) throw new Error(cleanupFailure);
}
