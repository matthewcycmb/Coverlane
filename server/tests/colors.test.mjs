import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { artworkColor, populateArtworkColors } from '../colors.mjs';
import { Store } from '../store.mjs';

test('artwork tint follows the image and backfills saved tracks without changing audio or counts', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-color-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const store = new Store(directory);
  const file = path.join(store.mediaDirectory, 'red.ppm');
  writeFileSync(file, Buffer.concat([Buffer.from('P6\n24 24\n255\n'), Buffer.from(Array.from({ length: 24 * 24 }, () => [180, 25, 25]).flat())]));
  const color = await artworkColor(file);
  assert.match(color, /^#[0-9a-f]{6}$/);
  assert.ok(parseInt(color.slice(1, 3), 16) > parseInt(color.slice(3, 5), 16) * 2);
  store.ensurePlaylist('artist').tracks = [{ id: 'song', artwork: 'red.ppm', audio: 'original.m4a', likeCount: 123 }];
  await populateArtworkColors(store);
  const track = new Store(directory).playlist('artist').tracks[0];
  assert.equal(track.color, color);
  assert.equal(track.audio, 'original.m4a'); assert.equal(track.likeCount, 123);
  await populateArtworkColors(store);
  assert.equal(store.playlist('artist').tracks[0].color, color);
});

test('missing artwork has a neutral fallback', async () => {
  assert.equal(await artworkColor('/not-a-songify-image.jpg'), '#4a4646');
});
