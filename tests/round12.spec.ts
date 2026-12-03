import { expect, test } from '@playwright/test';

const endpoint = 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify';
test('startup keeps navigation available and uses placeholders until the catalog arrives', async ({ page, request }) => {
  const catalog = await (await request.get(endpoint + '/api/library')).json();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/library', async route => { await pending; await route.fulfill({ json: catalog }); });
  await page.goto('/');
  await expect(page.getByTestId('music-placeholder')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Your Library', exact: true })).toBeVisible();
  await page.screenshot({ path: '.data/previews/round12/home-placeholder.png' });
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(page.getByTestId('library-screen').getByTestId('music-placeholder')).toBeVisible();
  release();
  await expect(page.getByRole('button', { name: 'View playlist christianlittleguitar', exact: true })).toBeVisible();
  await expect(page.getByTestId('music-placeholder')).toHaveCount(0);
});

test('playlist content fades during entry, stays opaque on tab return, and honors Reduce Motion', async ({ page }) => {
  await page.goto('/library');
  await expect(page.getByRole('button', { name: 'View playlist christianlittleguitar', exact: true })).toBeVisible();
  await page.evaluate(() => {
    const samples: { time: number; opacity: number }[] = [];
    (window as any).fadeSamples = samples;
    const until = performance.now() + 5000;
    function sample() {
      const el = document.querySelector('[data-testid="playlist-fade"]');
      if (el) samples.push({ time: performance.now(), opacity: Number(getComputedStyle(el).opacity) });
      if (performance.now() < until) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.getByRole('button', { name: 'View playlist christianlittleguitar', exact: true }).click();
  const reveal = page.getByTestId('playlist-reveal');
  await expect(reveal).toBeVisible();
  await expect(page.getByTestId('playlist-fade')).toHaveCount(0);
  const samples = await page.evaluate(() => (window as any).fadeSamples as { time: number; opacity: number }[]);
  expect(samples.some(s => s.opacity > 0 && s.opacity < 0.9)).toBeTruthy();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(reveal).toBeVisible();
  await expect(page.getByTestId('playlist-fade')).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('songify.preferences.v1', JSON.stringify({ reducedMotion: true })));
  await page.goto('/playlist/christianlittleguitar');
  await expect(page.getByTestId('playlist-reveal')).toBeVisible();
  await expect(page.getByTestId('playlist-fade')).toHaveCount(0);
});

test('Christian exposes eligible Reels regardless of old music classification', async ({ request }) => {
  const profile = await (await request.get(endpoint + '/api/playlists/christianlittleguitar')).json();
  expect(profile.tracks.length).toBeGreaterThanOrEqual(31);
  expect(profile.tracks.every((t: any) => Number.isInteger(t.likeCount) && t.likeCount >= 1000)).toBeTruthy();
  expect(profile.tracks.some((t: any) => t.likeCount < 10000)).toBeTruthy();
  expect(profile.tracks.every((t: any) => t.audio && t.video)).toBeTruthy();
});
