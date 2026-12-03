import { expect, test } from '@playwright/test';
import type { Library, Playlist } from '../src/lib/types';

const artist: Playlist = { username: 'cold-fixture', name: 'Cold Fixture', avatar: 'cold-avatar.jpg', createdAt: '', updatedAt: '2026-11-30', tracks: Array.from({ length: 40 }, (_, i) => ({ id: `cold-${i}`, title: `Cold song ${i}`, caption: '', duration: 90, sourceUrl: '', publishedAt: null, likeCount: 20000 - i, audio: `cold-${i}.m4a`, artwork: `cold-${i}.jpg`, bytes: 1 })) };
const artwork = { expiresAt: Date.now() + 300000, urls: Object.fromEntries(['cold-avatar.jpg', ...artist.tracks.slice(0, 15).map(t => t.artwork!)].map(file => [file, `https://artwork.example/${file}`])) };
const catalog = { playlists: [artist], jobs: [], artwork };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/library', route => route.fulfill({ json: catalog }));
  await page.route('https://artwork.example/**', route => route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }));
  await page.route('**/media/**', route => route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }));
});

test('cold profile uses prepared artwork without a per-image authorization round trip', async ({ page }) => {
  const slowRequests: string[] = [];
  page.on('request', r => { if (/\/media\/(cold-avatar|cold-0)\./.test(r.url())) slowRequests.push(r.url()); });
  await page.goto('/artist/cold-fixture');
  await expect(page.getByText('@cold-fixture', { exact: true })).toBeVisible();
  const avatar = page.locator('img[src="https://artwork.example/cold-avatar.jpg"]:visible').first();
  await expect(avatar).toBeVisible();
  await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(slowRequests).toEqual([]);
});

test('relaunch shows the saved catalog while refreshing, then removes deleted creators', async ({ page }) => {
  await page.goto('/library');
  await expect(page.getByRole('button', { name: 'View playlist cold-fixture', exact: true })).toBeVisible();
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  await page.route('**/api/library', async route => { await pending; await route.fulfill({ json: { playlists: [], jobs: [] } satisfies Library }); });
  await page.reload({ waitUntil: 'domcontentloaded' });
  try {
    await expect(page.getByRole('button', { name: 'View playlist cold-fixture', exact: true })).toBeVisible({ timeout: 2500 });
  } finally { finish(); }
  await expect(page.getByRole('button', { name: 'View playlist cold-fixture', exact: true })).toHaveCount(0);
});

test('playlist header fades continuously with scroll and reverses without moving Back', async ({ page }) => {
  await page.goto('/playlist/cold-fixture');
  const list = page.getByTestId('creator-playlist');
  await expect(list).toBeVisible();
  const back = page.getByRole('button', { name: 'Back to creator', exact: true });
  const frame = await back.boundingBox();
  const background = page.getByTestId('scroll-header-background');
  const samples: number[] = [];
  for (const y of [180, 220, 260, 300, 340, 260, 180]) {
    await list.evaluate((el, y) => { el.scrollTop = y; el.dispatchEvent(new Event('scroll')); }, y);
    await expect.poll(() => list.evaluate(el => Math.round(el.scrollTop))).toBe(y);
    await page.waitForTimeout(80);
    samples.push(await background.evaluate(el => Number(getComputedStyle(el).opacity)));
    expect(await back.boundingBox()).toEqual(frame);
  }
  expect(samples[0]).toBe(0); expect(samples[4]).toBe(1);
  expect(samples[2]).toBeGreaterThan(0.2); expect(samples[2]).toBeLessThan(0.8);
  expect(samples[1]).toBeLessThan(samples[2]); expect(samples[2]).toBeLessThan(samples[3]);
  expect(samples[5]).toBeCloseTo(samples[2]); expect(samples[6]).toBe(0);
});

test('expired or rejected prepared image URLs recover through the authorized media route', async ({ page }) => {
  await page.route('https://artwork.example/**', route => route.fulfill({ status: 403 }));
  await page.goto('/artist/cold-fixture');
  await expect.poll(() => page.locator('img[src*="/media/cold-avatar.jpg"]').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test('creator profile header also fades without shifting its glass controls', async ({ page }) => {
  await page.goto('/artist/cold-fixture');
  const list = page.getByTestId('artist-tracks');
  await expect(list).toBeVisible();
  const back = page.getByRole('button', { name: 'Back to library', exact: true });
  const original = await back.boundingBox();
  const samples: number[] = [];
  for (const y of [0, 95, 160, 0]) {
    await list.evaluate((el, y) => { el.scrollTop = y; el.dispatchEvent(new Event('scroll')); }, y);
    await page.waitForTimeout(80);
    samples.push(await page.getByTestId('scroll-header-background').evaluate(el => Number(getComputedStyle(el).opacity)));
    expect(await back.boundingBox()).toEqual(original);
  }
  expect(samples[0]).toBe(0); expect(samples[1]).toBeGreaterThan(0.25); expect(samples[1]).toBeLessThan(0.75);
  expect(samples[2]).toBe(1); expect(samples[3]).toBe(0);
});
