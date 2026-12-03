import test from 'node:test';
import assert from 'node:assert/strict';
import { ArtworkQueue } from '../../src/lib/artwork-queue.ts';

test('hero artwork jumps ahead of queued rows and no more than four loads start', async () => {
  const queue = new ArtworkQueue(), started = [];
  const rows = Array.from({ length: 80 }, (_, i) => queue.request('normal', () => started.push(`row-${i}`)));
  queue.request('high', () => started.push('banner'));
  queue.request('high', () => started.push('avatar'));
  await Promise.resolve();
  assert.deepEqual(started, ['banner', 'avatar', 'row-0', 'row-1']);
  rows[0].finish(); await Promise.resolve();
  assert.deepEqual(started, ['banner', 'avatar', 'row-0', 'row-1', 'row-2']);
});

test('leaving Search cancels queued and active work so a new profile never waits for it', async () => {
  const queue = new ArtworkQueue(), started = [];
  const search = Array.from({ length: 80 }, (_, i) => queue.request('normal', () => started.push(`search-${i}`)));
  await Promise.resolve(); assert.equal(started.length, 4);
  search.forEach(job => job.cancel());
  queue.request('high', () => started.push('profile'));
  await Promise.resolve(); assert.deepEqual(started.slice(4), ['profile']);
});

test('errors, repeated completions, and unmounts release a slot exactly once', async () => {
  const queue = new ArtworkQueue(1), started = [];
  const failed = queue.request('high', () => started.push('failed'));
  const cancelled = queue.request('high', () => started.push('cancelled'));
  queue.request('normal', () => started.push('cover'));
  await Promise.resolve(); cancelled.cancel(); failed.finish(); failed.finish(); failed.cancel();
  await Promise.resolve(); assert.deepEqual(started, ['failed', 'cover']);
});

test('promoting a newly visible row changes its queued priority without restarting a load', async () => {
  const queue = new ArtworkQueue(1), started = [];
  const active = queue.request('high', () => started.push('banner'));
  queue.request('low', () => started.push('offscreen'));
  const visible = queue.request('low', () => started.push('visible'));
  await Promise.resolve(); visible.prioritize('high'); active.finish();
  await Promise.resolve(); assert.deepEqual(started, ['banner', 'visible']);
});
