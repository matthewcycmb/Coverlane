/// <reference types="node" />
import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';
import type { Playlist } from '../src/lib/types';

for (const reduced of [false, true]) {
  test(`native-adapted island shares transport and preserves layout${reduced ? ' with reduced motion on a small screen' : ''}`, async ({ page }) => {
    if (reduced) {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
    }
    const silent = Buffer.alloc(44 + 8000 * 2 * 120);
    silent.write('RIFF'); silent.writeUInt32LE(silent.length - 8, 4); silent.write('WAVEfmt ', 8);
    silent.writeUInt32LE(16, 16); silent.writeUInt16LE(1, 20); silent.writeUInt16LE(1, 22);
    silent.writeUInt32LE(8000, 24); silent.writeUInt32LE(16000, 28); silent.writeUInt16LE(2, 32); silent.writeUInt16LE(16, 34);
    silent.write('data', 36); silent.writeUInt32LE(silent.length - 44, 40);
    const artist: Playlist = { username: 'island', name: 'Island artist', avatar: null, createdAt: '', updatedAt: '', tracks: Array.from({ length: 3 }, (_, i) => ({
      id: `island-${i}`, title: `Island song ${i}`, caption: '', duration: 120, sourceUrl: '', publishedAt: null, likeCount: 10000 - i, audio: `island-${i}.wav`, artwork: null, bytes: silent.length,
    })) };
    await page.route('**/api/library', route => route.fulfill({ json: { playlists: [artist], jobs: [] } }));
    await page.route('**/api/listens', route => route.fulfill({ json: { ok: true } }));
    await page.route('**/media/island-*.wav*', route => route.fulfill({ contentType: 'audio/wav', body: silent }));
    await page.goto('/');
    const card = page.getByTestId('discovery-card');
    await expect(card).toBeVisible();
    const before = await card.boundingBox();
    await page.getByRole('button', { name: 'Start discovery', exact: true }).click();
    await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Island pause', exact: true })).toBeVisible();
    await expect(page.getByTestId('island-elapsed')).not.toHaveText('0:00');
    const first = await page.getByTestId('island-title').textContent();
    expect(first).toBe(await page.getByTestId('discovery-title').textContent());
    await page.getByRole('button', { name: 'Island pause', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Island play', exact: true })).toBeVisible();
    // Controls in both surfaces use the same player, including pending intent.
    await expect(page.getByRole('button', { name: 'Start discovery', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Island play', exact: true }).click();
    await page.getByRole('button', { name: 'Island next track', exact: true }).click();
    await expect(page.getByTestId('island-title')).not.toHaveText(first!);
    await expect(page.getByTestId('island-title')).toHaveText(await page.getByTestId('discovery-title').textContent() || '');
    await page.screenshot({ path: `.data/previews/round14/island-expanded-${reduced ? 'small' : 'regular'}.png` });
    await page.getByRole('button', { name: 'Collapse now-playing island', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Expand now-playing island', exact: true })).toBeVisible();
    expect(await card.boundingBox()).toEqual(before);
    await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
    await page.getByRole('button', { name: 'Open full player from island', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Close player', exact: true })).toBeVisible();
    await expect(page.getByTestId('now-playing-island')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close player', exact: true }).click();
    await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
    // Dismiss outside, then navigate; the dock never intercepts header/tab taps.
    await page.getByRole('button', { name: 'Dismiss now-playing island', exact: true }).click({ position: { x: 10, y: 350 } });
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByRole('textbox', { name: 'Search your music', exact: true }).fill('Island song 2');
    await page.getByRole('button', { name: 'Play search result Island song 2', exact: true }).click();
    await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
    await expect(page.getByTestId('island-title')).toHaveText('Island song 2');
    await page.getByRole('button', { name: 'Island pause', exact: true }).click();
  });
}
