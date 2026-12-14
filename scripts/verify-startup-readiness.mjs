// Exercise the real root layout with a delayed account restore and local responses.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import createFixture from './fixtures/theme-backend.cjs';

const output = '.data/startup-logo';
mkdirSync(output, { recursive: true });
const base = process.env.COVERLANE_MOBILE_PREVIEW || 'http://127.0.0.1:8089';
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const assets = JSON.parse(readFileSync('prototypes/coverlane-onboarding.html', 'utf8').match(/<script id="prototype-assets"[^>]*>([\s\S]*?)<\/script>/)[1]);
const fixture = createFixture(assets), account = fixture.accounts[0];
account.progress.completed_at = '2026-12-03T00:00:00Z'; account.progress.step = 'complete';
const session = fixture.respond(supabaseUrl + '/auth/v1/token', 'POST', {}, { email: account.email }).body;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const faults = [], results = [];
try {
  for (const scenario of ['uncached-slow-account', 'cached-slow-account', 'signed-out', 'account-error']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(({ session, progress, scenario }) => {
      HTMLMediaElement.prototype.play = async function () { this.muted = true; this.volume = 0; };
      if (scenario !== 'signed-out') localStorage.setItem('coverlane.auth.v1', JSON.stringify(session));
      if (scenario === 'cached-slow-account') localStorage.setItem(`coverlane.onboarding.${session.user.id}`, JSON.stringify(progress));
      window.startupFrames = [];
      const sample = () => {
        const overlay = document.querySelector('[data-testid="opening-fade"]');
        const home = document.querySelector('[data-testid="home-screen"]');
        const error = document.querySelector('[role="alert"]');
        const connecting = document.querySelector('[data-testid="account-connecting"]');
        window.startupFrames.push({ time: performance.now(), opacity: overlay ? Number(getComputedStyle(overlay).opacity) : 0, opening: !!overlay, home: !!home, error: !!error, connecting: !!connecting });
        if (performance.now() < 8000) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }, { session, progress: account.progress, scenario });
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === base || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
      if (url.origin !== supabaseUrl) { faults.push(`Unexpected request: ${url.origin}`); return route.abort(); }
      if (url.pathname.endsWith('/cl_onboarding') && request.method() === 'GET') {
        await new Promise(resolve => setTimeout(resolve, 1800));
        if (scenario === 'account-error') return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Account restore interrupted. Please try again.' }) });
      }
      const response = fixture.respond(request.url(), request.method(), request.headers(), request.postData() || '');
      await route.fulfill({ status: response.status, contentType: 'application/json', body: response.status === 204 ? '' : JSON.stringify(response.body) });
    });
    const page = await context.newPage(); page.on('pageerror', error => faults.push(error.message));
    await page.goto(base + '/');
    if (scenario === 'signed-out') await expect(page.getByRole('button', { name: 'Sign up free' })).toBeVisible();
    else if (scenario === 'account-error') await expect(page.getByRole('alert')).toBeVisible();
    else await expect(page.getByTestId('home-screen')).toBeVisible();
    await expect(page.getByTestId('opening-fade')).toHaveCount(0);
    await page.waitForFunction(() => {
      const frames = window.startupFrames, first = frames.findIndex(frame => frame.opening);
      return first >= 0 && frames.slice(first).some(frame => !frame.opening || frame.opacity < .01);
    });
    const frames = await page.evaluate(() => window.startupFrames);
    writeFileSync(`${output}/${scenario}-frames.json`, JSON.stringify(frames));
    const first = frames.findIndex(frame => frame.opening);
    expect(first).toBeGreaterThanOrEqual(0);
    const observed = frames.slice(first);
    expect(observed.filter(frame => frame.connecting && frame.opacity < .99).length, 'Connection placeholder must never be exposed').toBe(0);
    if (scenario === 'uncached-slow-account' || scenario === 'account-error') {
      expect(observed.filter(frame => !frame.home && !frame.error && frame.opacity < .99).length, 'Keep the opening opaque until the destination or a real error is ready').toBe(0);
    } else {
      const end = observed.find(frame => frame.opacity < .01);
      expect(end.time - observed[0].time, 'Cached and signed-out launches retain the short opening').toBeLessThan(900);
    }
    results.push(scenario); console.log('PASS', scenario);
    await context.close();
  }
  expect(faults).toEqual([]); expect(fixture.unexpected).toEqual([]);
} finally {
  await browser.close(); writeFileSync(output + '/startup-results.json', JSON.stringify({ results, faults }, null, 2));
}
