import { test, expect, type Page } from '@playwright/test';
import { renderPlayer, webCatalog } from '../lib/player.mjs';
import { mockPreviews } from './preview-fixture';

const creator = { username: 'gesture_artist', name: 'Gesture artist', avatar: '/assets/coverlane-mark-v2.png',
  banner: '/assets/coverlane-mark-v2.png', biography: 'niche Michigan drummer\nContact: creator@example.test / DM', followers: '46.7K',
  tracks: Array.from({ length: 12 }, (_, i) => ({ id: String(i), title: `Song ${i}`, duration: 30, artwork: '/assets/coverlane-mark-v2.png' })) };
const catalog = { playlists: [creator] };
test.beforeEach(async ({ page, baseURL, isMobile }) => {
  test.skip(!isMobile, 'Mobile gestures and layout');
  await mockPreviews(page);
  await page.route(`${baseURL}/**`, async route => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/catalog') return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: await renderPlayer({ catalog, pathname: u.pathname, search: u.search }) });
    return route.continue();
  });
  await page.goto('/artist/gesture_artist/');
  await expect(page.locator('.seo-shell')).toHaveCount(0);
});
async function swipe(page: Page, selector: string, dy: number, dx = 0, cancel = false) {
  await page.locator(selector).evaluate((el, { dy, dx, cancel }) => {
    const rect = el.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + 12;
    const send = (type: string, x: number, y: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(e, { touches: { value: type === 'touchend' || type === 'touchcancel' ? [] : [{ clientX: x, clientY: y, identifier: 1 }] }, changedTouches: { value: [{ clientX: x, clientY: y, identifier: 1 }] } });
      el.dispatchEvent(e);
    };
    send('touchstart', x, y); send('touchmove', x + dx, y + dy); send(cancel ? 'touchcancel' : 'touchend', x + dx, y + dy);
  }, { dy, dx, cancel });
}
test('compact creator banner exposes a full song above the active dock', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 753 });
  await page.getByRole('button', { name: 'Play Song 0', exact: true }).click();
  await page.evaluate(() => scrollTo(0, 0));
  const banner = (await page.locator('.profile-banner').boundingBox())!;
  const song = (await page.locator('.track-row').first().boundingBox())!;
  const dock = (await page.locator('.bottom-dock').boundingBox())!;
  expect(banner.height).toBeLessThanOrEqual(135);
  expect(song.y + song.height).toBeLessThanOrEqual(dock.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
test('swiping down closes now playing without stopping audio or moving the profile', async ({ page }) => {
  await page.getByRole('button', { name: 'Play Song 0', exact: true }).click();
  await page.locator('.player-bar').getByRole('button', { name: 'Open now playing' }).click();
  const scroll = await page.evaluate(() => scrollY);
  await swipe(page, '.mobile-playing .now-cover', 160);
  await expect(page.locator('.mobile-playing')).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await expect.poll(() => page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(false);
  await page.locator('.player-bar').getByRole('button', { name: 'Open now playing' }).click();
  await swipe(page, '.mobile-playing .now-cover', 25);
  await expect(page.locator('.mobile-playing')).toBeVisible();
  await swipe(page, '.mobile-playing .now-cover', 160, 0, true);
  await expect(page.locator('.mobile-playing')).toBeVisible();
  await swipe(page, '.mobile-playing input[type=range]', 160);
  await expect(page.locator('.mobile-playing')).toBeVisible();
  await page.locator('.mobile-playing').evaluate(el => el.scrollTop = 100);
  await swipe(page, '.mobile-playing .now-cover', 160);
  await expect(page.locator('.mobile-playing')).toBeVisible();
});

test('touch pinches cannot resize the page, while vertical scrolling still works', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touch injection uses Chrome DevTools');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.synthesizePinchGesture', { x: 190, y: 300, scaleFactor: 2, relativeSpeed: 800, gestureSourceType: 'touch' });
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  await touch.send('Input.synthesizePinchGesture', { x: 190, y: 300, scaleFactor: .5, relativeSpeed: 800, gestureSourceType: 'touch' });
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  await touch.send('Input.synthesizeScrollGesture', { x: 190, y: 350, yDistance: -250, speed: 800, gestureSourceType: 'touch' });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollX)).toBe(0);
  await page.getByRole('button', { name: 'Play Song 0', exact: true }).click();
  await page.locator('.player-bar').getByRole('button', { name: 'Open now playing' }).click();
  await touch.send('Input.synthesizeScrollGesture', { x: 190, y: 220, yDistance: 160, speed: 600, gestureSourceType: 'touch' });
  await expect(page.locator('.mobile-playing')).toHaveCount(0);
});

for (const route of ['/', '/artist/gesture_artist/', '/artist/gesture_artist/?view=songs']) {
  test(`finger swipes scroll ${route} in both directions and across viewport changes`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Native touch injection uses Chrome DevTools; iOS is also checked on-device');
    const touch = await page.context().newCDPSession(page);
    const drag = async (y: number, distance: number) => {
      // Dispatch finger positions directly: synthesizeScrollGesture rejects
      // bottom-edge coordinates after resizing Chrome's emulated viewport.
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y, id: 1 }] });
      for (let step = 1; step <= 10; step++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: y + distance * step / 10, id: 1 }] });
        await page.waitForTimeout(20);
      }
      await page.waitForTimeout(150);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await page.goto(route);
    await expect(page.locator('.seo-shell')).toHaveCount(0);
    for (const height of [753, 664]) {
      await page.setViewportSize({ width: 390, height });
      await page.evaluate(() => scrollTo(0, 0));
      // Start on the content, then on the fixed bottom controls. A swipe must
      // scroll the document, without activating a song or a navigation button.
      for (const y of [height - 180, height - 25]) {
        await page.evaluate(() => scrollTo(0, 0));
        const before = await page.evaluate(() => scrollY);
        await drag(y, -130);
        await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 50);
        expect(await page.locator('main').evaluate(el => el.scrollTop)).toBe(0);
        expect(await page.evaluate(() => scrollX)).toBe(0);
        expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(route);
      }
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const bottom = await page.evaluate(() => scrollY);
      await drag(250, 160);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(bottom - 50);
      const dock = (await page.locator('.bottom-dock').boundingBox())!;
      expect(dock.y + dock.height).toBeCloseTo(height, 0);
    }
    await expect(page.locator('.player-bar')).toBeHidden();
  });
}

test('closing dialogs and now playing restores finger scrolling', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touch injection uses Chrome DevTools; iOS is also checked on-device');
  const touch = await page.context().newCDPSession(page);
  const scrollAgain = async () => {
    await page.evaluate(() => scrollTo(0, 0));
    await touch.send('Input.synthesizeScrollGesture', { x: 190, y: 520, yDistance: -180, speed: 600, gestureSourceType: 'touch' });
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(80);
  };
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(page.locator('.dialog[open]')).toBeVisible();
  await page.locator('.dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await scrollAgain();
  await page.getByRole('button', { name: 'Play Song 0', exact: true }).click();
  for (const dismiss of ['button', 'swipe']) {
    await page.locator('.player-bar').getByRole('button', { name: 'Open now playing' }).click();
    await expect(page.locator('.mobile-playing')).toBeVisible();
    if (dismiss === 'button') await page.getByRole('button', { name: 'Close now playing' }).click();
    else await swipe(page, '.mobile-playing .now-cover', 160);
    await expect(page.locator('.mobile-playing')).toHaveCount(0);
    await scrollAgain();
  }
});
