import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCreatorSongs } from '../../src/lib/creator-song-order.ts';

test('published songs sort by original publication dates and likes without changing the catalog', () => {
  const tracks = Object.freeze([
    Object.freeze({ id: 'middle', publishedAt: '2026-11-20T00:00:00Z', likeCount: 9000 }),
    Object.freeze({ id: 'oldest', publishedAt: '2026-10-01T00:00:00Z', likeCount: 3000 }),
    Object.freeze({ id: 'newest', publishedAt: '2026-12-05T00:00:00Z', likeCount: 6000 }),
  ]);
  const ids = order => sortCreatorSongs(tracks, order).map(t => t.id);
  assert.deepEqual(ids('newest'), ['newest', 'middle', 'oldest']);
  assert.deepEqual(ids('oldest'), ['oldest', 'middle', 'newest']);
  assert.deepEqual(ids('likes'), ['middle', 'newest', 'oldest']);
  assert.deepEqual(tracks.map(t => t.id), ['middle', 'oldest', 'newest']);
});

test('unknown dates and likes stay last; equal likes use newest first', () => {
  const tracks = [
    { id: 'missing', publishedAt: null },
    { id: 'invalid', publishedAt: 'invalid', likeCount: null },
    { id: 'old', publishedAt: '2026-12-05T09:00:00Z', likeCount: 10 },
    { id: 'new', publishedAt: '2026-12-05T02:00:00-08:00', likeCount: 10 },
    { id: 'zero', publishedAt: '2026-12-04T00:00:00Z', likeCount: 0 },
  ];
  assert.deepEqual(sortCreatorSongs(tracks, 'newest').map(t => t.id), ['new', 'old', 'zero', 'missing', 'invalid']);
  assert.deepEqual(sortCreatorSongs(tracks, 'oldest').map(t => t.id), ['zero', 'old', 'new', 'missing', 'invalid']);
  assert.deepEqual(sortCreatorSongs(tracks, 'likes').map(t => t.id), ['new', 'old', 'zero', 'missing', 'invalid']);
});
