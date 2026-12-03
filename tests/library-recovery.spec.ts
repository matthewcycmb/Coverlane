import { expect, test } from '@playwright/test';
import type { Playlist } from '../src/lib/types';

const artists: Playlist[] = Array.from({ length: 8 }, (_, i) => ({
  username: `recovery-${i}`, name: `Artist ${i}`, avatar: null, createdAt: '', updatedAt: '',
  tracks: [{ id: `song-${i}`, title: `Song ${i}`, caption: '', duration: 60, sourceUrl: '', publishedAt: null, likeCount: 10000, audio: `silent-${i}.m4a`, artwork: null, bytes: 1 }],
}));
const catalog = { playlists: artists, jobs: [] };

test('a transient startup connection failure recovers without showing a library error', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/library', route => ++requests === 1 ? route.abort('failed') : route.fulfill({ json: catalog }));
  await page.goto('/library');
  await expect(page.getByRole('button', { name: 'View playlist recovery-0', exact: true })).toBeVisible();
  expect(requests).toBe(2);
  await expect(page.getByText(/Connection interrupted|Cannot reach your/)).toHaveCount(0);
});

test('an offline relaunch retains the library and reconnecting applies creator removals', async ({ page }) => {
  let offline = false, removed = false, failures = 0;
  await page.route('**/api/library', route => {
    if (offline) { failures++; return route.abort('failed'); }
    return route.fulfill({ json: { ...catalog, playlists: removed ? artists.slice(1) : artists } });
  });
  await page.goto('/library');
  const retained = page.getByRole('button', { name: 'View playlist recovery-1', exact: true });
  await expect(retained).toBeVisible();
  offline = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(retained).toBeVisible();
  await expect(page.getByText('Connection interrupted.', { exact: false })).toBeVisible();
  expect(failures).toBe(3);
  offline = false; removed = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('button', { name: 'View playlist recovery-0', exact: true })).toHaveCount(0);
  await expect(retained).toBeVisible();
  await expect(page.getByText('Connection interrupted.', { exact: false })).toHaveCount(0);
});

test('refreshes are spaced out and unchanged responses retain the same rendered catalog', async ({ page }) => {
  let requests = 0, conditional = '';
  await page.clock.install();
  await page.route('**/api/library', route => {
    requests++; conditional = route.request().headers()['if-none-match'] || '';
    return requests === 1 ? route.fulfill({ json: catalog, headers: { ETag: '"catalog-v1"', 'Access-Control-Expose-Headers': 'ETag' } }) : route.fulfill({ status: 304 });
  });
  await page.goto('/library');
  const row = page.getByRole('button', { name: 'View playlist recovery-0', exact: true });
  await expect(row).toBeVisible();
  await row.evaluate(el => { (window as unknown as { originalLibraryRow: Element }).originalLibraryRow = el; });
  await page.clock.fastForward(27000); expect(requests).toBe(1);
  await page.clock.fastForward(4000); await expect.poll(() => requests).toBe(2);
  expect(conditional).toBe('"catalog-v1"');
  expect(await row.evaluate(el => el === (window as unknown as { originalLibraryRow: Element }).originalLibraryRow)).toBe(true);
});

for (const width of [390, 320]) test(`Your artists has three columns and scrolls vertically at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.route('**/api/library', route => route.fulfill({ json: catalog }));
  await page.goto('/');
  const grid = page.getByTestId('home-artist-grid');
  await expect(grid.getByRole('button')).toHaveCount(8);
  const boxes = await Promise.all([0, 1, 2, 3].map(i => grid.getByRole('button').nth(i).boundingBox()));
  expect(boxes[0]!.y).toBeCloseTo(boxes[1]!.y, 0); expect(boxes[1]!.y).toBeCloseTo(boxes[2]!.y, 0);
  expect(boxes[3]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height);
  expect(boxes[2]!.x + boxes[2]!.width).toBeLessThanOrEqual(width);
  const last = grid.getByRole('button', { name: 'Discover artist recovery-7', exact: true });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await last.click();
  await expect(page.getByText('@recovery-7', { exact: true })).toBeVisible();
});
