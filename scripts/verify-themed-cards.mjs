// Real Home rendering against local responses; no remote accounts or writes.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import createFixture from './fixtures/theme-backend.cjs';
import { APP_THEMES } from '../src/lib/app-themes.ts';

const base = process.env.COVERLANE_MOBILE_PREVIEW || 'http://127.0.0.1:8089';
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const assets = JSON.parse(readFileSync('prototypes/coverlane-onboarding.html', 'utf8').match(/<script id="prototype-assets"[^>]*>([\s\S]*?)<\/script>/)[1]);
const fixture = createFixture(assets), account = fixture.accounts[0];
account.progress.completed_at = '2026-12-03T00:00:00Z'; account.progress.step = 'complete';
const session = fixture.respond(supabaseUrl + '/auth/v1/token', 'POST', {}, { email: account.email }).body;
const rgb = hex => `rgb(${hex.slice(1).match(/../g).map(value => parseInt(value, 16)).join(', ')})`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const faults = [], checks = [];
let page;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(({ session, progress }) => {
    HTMLMediaElement.prototype.play = async function () { this.muted = true; this.volume = 0; };
    if (!localStorage.getItem('theme.card-test.seeded')) {
      localStorage.setItem('coverlane.auth.v1', JSON.stringify(session));
      localStorage.setItem(`coverlane.onboarding.${session.user.id}`, JSON.stringify(progress));
      localStorage.setItem(`songify.preferences.v1.${session.user.id}`, JSON.stringify({ appearance: 'rose' }));
      localStorage.setItem('theme.card-test.seeded', '1');
    }
  }, { session, progress: account.progress });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === base || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.origin !== supabaseUrl) { faults.push(`Unexpected request: ${url.origin}`); return route.abort(); }
    const response = fixture.respond(request.url(), request.method(), request.headers(), request.postData() || '');
    return route.fulfill({ status: response.status, contentType: 'application/json', body: response.status === 204 ? '' : JSON.stringify(response.body) });
  });
  page = await context.newPage(); page.on('pageerror', error => faults.push(error.message));
  const verify = async theme => {
    const card = page.getByTestId('random-song-card');
    await expect(card).toBeVisible();
    const gradient = await card.evaluate(element => getComputedStyle(element).backgroundImage);
    expect(gradient, `${theme.name} discovery card must use the selected palette`).toContain(rgb(theme.colors.player));
    expect(gradient).toContain(rgb(theme.colors.card));
    await expect(page.getByTestId('random-song-title')).toHaveCSS('color', rgb(theme.colors.playerText));
    await expect(page.getByTestId('discovery-elapsed-time')).toHaveCSS('color', rgb(theme.colors.playerMuted));
    const liked = page.getByTestId('liked-songs-artwork').first();
    await expect.poll(() => liked.evaluate(element => getComputedStyle(element).backgroundImage)).toContain(rgb(theme.colors.player));
    const playColors = await page.getByRole('button', { name: 'Play random song', exact: true }).evaluate(element => [...element.querySelectorAll('*')].map(child => ({ background: getComputedStyle(child).backgroundColor, foreground: getComputedStyle(child).color })));
    expect(playColors.some(color => color.background === rgb(theme.colors.accent)), 'Play action follows the theme accent').toBe(true);
    expect(playColors.some(color => color.foreground === rgb(theme.colors.onAccent)), 'Play symbol stays readable').toBe(true);
    await page.screenshot({ path: `.data/startup-logo/home-card-${theme.id}.png` });
    checks.push(theme.id); console.log('PASS', theme.name, 'card, controls, text, and Liked Songs colors');
  };
  const rose = APP_THEMES.find(theme => theme.id === 'rose');
  await page.goto(base + '/'); await expect(page.getByTestId('opening-fade')).toHaveCount(0);
  await verify(rose);
  for (const theme of APP_THEMES.filter(theme => theme.id !== 'rose')) {
    await page.goto(base + '/settings');
    await page.getByRole('button', { name: 'Choose app theme', exact: true }).click();
    await page.getByRole('radio', { name: theme.name, exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await verify(theme);
  }
  await page.reload(); await verify(APP_THEMES.at(-1));
  expect(faults).toEqual([]); expect(fixture.unexpected).toEqual([]);
} catch (error) {
  if (page) await page.screenshot({ path: '.data/startup-logo/home-card-failure.png' });
  throw error;
} finally {
  await browser.close();
  writeFileSync('.data/startup-logo/themed-card-results.json', JSON.stringify({ checks, faults, unexpectedRequests: fixture.unexpected }, null, 2));
}
