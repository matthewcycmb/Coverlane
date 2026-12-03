import { expect, test } from '@playwright/test';
import type { Playlist } from '../src/lib/types';

test('Home previews and playback use only the top 15 per artist while playlists retain all songs', async ({ page, request }) => {
  const response = await request.get('https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify/api/playlists/_aaibelll__');
  const source = await response.json() as Playlist;
  const creators = ['alpha', 'beta'].map(username => ({ ...source, username, name: username,
    tracks: Array.from({ length: 23 }, (_, i) => ({ ...source.tracks[i % source.tracks.length],
      id: `${username}-${i}`, title: `${username} song ${i}`, likeCount: 1000 + i })) }));
  await page.route('**/api/library', route => route.fulfill({ json: { playlists: creators, jobs: [] } }));
  await page.route('**/api/listens', route => route.fulfill({ json: { ok: true } }));
  await page.goto('/');
  const title = page.getByTestId('discovery-title');
  await expect(title).toBeVisible();
  const expected = creators.flatMap(p => p.tracks.slice(-15).map(t => t.title)).sort();
  const seen: string[] = [];
  for (let i = 0; i < 30; i++) {
    seen.push(await title.innerText());
    await page.getByRole('button', { name: 'Next discovery song', exact: true }).click();
  }
  expect(seen.sort()).toEqual(expected);
  await page.getByRole('button', { name: 'Start discovery', exact: true }).click();
  await page.getByRole('button', { name: 'Open queue', exact: true }).click();
  const queued = page.getByRole('button', { name: /^Play queued song / });
  await expect(queued).toHaveCount(30);
  const titles = await queued.evaluateAll(rows => rows.map(row => row.getAttribute('aria-label')!.replace('Play queued song ', '')).sort());
  expect(titles).toEqual(expected);
  await page.getByRole('button', { name: 'Close player', exact: true }).click();
  await page.getByRole('button', { name: 'Pause discovery', exact: true }).click();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await page.getByRole('button', { name: 'View playlist alpha', exact: true }).click();
  const songs = page.getByRole('button', { name: /^Play track / });
  await expect(songs).toHaveCount(23);
  await expect(songs.first()).toHaveAttribute('aria-label', 'Play track alpha song 22');
  await expect(songs.last()).toHaveAttribute('aria-label', 'Play track alpha song 0');
});
