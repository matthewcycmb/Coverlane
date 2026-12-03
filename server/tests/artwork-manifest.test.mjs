import test from 'node:test';
import assert from 'node:assert/strict';
import { createArtworkManifest } from '../../supabase/functions/songify/artwork.mjs';

test('prepared artwork refreshes before expiry and coalesces concurrent catalog requests', async () => {
  let time = 1000, calls = 0;
  const manifest = createArtworkManifest({ signMany: async files => {
    calls++; await new Promise(resolve => setTimeout(resolve, 10));
    return Object.fromEntries(files.map(file => [file, `https://storage.test/${file}?generation=${calls}`]));
  } }, () => time);
  const profiles = [{ avatar: 'avatar.jpg', tracks: [{ artwork: 'cover.jpg' }] }];
  const [first, concurrent] = await Promise.all([manifest(profiles), manifest(profiles)]);
  assert.equal(calls, 1); assert.deepEqual(first, concurrent);
  assert.equal(first.expiresAt, 301000);
  time += 280000;
  const renewed = await manifest(profiles);
  assert.equal(calls, 2); assert.notEqual(renewed.urls['cover.jpg'], first.urls['cover.jpg']);
  assert.equal(renewed.expiresAt, 581000);
  assert.deepEqual((await manifest([])).urls, {}, 'old cached URLs are not a source of catalog membership');
});
