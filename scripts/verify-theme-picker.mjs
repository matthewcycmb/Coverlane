// Verify the real app export against local fixtures. No remote accounts or writes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import themeBackend from './fixtures/theme-backend.cjs';
import { chromium, expect } from '@playwright/test';
import { APP_THEMES } from '../src/lib/app-themes.ts';

const root = '.data/theme-native';
mkdirSync(root, { recursive: true });
const base = process.env.COVERLANE_MOBILE_PREVIEW || 'http://127.0.0.1:8089';
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const assets = JSON.parse(readFileSync('prototypes/coverlane-onboarding.html', 'utf8').match(/<script id="prototype-assets"[^>]*>([\s\S]*?)<\/script>/)[1]);
const fixture = themeBackend(assets);
const checks = [], faults = [];
let browser, page;
const pass = message => { checks.push(message); console.log('PASS', message); };
try {
  const [first, second] = fixture.accounts;
  // These checks measure geometry through the animation, independent of the
  // host display's refresh pacing when Chrome runs in the background.
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--disable-frame-rate-limit'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function () { this.muted = true; this.volume = 0; };
  });
  // Every remote request is fulfilled locally or rejected; nothing reaches Supabase.
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === base || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== supabaseUrl) { faults.push(`Unexpected external request: ${url.origin}${url.pathname}`); return route.abort(); }
    const response = fixture.respond(request.url(), request.method(), request.headers(), request.postData() || '');
    return route.fulfill({ status: response.status, contentType: 'application/json', body: response.status === 204 ? '' : JSON.stringify(response.body) });
  });
  page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => faults.push(e.message));
  const login = async user => {
    await page.goto(base + '/onboarding/login');
    await page.getByLabel('Email address').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
  };
  const progress = async id => fixture.accounts.find(a => a.id === id).progress;
  const choose = async name => {
    await page.getByRole('radio', { name, exact: true }).click();
    await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
    await expect(page.getByTestId('theme-name')).toHaveText(name);
  };
  await login(first);
  await expect(page).toHaveURL(/onboarding\/playlist-songs$/);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/theme$/);
  expect((await progress(first.id)).completed_at).toBeNull();
  expect((await progress(first.id)).step).toBe('theme');
  pass('App playlist flow leads to theme selection before account completion');
  // Measure the real preview text on every frame: resizing it during the slide
  // makes iOS resample the glyphs, producing the brief blur seen on device.
  const animationSamples = {};
  for (const theme of [...APP_THEMES.slice(1), APP_THEMES[0]]) {
    const recording = page.evaluate(({ id, name }) => new Promise((resolve, reject) => {
      const heading = [...document.querySelector(`[data-testid="theme-preview-${id}"]`).querySelectorAll('div')].find(node => node.textContent === 'To get you started');
      const samples = [];
      let started;
      const timeout = setTimeout(() => reject(new Error(`No transition to ${name}`)), 10000);
      const frame = time => {
        if (document.querySelector('[data-testid="theme-name"]').textContent === name) {
          started ??= time;
          const { x, width, height } = heading.getBoundingClientRect();
          samples.push({ time: time - started, x, width, height });
          if (time - started >= 450) { clearTimeout(timeout); return resolve(samples); }
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }), theme);
    await choose(theme.name);
    const samples = animationSamples[theme.id] = await recording;
    writeFileSync(root + '/theme-animation.json', JSON.stringify(animationSamples, null, 2));
    expect(samples.length).toBeGreaterThan(8);
    const heights = samples.map(frame => frame.height);
    expect(Math.max(...heights) - Math.min(...heights), `${theme.name} text must keep its size while moving`).toBeLessThan(.25);
    expect(Math.abs(samples[0].x - samples.at(-1).x), `${theme.name} should still slide`).toBeGreaterThan(2);
  }
  pass('Preview text keeps a constant size throughout all six animated theme changes');
  for (const theme of APP_THEMES) {
    await choose(theme.name);
    const rgb = theme.colors.bg.slice(1).match(/../g).map(x => parseInt(x, 16));
    await expect(page.getByTestId('theme-screen')).toHaveCSS('background-color', `rgb(${rgb.join(', ')})`);
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
  }
  await choose('Cream');
  await expect.poll(() => page.getByTestId('theme-stage').locator('img').evaluateAll(images => images.length > 0 && images.every(img => img.complete && img.naturalWidth > 0))).toBe(true);
  await page.screenshot({ path: root + '/app-theme-cream.png' });
  pass('All six palettes update live with loaded, personalized artwork');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Cream', exact: true })).toBeChecked();
  await page.goto(base + '/onboarding/login');
  await expect(page).toHaveURL(/onboarding\/theme$/);
  await expect(page.getByRole('radio', { name: 'Cream', exact: true })).toBeChecked();
  pass('Back navigation and cold route resumption retain the saved theme and onboarding step');
  const cdp = await context.newCDPSession(page);
  const box = await page.getByTestId('theme-carousel').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const dx of [15, 45, 90]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - dx, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('radio', { name: 'Sky', exact: true })).toBeChecked();
  await cdp.detach();
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
    await page.setViewportSize(viewport);
    await expect(page.getByTestId('theme-continue')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('radio', { name: 'Lavender', exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `${root}/app-theme-${viewport.width}.png` });
  }
  pass('Touch swipe selects the next theme; controls fit all three phone sizes');
  await page.setViewportSize({ width: 390, height: 844 });
  await choose('Cream');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/app-icon$/);
  expect((await progress(first.id)).completed_at).toBeNull();
  for (const icon of JSON.parse(readFileSync('assets/app-icons/catalog.json'))) {
    await page.getByRole('radio', { name: `${icon.name} icon`, exact: true }).click();
    await expect(page.getByTestId('app-icon-name')).toHaveText(icon.name);
    await expect(page.getByRole('radio', { name: `${icon.name} icon`, exact: true })).toBeChecked();
  }
  await page.getByRole('radio', { name: 'Coral icon', exact: true }).click();
  await expect(page.getByTestId('app-icon-screen')).toHaveCSS('background-color', 'rgb(242, 236, 217)');
  await expect.poll(() => page.getByTestId('app-icon-preview').locator('img').evaluate(img => img.complete && img.naturalWidth === 1024)).toBe(true);
  await page.screenshot({ path: root + '/app-icon-coral.png' });
  pass('Onboarding offers six logo colors independently of the selected app theme');
  fixture.failNextSave = true;
  await page.getByRole('button', { name: 'Start listening', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Please try again.');
  await expect(page.getByRole('radio', { name: 'Coral icon', exact: true })).toBeChecked();
  expect((await progress(first.id)).completed_at).toBeNull();
  await page.getByRole('button', { name: 'Start listening', exact: true }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  expect((await progress(first.id)).completed_at).toBeTruthy();
  expect(first.playlists).toHaveLength(1);
  await page.screenshot({ path: root + '/app-home-cream.png' });
  pass('Failed completion is retryable; success opens themed Home with one playlist');
  await page.goto(base + '/artist/theme-artist-0');
  await expect(page.getByText('Music', { exact: true })).toHaveCSS('color', 'rgb(41, 38, 30)');
  await page.goto(base + '/settings');
  await expect(page.getByRole('button', { name: 'Choose app theme', exact: true })).toContainText('App theme');
  await page.getByRole('button', { name: 'Choose app theme', exact: true }).click();
  await choose('Rose');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Choose app theme', exact: true })).toContainText('Rose');
  await page.getByRole('radio', { name: 'System mode', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.getByTestId('account-content')).toHaveCSS('background-color', 'rgb(17, 17, 17)');
  await page.getByRole('button', { name: 'Choose app theme', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Graphite', exact: true })).toBeChecked();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByTestId('account-content')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.getByRole('radio', { name: 'Light mode', exact: true }).click();
  await page.getByRole('button', { name: 'Choose app theme', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toBeChecked();
  await choose('Rose');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  pass('Settings edits persist; legacy Light and changing system appearance still work');
  await expect(page.getByRole('button', { name: 'Choose app icon', exact: true })).toContainText('Coral');
  await page.getByRole('button', { name: 'Choose app icon', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Coral icon', exact: true })).toBeChecked();
  await page.getByRole('radio', { name: 'Lavender icon', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Choose app icon', exact: true })).toContainText('Lavender');
  pass('Settings logo changes persist across a cold reload');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByLabel('Coverlane, Lavender logo', { exact: true })).toBeVisible();
  await login(second);
  await expect(page.getByRole('radio', { name: 'Graphite', exact: true })).toBeChecked();
  await choose('Sky');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Lavender icon', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Start listening', exact: true }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.goto(base + '/settings');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await login(first);
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.getByTestId('account-content')).toHaveCSS('background-color', 'rgb(255, 240, 246)');
  pass('Accounts keep separate themes; returning listeners skip onboarding and restore their own palette');
  expect(faults).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
} catch (error) {
  if (page) {
    await page.screenshot({ path: root + '/failure.png' }).catch(() => {});
    writeFileSync(root + '/failure.txt', await page.locator('body').innerText().catch(() => ''));
  }
  throw error;
} finally {
  await browser?.close();
  writeFileSync(root + '/web-verification.json', JSON.stringify({ checks, faults, backend: 'local fixtures', unexpectedRequests: fixture.unexpected }, null, 2));
}
