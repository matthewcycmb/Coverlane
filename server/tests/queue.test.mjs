import test from 'node:test';
import assert from 'node:assert/strict';
import { audioKey, orderFromSelection, upcomingOrder } from '../../src/lib/queue.ts';

const originals = Array.from({ length: 12 }, (_, i) => ({ id: String(i % 6), creatorUsername: i < 6 ? 'a' : 'b', title: `Song ${i}` }));
test('shuffle preserves played songs and the current item, with no lost or duplicated artist/song pairs', () => {
  for (let run = 0; run < 100; run++) {
    const start = orderFromSelection(originals, run % originals.length, true);
    assert.equal(start.tracks[0], originals[run % originals.length]);
    const shuffled = upcomingOrder(start.tracks, 3, originals, true);
    assert.deepEqual(shuffled.slice(0, 4), start.tracks.slice(0, 4));
    assert.deepEqual(shuffled.map(audioKey).sort(), originals.map(audioKey).sort());
    const restored = upcomingOrder(shuffled, 3, originals, false);
    assert.deepEqual(restored.slice(0, 4), shuffled.slice(0, 4));
    assert.deepEqual(restored.slice(4), originals.filter(t => !shuffled.slice(0, 4).includes(t)));
  }
});
test('shuffle at the end of a queue leaves the current track in place', () => {
  assert.deepEqual(upcomingOrder(originals, originals.length - 1, originals, true), originals);
  assert.deepEqual(orderFromSelection(originals, 4, false), { tracks: originals, index: 4 });
});
