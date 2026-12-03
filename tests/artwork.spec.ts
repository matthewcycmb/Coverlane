import { expect, test } from '@playwright/test';

test('repaired catalog artwork replaces cached covers in playback, searches, and history', async ({ page, request }) => {
  const response = await request.get('https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify/api/playlists/_aaibelll__');
  expect(response.ok()).toBe(true);
  const artist = await response.json();
  const song = { ...artist.tracks[0], video: null };
  const corrected = song.artwork;
  const old = 'orientation-old-grid-cover.jpg';
  let artwork = old;
  await page.route('**/api/library', route => route.fulfill({ json: { playlists: [{ ...artist, tracks: [{ ...song, artwork }] }], jobs: [] } }));
  await page.route(`**/media/${old}*`, route => route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }));
  // This verifies source replacement, not network availability. Supply both
  // versions so a development pairing URL cannot hold the old image onscreen.
  await page.route(`**/media/${corrected}*`, route => route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }));
  await page.addInitScript(({ artist, song, old }) => {
    const entry = { key: `song:${artist.username}:${song.id}`, kind: 'song', title: song.title, username: artist.username, trackId: song.id, subtitle: artist.name, artwork: old, playedAt: new Date().toISOString() };
    localStorage.setItem('songify.preferences.v1', JSON.stringify({ recentSearches: [entry], history: [entry] }));
  }, { artist, song, old });
  await page.goto('/playlist/_aaibelll__');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Open now playing', exact: true }).click();
  await expect(page.getByTestId('now-playing-screen').locator(`img[src*="${old}"]`)).toBeVisible();
  artwork = corrected;
  await expect(page.getByTestId('now-playing-screen').locator(`img[src*="${corrected}"]`)).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('now-playing-screen').locator(`img[src*="${old}"]`)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata?.artwork[0]?.src)).toContain(corrected);
  await page.getByRole('button', { name: 'Pause track', exact: true }).click();
  await page.getByRole('button', { name: 'Close player', exact: true }).click();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search your music' }).click();
  await expect(page.getByRole('button', { name: `Recent ${song.title}`, exact: true }).locator(`img[src*="${corrected}"]`)).toBeVisible();
  await page.goto('/recents');
  await expect(page.getByRole('button', { name: `Play recent ${song.title}`, exact: true }).locator(`img[src*="${corrected}"]`)).toBeVisible();
});
