/// <reference types="node" />
import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';
import type { Playlist } from '../src/lib/types';

test('one tap starts loading, a second cancels it, and resume plays without another tap', async ({ page }) => {
  const silent = Buffer.alloc(44 + 44100 * 2 * 4);
  silent.write('RIFF'); silent.writeUInt32LE(silent.length - 8, 4); silent.write('WAVEfmt ', 8);
  silent.writeUInt32LE(16, 16); silent.writeUInt16LE(1, 20); silent.writeUInt16LE(1, 22);
  silent.writeUInt32LE(44100, 24); silent.writeUInt32LE(88200, 28); silent.writeUInt16LE(2, 32); silent.writeUInt16LE(16, 34);
  silent.write('data', 36); silent.writeUInt32LE(silent.length - 44, 40);
  const artist: Playlist = { username: 'latency', name: 'Playback check', avatar: null, createdAt: '', updatedAt: '',
    tracks: Array.from({ length: 3 }, (_, i) => ({ id: `test-${i}`, title: `Silent check ${i}`, caption: '', duration: 4, sourceUrl: '', publishedAt: null, likeCount: 10000 - i, audio: `latency-${i}.wav`, artwork: null, bytes: silent.length })) };
  await page.route('**/api/library', route => route.fulfill({ json: { playlists: [artist], jobs: [] } }));
  await page.route('**/api/listens', route => route.fulfill({ json: { ok: true } }));
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/media/latency-*.wav*', async route => {
    await held;
    await route.fulfill({ contentType: 'audio/wav', body: silent });
  });
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'Start discovery', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause discovery', exact: true })).toBeVisible({ timeout: 1000 });
    await page.getByRole('button', { name: 'Pause discovery', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Start discovery', exact: true })).toBeVisible({ timeout: 1000 });
    release();
    await page.getByRole('button', { name: 'Open now playing', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play track', exact: true })).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(page.getByTestId('elapsed-time')).toHaveText('0:00');
    await page.getByRole('button', { name: 'Play track', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause track', exact: true })).toBeVisible({ timeout: 1000 });
    await expect(page.getByTestId('elapsed-time')).not.toHaveText('0:00');
  } finally { release(); }
});
