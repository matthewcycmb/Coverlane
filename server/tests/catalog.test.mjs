import test from 'node:test';
import assert from 'node:assert/strict';
import { currentTrack, currentEntryArtwork } from '../../src/lib/catalog.ts';

test('an existing queue and saved history use repaired artwork after a catalog refresh', () => {
  const old = { id: 'reel', creatorUsername: 'alice', artwork: 'sideways.jpg', video: 'reel.mp4', audio: 'reel.m4a' };
  const library = [{ username: 'alice', avatar: 'alice.jpg', tracks: [{ ...old, artwork: 'reel-poster-v1.jpg' }] }, { username: 'bob', avatar: 'bob.jpg', tracks: [{ ...old, creatorUsername: 'bob', artwork: 'bob.jpg' }] }];
  const updated = currentTrack(library, old);
  assert.equal(updated.artwork, 'reel-poster-v1.jpg');
  assert.equal(updated.audio, old.audio);
  assert.equal(updated.video, old.video);
  assert.equal(old.artwork, 'sideways.jpg', 'do not mutate the native audio queue');
  const saved = { kind: 'song', username: 'alice', trackId: 'reel', artwork: 'sideways.jpg' };
  assert.equal(currentEntryArtwork(library, saved), 'reel-poster-v1.jpg');
  assert.equal(currentEntryArtwork([], saved), null, 'do not resurrect stale cached covers while the catalog loads');
  assert.equal(currentEntryArtwork(library, { kind: 'artist', username: 'alice' }), 'alice.jpg');
  assert.equal(currentTrack(library, { ...old, creatorUsername: 'bob' }).artwork, 'bob.jpg');
});
