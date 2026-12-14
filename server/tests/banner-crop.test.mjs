import test from 'node:test';
import assert from 'node:assert/strict';
import { bannerGeometry } from '../../src/lib/banner-crop.ts';

test('portrait photos can reach both ends of a landscape banner without empty edges', () => {
  const image = { width: 600, height: 1200 }, frame = { width: 360, height: 223.2 };
  const top = bannerGeometry(image, frame, { x: 1000, y: 1000, zoom: 1 });
  assert.equal(top.left, 0); assert.equal(top.top, 0);
  const bottom = bannerGeometry(image, frame, { x: -1000, y: -1000, zoom: 1 });
  assert.equal(bottom.top + bottom.height, frame.height);
});
test('landscape images retain the selected horizontal position and clamp zoom', () => {
  const image = { width: 1800, height: 600 }, frame = { width: 360, height: 240 };
  const crop = bannerGeometry(image, frame, { x: 100, y: 0, zoom: 2 });
  assert.equal(crop.x, 100); assert.equal(crop.width, 1440); assert.equal(crop.left, -440);
  assert.equal(bannerGeometry(image, frame, { x: 0, y: 0, zoom: 99 }).zoom, 4);
  assert.equal(bannerGeometry(image, frame, { x: 0, y: 0, zoom: 0 }).zoom, 1);
});
test('all supported zooms and banner shapes keep the entire crop inside the photo', () => {
  for (const image of [{ width: 600, height: 1200 }, { width: 1800, height: 600 }, { width: 800, height: 800 }]) {
    for (const frame of [{ width: 358, height: 221.96 }, { width: 358, height: 236.83 }]) {
      for (const zoom of [1, 1.25, 2, 4]) for (const x of [-9999, 0, 9999]) for (const y of [-9999, 0, 9999]) {
        const result = bannerGeometry(image, frame, { x, y, zoom });
        assert.ok(result.left <= 1e-7 && result.top <= 1e-7);
        assert.ok(result.left + result.width >= frame.width - 1e-7);
        assert.ok(result.top + result.height >= frame.height - 1e-7);
      }
    }
  }
});
