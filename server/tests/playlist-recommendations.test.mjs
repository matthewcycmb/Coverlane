import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecommendationCatalog, recommendPlaylistTracks } from '../../src/lib/playlist-recommendations.ts';

const song = (id, extra = {}) => ({ id, title: `Song ${id}`, caption: '#electricguitar #guitarcover', duration:30, audio: `${id}.m4a`, likeCount: 5000, ...extra });
const artist = (username, tracks, biography = '') => ({ username, name: username, biography, tracks });
const creators = [
  artist('aibell', Array.from({ length: 20 }, (_, i) => song(`a${i}`, { likeCount: 90000 - i })), 'Guitarist'),
  artist('guitar-b', [song('shared'), song('b2')], 'Electric guitar'),
  artist('guitar-c', [song('shared'), song('c2')], 'Guitarist'),
  artist('dj-a', [song('d1', { title: 'Night drive house remix', caption: '#house #dj #mashup' })], 'DJ & EDM Producer'),
  artist('dj-b', [song('d2', { title: 'Club remix', caption: '#house #dj #mashup' })], 'DJ'),
];

test('new playlists suggest multiple artists instead of the first eight catalog rows', () => {
  const catalog = buildRecommendationCatalog(creators);
  const results = recommendPlaylistTracks(catalog, { name: 'My playlist #1', tracks: [] });
  assert.equal(results.length, 8);
  assert.equal(new Set(results.slice(0, 5).map(r => r.artist.username)).size, 5);
});

test('saved songs keep suggestions in the same musical theme across different artists', () => {
  const results = recommendPlaylistTracks(buildRecommendationCatalog(creators), { name: 'My playlist #1', tracks: [{ username: 'aibell', trackId: 'a0' }] });
  assert.deepEqual(new Set(results.map(r => r.artist.username)), new Set(['aibell', 'guitar-b', 'guitar-c']));
  assert.ok(!results.some(r => r.ref.username === 'aibell' && r.ref.trackId === 'a0'));
  assert.equal(new Set(results.slice(0, 3).map(r => r.artist.username)).size, 3);
});

test('playlist name and renamed themes affect recommendations, without suggesting unrelated filler', () => {
  const catalog = buildRecommendationCatalog(creators);
  const remixes = recommendPlaylistTracks(catalog, { name: 'House DJ remixes', tracks: [] });
  assert.deepEqual(new Set(remixes.map(r => r.artist.username)), new Set(['dj-a', 'dj-b']));
  const guitar = recommendPlaylistTracks(catalog, { name: 'Electric guitar favorites', tracks: [] });
  assert.ok(guitar.every(r => !r.artist.username.startsWith('dj-')));
});

test('empty playlists can use liked songs; qualified IDs preserve same IDs from different creators', () => {
  const catalog = buildRecommendationCatalog(creators);
  const results = recommendPlaylistTracks(catalog, { name: 'My playlist #3', tracks: [{ username: 'guitar-b', trackId: 'shared' }] });
  assert.ok(results.some(r => r.ref.username === 'guitar-c' && r.ref.trackId === 'shared'));
  assert.ok(!results.some(r => r.ref.username === 'guitar-b' && r.ref.trackId === 'shared'));
  const liked = recommendPlaylistTracks(catalog, { name: 'My playlist #2', tracks: [], liked: [{ username: 'dj-a', trackId: 'd1' }] });
  assert.ok(liked.every(r => r.artist.username.startsWith('dj-')));
});

test('recommendations exclude unpublished, unverified, unplayable and duplicate songs without mutating input', () => {
  const input = [artist('a', [song('valid'), song('valid'), song('hidden', { publication: { status: 'hidden' } }), song('low', { likeCount: 999 }), song('unknown', { likeCount: null }), song('missing', { audio: '' })])];
  const before = structuredClone(input);
  const results = recommendPlaylistTracks(buildRecommendationCatalog(input), { name: 'Guitar', tracks: [] });
  assert.deepEqual(results.map(r => r.track.id), ['valid']);
  assert.deepEqual(input, before);
  assert.deepEqual(recommendPlaylistTracks(buildRecommendationCatalog([]), { name: '', tracks: [] }), []);
});
