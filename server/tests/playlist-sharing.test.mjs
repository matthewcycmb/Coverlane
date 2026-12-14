import test from 'node:test';
import assert from 'node:assert/strict';
import { creatorPlaylistShareLink, creatorPlaylistShareData, collectionPlaylistShareData, playlistStoryColors, playlistArtworkFiles, playlistShareMetrics } from '../../src/lib/playlist-share.ts';

const tracks = Array.from({ length: 6 }, (_, n) => ({ id: `song-${n}`, title: `Song ${n}`, artwork: `cover-${n}.jpg`, color: '#846553' }));
const artist = { username: 'creator', name: 'Creator', avatar: 'portrait.jpg', tracks,
  creatorPlaylists: [{ id: 'curated & one', name: 'Acoustic favourites', trackIds: ['song-4', 'deleted-song', 'song-2'] }] };

test('creator sharing links open the correct public playlist, including a curated selection', () => {
  assert.equal(creatorPlaylistShareLink('creator'), 'https://coverlane.app/artist/creator/?view=songs');
  const url = new URL(creatorPlaylistShareLink('creator & /', 'curated & one'));
  assert.equal(url.searchParams.get('playlist'), 'curated & one');
  assert.equal(url.pathname, '/artist/creator%20%26%20%2F/');
  assert.throws(() => creatorPlaylistShareLink(' '));
});
test('a curated card keeps saved track order and does not silently share a different playlist', () => {
  const data = creatorPlaylistShareData(artist, 'curated & one');
  assert.equal(data.title, 'Acoustic favourites');
  assert.equal(data.cover, 'cover-4.jpg');
  assert.deepEqual(data.tracks.map(t => t.id), ['song-4', 'song-2']);
  assert.equal(creatorPlaylistShareData(artist, 'removed'), undefined);
  assert.equal(creatorPlaylistShareData(artist).tracks.length, 4);
});
test('personal cards retain edited covers, titles and each song’s actual creator', () => {
  const photo = 'https://example.invalid/signed-cover?token=private';
  const data = collectionPlaylistShareData({ name: 'My playlist', coverImage: photo }, { tracks: [
    { ...tracks[1], creatorUsername: 'creator' }, { ...tracks[1], creatorUsername: 'another' },
  ] }, [artist, { username: 'another', name: 'Another Artist' }], 'Matthew');
  assert.equal(data.cover, photo);
  assert.equal(data.owner, 'Matthew');
  assert.deepEqual(data.tracks.map(t => t.artist), ['Creator', 'Another Artist']);
  assert.equal(new Set(data.tracks.map(t => t.id)).size, 2);
  assert.deepEqual(playlistArtworkFiles(data, 'cover'), [photo]);
  assert.deepEqual(playlistArtworkFiles(data, 'tracks'), [photo, 'cover-1.jpg']);
  assert.ok(!creatorPlaylistShareLink(artist.username).includes('private'));
});
test('owner-only hidden and pending songs never appear in public sharing cards', () => {
  const editing = { ...artist, tracks: [
    { ...tracks[4], publication: { status: 'hidden' } },
    { ...tracks[0], publication: { status: 'pending' } },
    { ...tracks[2], publication: { status: 'published' } },
  ] };
  for (const id of [undefined, 'curated & one']) {
    const card = creatorPlaylistShareData(editing, id);
    assert.deepEqual(card.tracks.map(t => t.id), ['song-2']);
    assert.equal(card.cover, 'cover-2.jpg');
  }
});
test('designed covers and empty playlists export without waiting for nonexistent images', () => {
  const art = { color: '#34547b', symbol: 'moon', title: 'Night songs' };
  const data = collectionPlaylistShareData({ name: 'Empty playlist', coverArt: art }, { tracks: [] }, [], '');
  assert.equal(data.coverArt, art);
  assert.equal(data.owner, 'a Coverlane listener');
  assert.deepEqual(playlistArtworkFiles(data, 'tracks'), []);
});
test('phone preview, controls and safe areas fit; colour fallback cannot break export', () => {
  for (const [w, h, top, bottom] of [[320,568,20,0],[390,844,47,34],[393,852,59,34],[430,932,59,34],[844,390,0,21]]) {
    const m = playlistShareMetrics(w, h, top, bottom);
    assert.ok(m.panelWidth <= w - 16);
    assert.ok(m.previewHeight + Math.max(bottom, 16) + 188 <= h - top);
    assert.ok(m.trackWidth <= m.previewHeight);
    assert.ok(Math.abs(m.coverWidth / m.previewHeight - 9 / 16) < .0001);
  }
  assert.deepEqual(playlistStoryColors('gradient', 'bad'), ['#494949', '#111111']);
  assert.deepEqual(playlistStoryColors('colour', '#846553'), ['#846553', '#846553']);
});
