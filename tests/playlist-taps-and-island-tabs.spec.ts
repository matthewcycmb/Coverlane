/// <reference types="node" />
import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';
import type { Playlist } from '../src/lib/types';

test.beforeEach(async ({ page }) => {
  const silent = Buffer.alloc(44 + 8000 * 2 * 90);
  silent.write('RIFF'); silent.writeUInt32LE(silent.length - 8, 4); silent.write('WAVEfmt ', 8);
  silent.writeUInt32LE(16, 16); silent.writeUInt16LE(1, 20); silent.writeUInt16LE(1, 22);
  silent.writeUInt32LE(8000, 24); silent.writeUInt32LE(16000, 28); silent.writeUInt16LE(2, 32); silent.writeUInt16LE(16, 34);
  silent.write('data', 36); silent.writeUInt32LE(silent.length - 44, 40);
  const artist: Playlist = { username: 'tap-fixture', name: 'Tap Fixture', avatar: null, createdAt: '', updatedAt: '', tracks: [13579, 12345, 1001].map((likes, i) => ({
    id: `tap-${i}`, title: `Tap song ${i}`, caption: '', duration: 90, sourceUrl: '', publishedAt: null, likeCount: likes,
    audio: `tap-${i}.wav`, artwork: null, bytes: silent.length,
  })) };
  await page.route('**/api/library', route => route.fulfill({ json: { playlists: [artist], jobs: [] } }));
  await page.route('**/api/listens', route => route.fulfill({ json: { ok: true } }));
  await page.route('**/media/tap-*.wav*', route => route.fulfill({ contentType: 'audio/wav', body: silent }));
});

test('like-count taps play or select the row; options do not start another song', async ({ page }) => {
  await page.goto('/playlist/tap-fixture');
  await page.getByLabel('12,345 Instagram likes', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open now playing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
  await expect(page.getByTestId('island-title')).toHaveText('Tap song 1');
  await expect(page.getByRole('button', { name: 'Island pause', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse now-playing island', exact: true }).click();
  await page.getByRole('button', { name: 'Options for Tap song 0', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel menu', exact: true }).click();
  await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
  await expect(page.getByTestId('island-title')).toHaveText('Tap song 1');
  await page.getByRole('button', { name: 'Island pause', exact: true }).click();
  await page.getByRole('button', { name: 'Collapse now-playing island', exact: true }).click();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByLabel('13,579 Instagram likes', { exact: true }).click();
  await expect(page.getByRole('button', { name: '1 selected', exact: true })).toBeVisible();
  await page.getByLabel('13,579 Instagram likes', { exact: true }).click();
  await expect(page.getByRole('button', { name: '0 selected', exact: true })).toBeVisible();
});

test('the same island remains stationary across tabs and retained playlist navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start discovery', exact: true }).click();
  const island = page.getByTestId('now-playing-island');
  await expect.poll(async () => (await island.boundingBox())?.width).toBe(160);
  const original = await island.elementHandle();
  const frame = await island.boundingBox();
  const assertStable = async () => {
    expect(await original!.evaluate(node => node.isConnected), 'Tab navigation must not replace the island and restart its artwork/meter').toBe(true);
    expect(await island.boundingBox()).toEqual(frame);
    await expect(page.getByRole('button', { name: 'Expand now-playing island', exact: true })).toBeVisible();
  };
  for (const name of ['Your Library', 'Search', 'Profile', 'Home', 'Your Library']) {
    await page.getByRole('button', { name, exact: true }).click();
    await assertStable();
  }
  await page.getByRole('button', { name: 'View playlist tap-fixture', exact: true }).click();
  await expect(page.getByTestId('creator-playlist')).toBeVisible();
  await assertStable();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await assertStable();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(page.getByTestId('creator-playlist')).toBeVisible();
  await assertStable();
  await page.getByRole('button', { name: 'Expand now-playing island', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Island pause', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Island pause', exact: true }).click();
});
