import test from 'node:test';
import assert from 'node:assert/strict';
import { VideoSync } from '../../src/lib/videoSync.ts';

function decoder() {
  let position = 0;
  const seeks = []; let plays = 0;
  const video = { status: 'loading', bufferedPosition: 0,
    get currentTime() { return position; }, set currentTime(value) { seeks.push(value); position = value; },
    play() { plays++; }, pause() {},
  };
  return { video, seeks, plays: () => plays, tick: value => { position = value; } };
}

test('buffering cover coalesces audio ticks into one seek when ready instead of interrupting startup', () => {
  const d = decoder(), sync = new VideoSync(d.video);
  for (let i = 0; i <= 8; i++) sync.update(true, i / 4, i * 250);
  assert.deepEqual(d.seeks, []);
  d.video.status = 'readyToPlay'; d.video.bufferedPosition = 6;
  sync.update(true, 2, 2050);
  assert.deepEqual(d.seeks, [2]);
  // AVPlayer has accepted the seek but its time property still reports the old
  // position for several status ticks. It must be allowed to finish that seek.
  for (let i = 1; i <= 4; i++) { d.tick(0); sync.update(true, 2 + i / 4, 2050 + i * 250); }
  assert.deepEqual(d.seeks, [2]);
});

test('normal playback avoids seek churn but an explicit audio scrub aligns immediately', () => {
  const d = decoder(); d.video.status = 'readyToPlay'; d.video.bufferedPosition = 60;
  const sync = new VideoSync(d.video); sync.update(true, 0, 0);
  for (let i = 1; i <= 16; i++) { d.tick(i / 4 - 0.4); sync.update(true, i / 4, i * 250); }
  assert.deepEqual(d.seeks, []);
  sync.update(true, 25, 4250); assert.deepEqual(d.seeks, [25]);
  sync.update(false, 25, 4500); sync.update(false, 10, 4750);
  assert.deepEqual(d.seeks, [25, 10]);
});

test('a seek made during rebuffering is retained and applied once ready', () => {
  const d = decoder(); d.video.status = 'readyToPlay'; d.video.bufferedPosition = 8;
  const sync = new VideoSync(d.video); sync.update(true, 0, 0);
  d.tick(2); sync.update(true, 2, 2000);
  d.video.status = 'loading'; sync.update(true, 30, 2250);
  assert.deepEqual(d.seeks, []);
  d.video.status = 'readyToPlay'; sync.update(true, 30.25, 2500);
  assert.deepEqual(d.seeks, [30.25]);
});
