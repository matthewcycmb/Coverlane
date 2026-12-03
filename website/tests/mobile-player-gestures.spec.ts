import { test, expect, type Page } from '@playwright/test';
import { renderPlayer, webCatalog } from '../lib/player.mjs';
import { mockPreviews } from './preview-fixture';

const creator = { username: 'gesture_artist', name: 'Gesture artist', avatar: '/assets/coverlane-mark.png',
  banner: '/assets/coverlane-mark.png', biography: 'niche Michigan drummer\nContact: creator@example.test / DM', followers: '46.7K',
  tracks: Array.from({ length: 12 }, (_, i) => ({ id: String(i), title: `Song ${i}`, duration: 30, artwork: '/assets/coverlane-mark.png' })) };
const catalog = { playlists: [creator] };
test.beforeEach(async ({ page, baseURL, isMobile }) => {
  test.skip(!isMobile, 'Mobile gestures and layout');
  await mockPreviews(page);
  await page.route(`${baseURL}/**`, async route => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/catalog') return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: await renderPlayer({ catalog, pathname: u.pathname }) });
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
