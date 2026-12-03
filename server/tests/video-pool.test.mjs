import test from 'node:test';
import assert from 'node:assert/strict';
import { CoverVideoPool } from '../../src/lib/coverVideoPool.ts';
import { setTimeout as delay } from 'node:timers/promises';

test('preloaded video survives Home/player handoff with one visible surface and one decoder', async () => {
  let created = 0, released = 0;
  const pool = new CoverVideoPool(() => { created++; return { currentTime: 0, status: 'readyToPlay', bufferedPosition: 10, play() {}, pause() {}, release() { released++; } }; }, 10);
  const warm = pool.acquire('a', null), home = pool.acquire('a', 220);
  const expanded = pool.acquire('a', 330);
  assert.equal(created, 1); assert.equal(home.visible(), false); assert.equal(expanded.visible(), true); assert.equal(warm.visible(), false);
  assert.equal(home.video, expanded.video);
  expanded.release(); assert.equal(home.visible(), true);
  home.release(); warm.release();
  const restored = pool.acquire('a', 220);
  await delay(20); assert.equal(created, 1); assert.equal(released, 0);
  restored.release(); restored.release(); await delay(20); assert.equal(released, 1);
});

test('rapid skips release unused decoders and cannot leave hidden videos playing', async () => {
  const released = [], paused = [];
  const pool = new CoverVideoPool(source => ({ currentTime: 0, status: 'readyToPlay', bufferedPosition: 10, play() {}, pause() { paused.push(source); }, release() { released.push(source); } }), 10);
  for (const source of ['a', 'b', 'c', 'd']) { const lease = pool.acquire(source, 200); lease.release(); }
  assert.deepEqual(paused, ['a', 'b', 'c', 'd']);
  await delay(20); assert.deepEqual(released.sort(), ['a', 'b', 'c', 'd']);
});

test('buffering audio releases idle video downloads without waiting for the navigation grace period', async () => {
  const released=[];const pool=new CoverVideoPool(source=>({currentTime:0,status:'loading',play(){},pause(){},release(){released.push(source)}}),1000);
  const warm=pool.acquire('next-video',null);warm.release();
  pool.setAudioPriority(true);assert.deepEqual(released,['next-video']);
  const active=pool.acquire('current-video',200);assert.deepEqual(released,['next-video']);
  active.release();assert.deepEqual(released,['next-video','current-video']);
  pool.setAudioPriority(false);const resumed=pool.acquire('resumed',100);resumed.release();
  assert.equal(released.includes('resumed'),false);pool.setAudioPriority(true);
});
