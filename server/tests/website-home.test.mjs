import test from 'node:test';
import assert from 'node:assert/strict';
import { homeFeed } from '../../website/src/home-feed.ts';
import { createHandler } from '../../supabase/functions/songify/handler.mjs';
import { webCatalog } from '../../website/lib/player.mjs';

const artist = (username, theme) => ({ username, name: username, avatar: `${username}.jpg`, biography: theme, tracks: Array.from({ length: 20 }, (_, i) => ({ id: String(i), username, artist: username, title: `${theme} ${i}`, artwork: `${i}.jpg`, duration: 30, likeCount: 1000 + i })) });
const creators = [artist('guitar-a', 'acoustic guitar'), artist('guitar-b', 'acoustic guitar'), artist('dj-a', 'house remix mashup'), artist('rock-a', 'rock guitar')];
const key = t => `${t.username}/${t.id}`;

test('web Home honors native artist/style preferences and keeps hidden songs outside every queue', () => {
  const feed = homeFeed(creators, { artists: ['guitar-a'], sounds: ['electric', 'remixes'], hidden: ['guitar-a/19'] }, [], ['guitar-b'], 2);
  assert.deepEqual(feed.mixes.map(m => m.key), ['artist:guitar-a', 'artist:guitar-b']);
  assert.deepEqual(feed.covers.map(m => m.key), ['style:guitar', 'style:remix']);
  const all = [...feed.discovery, ...feed.mixes.flatMap(m => m.tracks), ...feed.covers.flatMap(m => m.tracks)];
  assert.ok(all.every(t => Number(t.id) >= 5 && key(t) !== 'guitar-a/19'));
  assert.equal(feed.mixes[0].tracks.length, 14);
  assert.ok(feed.covers[1].tracks.every(t => t.username === 'dj-a'));
});

test('web Home uses creator-qualified remote ranking and survives stale catalog recommendations', () => {
  const ranked = ['guitar-b/19', 'guitar-a/19', 'removed/19'];
  const feed = homeFeed(creators, {}, [], [], 2, ranked);
  assert.deepEqual(feed.discovery.map(key), ranked.slice(0, 2));
  assert.ok(homeFeed(creators, {}, [], [], 2, ['removed/19']).discovery.length);
  assert.equal(new Set(feed.discovery.map(key)).size, feed.discovery.length);
});

test('web Home rotates by session, falls back to liked artists and never invents a style match', () => {
  const one = homeFeed(creators, { sounds: ['piano'] }, ['dj-a/19'], [], 1);
  const two = homeFeed(creators, {}, [], [], 2);
  assert.deepEqual(one.mixes.map(m => m.key), ['artist:dj-a']);
  assert.equal(one.covers.length, 0);
  assert.notEqual(key(one.discovery[0]), key(two.discovery[0]));
  assert.deepEqual(one, homeFeed(creators, { sounds: ['piano'] }, ['dj-a/19'], [], 1));
});

test('the compact homepage preserves discovery ordering and mixes from the full catalog', async () => {
  const source = [...creators, { ...artist('many-songs', 'guitar'), tracks: Array.from({ length: 80 }, (_, i) => ({ id: String(i), username: 'many-songs', title: `Guitar ${i}`, duration: 30, likeCount: 1000 })) }];
  const handler = createHandler({ rpc: async () => source.map(p => ({ ...p, tracks: p.tracks.map(t => ({ ...t, publication: { status: 'published' } })) })), storage: {} });
  const read = async query => webCatalog(await (await handler(new Request(`https://test/api/web-library${query}`))).json()).playlists.map(p => ({ ...p, tracks: p.tracks.map(t => ({ ...t, username: p.username, artist: p.name })) }));
  const original = homeFeed(await read(''), {}, [], [], 3), small = homeFeed(await read('?view=home'), {}, [], [], 3);
  assert.deepEqual(small.artists.map(p => p.username), original.artists.map(p => p.username));
  assert.deepEqual(small.discovery.map(key), original.discovery.map(key));
  assert.deepEqual(small.mixes, original.mixes);
});
