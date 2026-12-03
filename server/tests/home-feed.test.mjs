import test from 'node:test';
import assert from 'node:assert/strict';
import { trendingTracks, popularPlaylists, popularArtists } from '../../src/lib/home-feed.ts';
import { HomeFeedSession } from '../../src/lib/home-session.ts';

test('fresh Home sessions change both shelves while preserving the top-15 pool and stable same-session order', () => {
  const creators = ['a', 'b', 'c'].map(username => ({ username, name: username, tracks: Array.from({ length: 24 }, (_, i) => ({ id: String(i), duration: 30, likeCount: 1000 + i })) }));
  for (let seed = 1; seed < 30; seed++) {
    const first = trendingTracks(creators, seed), next = trendingTracks(creators, seed + 1);
    assert.notDeepEqual(first.slice(0, 3), next.slice(0, 3));
    assert.notEqual(first[0].creatorUsername, next[0].creatorUsername);
    assert.deepEqual(trendingTracks(creators, seed), first);
    assert.equal(new Set(first.slice(0, 3).map(t => t.creatorUsername)).size, 3);
    assert.ok(first.every(t => Number(t.id) >= 9));
    assert.notEqual(popularPlaylists(creators, seed)[0].key, popularPlaylists(creators, seed + 1)[0].key);
    assert.deepEqual(new Set(next.map(t => `${t.creatorUsername}/${t.id}`)), new Set(first.map(t => `${t.creatorUsername}/${t.id}`)));
  }
});

test('cold launch and real background returns advance Home; active/inactive events and tab visits do not', () => {
  let value = null;
  const storage = { get: () => value, set: (_, next) => { value = next; } };
  const session = new HomeFeedSession(storage, 'active');
  const initial = session.seed;
  assert.equal(session.change('inactive'), initial);
  assert.equal(session.change('active'), initial);
  session.change('background'); session.change('inactive');
  assert.equal(session.change('active'), initial + 1);
  assert.equal(session.change('active'), initial + 1);
  assert.equal(new HomeFeedSession(storage, 'active').seed, initial + 2);
});

test('Home trending queue keeps creator attribution, top-15 limits and descending verified likes', () => {
  const creators = ['a', 'b'].map((username, offset) => ({ username, tracks: Array.from({ length: 20 }, (_, i) => ({ id: String(i), duration: 30, likeCount: 1000 + i * 10 + offset })) }));
  const copy = structuredClone(creators);
  const tracks = trendingTracks(creators);
  assert.equal(tracks.length, 30);
  assert.equal(tracks.filter(t => t.creatorUsername === 'a').length, 15);
  assert.equal(tracks.filter(t => t.creatorUsername === 'b').length, 15);
  assert.ok(tracks.every((t, i) => Number(t.id) >= 5 && (!i || t.likeCount <= tracks[i - 1].likeCount)));
  assert.equal(new Set(tracks.map(t => `${t.creatorUsername}/${t.id}`)).size, 30);
  assert.deepEqual(creators, copy);
});

test('popular cards use only public eligible songs and valid creator playlist members', () => {
  const creators = [
    { username: 'a', name: 'Artist A', playlistName: 'Guitar favorites', avatar: 'a.jpg', tracks: [
      { id: 'first', artwork: 'song.jpg', duration: 30, likeCount: 2000 }, { id: 'hidden', duration: 30, likeCount: 900000, publication: { status: 'hidden' } }, { id: 'low', duration: 30, likeCount: 999 },
    ], creatorPlaylists: [{ id: 'acoustic', name: 'Acoustic', trackIds: ['first', 'hidden', 'missing'] }, { id: 'empty', name: 'Empty', trackIds: ['hidden'] }] },
    { username: 'b', name: 'Artist B', avatar: 'b.jpg', tracks: [{ id: 'hit', duration: 30, likeCount: 8000 }] },
    { username: 'empty', tracks: [] },
  ];
  const cards = popularPlaylists(creators);
  assert.deepEqual(cards.map(p => p.key), ['b', 'a', 'a/acoustic']);
  assert.equal(cards[1].name, 'Guitar favorites');
  assert.equal(cards[2].trackCount, 1); assert.equal(cards[2].artwork, 'song.jpg');
  assert.deepEqual(popularArtists(creators).map(p => p.username), ['b', 'a']);
  assert.deepEqual(popularPlaylists([]), []);
});
