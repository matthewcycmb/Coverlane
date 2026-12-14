import test from 'node:test';
import assert from 'node:assert/strict';
import { createStoryPreparation } from '../../src/lib/story-preparation.ts';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('a tap joins an in-flight preview export; repeat shares reuse it', async () => {
  const ready = deferred(), disposed = []; let calls = 0;
  const cache = createStoryPreparation(value => disposed.push(value));
  const build = () => { calls++; return ready.promise; };
  const warm = cache.warm('song:video:blue', build);
  const sharing = cache.acquire('song:video:blue', build);
  ready.resolve('movie'); await warm;
  const first = await sharing; first.release();
  const second = await cache.acquire('song:video:blue', build); second.release();
  assert.equal(calls, 1); assert.deepEqual(disposed, []);
  cache.clear(); assert.deepEqual(disposed, ['movie']);
});

test('changing selection serializes exports and drops obsolete queued work', async () => {
  const ready = deferred(), disposed = [], calls = [];
  const cache = createStoryPreparation(value => disposed.push(value));
  const first = cache.warm('cover', () => { calls.push('cover'); return ready.promise; });
  await Promise.resolve(); await Promise.resolve();
  const obsolete = cache.warm('blue', async () => { calls.push('blue'); return 'blue'; }).catch(() => {});
  const latest = cache.acquire('transparent', async () => { calls.push('transparent'); return 'transparent'; });
  ready.resolve('cover'); await first; await obsolete;
  const lease = await latest;
  assert.deepEqual(calls, ['cover', 'transparent']); assert.deepEqual(disposed, ['cover']);
  cache.clear(); assert.deepEqual(disposed, ['cover']);
  lease.release(); lease.release(); assert.deepEqual(disposed, ['cover', 'transparent']);
});

test('closing during preparation releases the eventual result', async () => {
  const ready = deferred(), disposed = [];
  const cache = createStoryPreparation(value => disposed.push(value));
  const warming = cache.warm('video', () => ready.promise);
  await Promise.resolve(); await Promise.resolve(); cache.clear(); ready.resolve('movie');
  await warming; assert.deepEqual(disposed, ['movie']);
});

test('failed preparation retries on tap and never retains a broken result', async () => {
  const cache = createStoryPreparation(() => {});
  await assert.rejects(cache.warm('video', async () => { throw Error('offline'); }), /offline/);
  const lease = await cache.acquire('video', async () => 'recovered');
  assert.equal(lease.value, 'recovered'); lease.release(); cache.clear();
});
