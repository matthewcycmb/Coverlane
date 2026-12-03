import test from 'node:test';
import assert from 'node:assert/strict';
import { discoveryTracks } from '../../src/lib/discovery.ts';
import { orderFromSelection } from '../../src/lib/queue.ts';

test('Home and its playback queue contain only each creator’s top 15, without truncating the full catalog', () => {
  const creators = ['large', 'medium', 'small'].map((username, index) => ({ username,
    tracks: Array.from({ length: index === 2 ? 4 : 23 }, (_, n) => ({ id: String(n), duration: 30, likeCount: 1000 + n, publishedAt: null })) }));
  const original = structuredClone(creators);
  const key = track => `${track.creatorUsername}:${track.id}`;
  const expected = creators.flatMap(creator => creator.tracks.slice(-15).map(track => `${creator.username}:${track.id}`)).sort();
  for (const seed of [1, 19, 271, 87103]) {
    const pool = discoveryTracks(creators, seed);
    assert.deepEqual(pool.map(key).sort(), expected);
    assert.deepEqual(orderFromSelection(pool, 3, true).tracks.map(key).sort(), expected);
    assert.deepEqual(discoveryTracks(creators, seed), pool);
  }
  assert.deepEqual(creators, original);
  assert.notDeepEqual(discoveryTracks(creators, 1), discoveryTracks(creators, 87103));
});

test('recommendations exclude unknown/below-minimum/private songs and deduplicate before the cutoff', () => {
  const eligible = Array.from({ length: 16 }, (_, i) => ({ id: String(i), duration: 30, likeCount: 1000 }));
  const pool = discoveryTracks([{ username: 'a', tracks: [
    ...eligible, eligible[0], { id: 'low', duration: 30, likeCount: 999 }, { id: 'unknown', likeCount: null },
    { id: 'hidden', duration: 30, likeCount: 90000, publication: { status: 'hidden' } },
    { id: 'deleted', duration: 30, likeCount: 90000, publication: { status: 'deleted' } },
  ] }], 27);
  assert.equal(pool.length, 15);
  assert.equal(new Set(pool.map(t => t.id)).size, 15);
  assert.ok(pool.every(t => eligible.some(e => e.id === t.id)));
  assert.deepEqual(pool.map(t => t.id).sort(), eligible.map(t => t.id).sort().slice(0, 15));
  assert.deepEqual(discoveryTracks([], 1), []);
});
