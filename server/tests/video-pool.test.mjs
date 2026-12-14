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

test('a failed visible video reloads once across shared surfaces and resumes at the latest audio time', async () => {
  let loads = 0, plays = 0;
  const video = { currentTime: 0, status: 'readyToPlay', bufferedPosition: 30, play() { plays++; }, pause() {}, release() {} };
  const pool = new CoverVideoPool(() => video, 0, async () => { loads++; video.status = 'readyToPlay'; }, 1);
  const home = pool.acquire('song', 200), player = pool.acquire('song', 330);
  player.sync.update(true, 2);
  video.status = 'error';
  home.retry(); player.retry(); player.retry();
  await delay(10);
  assert.equal(loads, 1);
  player.sync.update(true, 5);
  assert.equal(video.currentTime, 5);
  assert.equal(plays, 2, 'Replacement must restart the decoder even though audio kept playing');
  player.release(); home.release();
});

test('video retry is bounded, cancelled when hidden, and never retries a released decoder', async () => {
  let loads = 0;
  const pool = new CoverVideoPool(() => ({ currentTime: 0, status: 'error', bufferedPosition: 0, play() {}, pause() {}, release() {} }), 0, async () => { loads++; throw new Error('offline'); }, 1);
  const warm = pool.acquire('warm', null); warm.retry();
  const hidden = pool.acquire('hidden', 200); hidden.retry(); hidden.release();
  const visible = pool.acquire('visible', 200); visible.retry();
  await delay(30);
  visible.retry(); await delay(10);
  assert.equal(loads, 2, 'Only the visible source may retry, at most twice');
  visible.release(); warm.release(); await delay(5);
  visible.retry(); await delay(5); assert.equal(loads, 2);
});
