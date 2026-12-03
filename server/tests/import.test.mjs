import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Store } from '../store.mjs';
import { Importer } from '../importer.mjs';
import { createApp } from '../app.mjs';
import { assertMediaUrl, comparePopularity, normalizeLikeCount, normalizeMedia, parseProfile, shortcodeToId } from '../domain.mjs';

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return new Store(dir);
}

test('accepts the supplied Instagram profile and strips tracking parameters', () => {
  assert.equal(parseProfile('https://www.instagram.com/_aaibelll__?knvt=MWptbGFxOXhqZ3hmeg=='), '_aaibelll__');
  assert.equal(parseProfile('@Creator.Name'), 'creator.name');
  assert.equal(parseProfile('instagram.com/creator/reels/'), 'creator');
  for (const value of ['https://instagram.com.evil.test/artist', 'https://instagram.com@localhost/artist', 'http://instagram.com/artist', 'https://instagram.com/reel/ABC123/', 'https://127.0.0.1/artist', '../file', 'a?x=y', '']) assert.throws(() => parseProfile(value));
  assert.equal(shortcodeToId('DgO0XXsujpy'), '4039396220210920050');
});

test('only downloads Instagram CDN media and verifies the requested creator and Reel', () => {
  assert.equal(assertMediaUrl('https://video.fna.fbcdn.net/a.mp4'), 'https://video.fna.fbcdn.net/a.mp4');
  for (const url of ['http://localhost/file', 'https://fbcdn.net.attacker.test/a', 'https://video.fna.fbcdn.net:1234/a', 'file:///etc/passwd']) assert.throws(() => assertMediaUrl(url));
  const item = { code: 'ABC123', user: { username: 'creator', full_name: 'Creator', is_private: false }, video_versions: [{ url: 'https://video.fna.fbcdn.net/a.mp4' }], caption: { text: 'Collecting followers\nThe song\n#music' } };
  assert.equal(normalizeMedia(item, 'creator', 'ABC123').title, 'The song');
  assert.throws(() => normalizeMedia(item, 'someone_else', 'ABC123'));
  assert.throws(() => normalizeMedia(item, 'creator', 'DEF456'));
  assert.throws(() => normalizeMedia({ ...item, user: { ...item.user, is_private: true } }, 'creator', 'ABC123'));
});

test('likes use exact Instagram counts; hidden counts rank after zero and ties remain stable', () => {
  assert.equal(normalizeLikeCount(390854), 390854);
  for (const value of [undefined, null, -1, '390K', NaN, 1.5]) assert.equal(normalizeLikeCount(value), null);
  assert.equal(normalizeLikeCount(100, true), null);
  const tracks = [{ id: 'hidden', likeCount: null }, { id: 'zero', likeCount: 0 }, { id: 'older', likeCount: 20, publishedAt: '2025-01-01' }, { id: 'newer', likeCount: 20, publishedAt: '2026-01-01' }, { id: 'top', likeCount: 90 }];
  assert.deepEqual(tracks.sort(comparePopularity).map(t => t.id), ['top', 'newer', 'older', 'zero', 'hidden']);
});

test('refresh updates likes and ranking without downloading existing audio again', async t => {
  const store = fixture(t);
  const playlist = store.ensurePlaylist('creator');
  playlist.tracks = [{ id: 'track01', audio: 'one.m4a', likeCount: 3 }, { id: 'track02', audio: 'two.m4a', likeCount: 1 }];
  for (const track of playlist.tracks) writeFileSync(path.join(store.mediaDirectory, track.audio), 'saved-audio');
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, browserFactory: () => ({
    discover: async () => ({ codes: ['track01', 'track02'], complete: true, likeCounts: { track01: 4, track02: 150 } }),
    media: async () => { assert.fail('Counts were available in the profile listing'); }, close: async () => {},
  }), extract: async () => { assert.fail('Saved audio must not be downloaded again'); } });
  const job = importer.start('creator');
  await importer.completion;
  assert.equal(job.status, 'complete');
  assert.equal(job.existing, 2);
  const saved = new Store(store.directory).playlist('creator').tracks;
  assert.deepEqual(saved.map(t => [t.id, t.likeCount]), [['track02', 150], ['track01', 4]]);
  assert.ok(saved.every(t => t.likesCheckedAt));
});

test('refresh keeps a video-derived poster instead of restoring the Instagram grid thumbnail', async t => {
  const store = fixture(t);
  const track = { id: 'track01', audio: 'one.m4a', video: 'one.mp4', artwork: 'one-poster-v1.jpg', artworkSource: 'video-frame-v1' };
  store.ensurePlaylist('creator').tracks = [track];
  for (const file of [track.audio, track.video, track.artwork]) writeFileSync(path.join(store.mediaDirectory, file), 'existing media');
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('A catalog refresh must not download the grid thumbnail.'); });
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, browserFactory: () => ({
    discover: async () => ({ codes: [track.id], complete: true, likeCounts: { track01: 2 }, artwork: { track01: 'https://video.fna.fbcdn.net/sideways.jpg' } }),
    media: async () => { assert.fail('Already imported'); }, close: async () => {},
  }) });
  importer.start('creator'); await importer.completion;
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(track.artwork, 'one-poster-v1.jpg');
  assert.equal(track.artworkSource, 'video-frame-v1');
});

test('a failed Reel does not lose successful imports, and a retry skips saved audio', async t => {
  const store = fixture(t);
  let downloads = 0;
  let fail = true;
  let closed = 0;
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3,
    browserFactory: () => ({
      discover: async () => ({ codes: ['track01', 'track02'], name: 'Creator', complete: true }),
      media: async (username, code) => { if (code === 'track02' && fail) throw new Error('Reel unavailable'); return { code, title: code, likeCount: 10000, artist: { username, name: 'Creator' } }; },
      close: async () => { closed++; },
    }),
    extract: async media => {
      downloads++;
      const audio = `${media.code}.m4a`;
      writeFileSync(path.join(store.mediaDirectory, audio), 'audio-test');
      return { id: media.code, audio, title: media.title, duration: 30, publishedAt: '2026-01-01' };
    },
  });
  const first = importer.start('creator');
  assert.equal(importer.start('creator').id, first.id);
  assert.throws(() => importer.start('another_creator'), /Another profile/);
  await importer.completion;
  assert.equal(first.status, 'partial');
  assert.equal(first.failed.length, 1);
  assert.equal(store.playlist('creator').tracks.length, 1);
  fail = false;
  const retry = importer.start('creator');
  await importer.completion;
  assert.equal(retry.status, 'complete');
  assert.equal(retry.existing, 1);
  assert.equal(retry.imported, 1);
  assert.equal(downloads, 2);
  assert.equal(closed, 2);
  assert.equal(new Store(store.directory).playlist('creator').tracks.length, 2);
});

test('recovering a missing audio file preserves the creator publication decision', async t => {
  const store = fixture(t);
  const publication = { status: 'hidden', kind: 'likely_song', reviewedAt: '2026-11-29', reviewedBy: 'creator' };
  store.ensurePlaylist('creator').tracks = [{ id: 'track01', audio: 'missing.m4a', title: 'Song cover', publication }];
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3,
    browserFactory: () => ({
      discover: async () => ({ codes: ['track01'], complete: true, likeCounts: { track01: 10000 } }),
      media: async () => ({ code: 'track01', title: 'Song cover', artist: { name: 'Creator' } }),
      close: async () => {},
    }),
    extract: async () => ({ id: 'track01', audio: 'recovered.m4a', title: 'Song cover', duration: 30 }),
  });
  importer.start('creator'); await importer.completion;
  assert.deepEqual(store.playlist('creator').tracks[0].publication, publication);
  assert.equal(store.publicPlaylist('creator').tracks.length, 0);
});

test('cancelling discovery closes its browser session and preserves existing playlists', async t => {
  const store = fixture(t);
  store.ensurePlaylist('previous');
  let closed = false;
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3,
    browserFactory: (_, signal) => ({
      discover: () => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })),
      close: async () => { closed = true; },
    }),
  });
  const job = importer.start('creator');
  importer.cancel(job.id);
  await importer.completion;
  assert.equal(job.status, 'cancelled');
  assert.equal(closed, true);
  assert.ok(store.playlist('previous'));
});

test('low disk space pauses before download, preserves the catalog, and resumes without a browser challenge', async t => {
  const store = fixture(t);
  let available = 100 * 1024 ** 2, downloads = 0;
  const importer = new Importer(store, {
    availableBytes: () => available,
    requestIntervalMs: 0,
    browserFactory: () => ({
      discover: async () => ({ codes: ['song'], complete: true, likeCounts: { song: 2000 } }),
      media: async () => ({ code: 'song', title: 'A cover', artist: { name: 'Artist' } }),
      close: async () => {},
    }),
    extract: async () => { downloads++; return { id: 'song', title: 'A cover', audio: 'song.m4a', duration: 30 }; },
  });
  const paused = importer.start('artist'); await importer.completion;
  assert.equal(paused.needsStorage, true);
  assert.equal(paused.needsBrowserAttention, false);
  assert.equal(downloads, 0);
  assert.equal(new Store(store.directory).playlist('artist').tracks.length, 0);
  available = 2 * 1024 ** 3;
  const resumed = importer.start('artist'); await importer.completion;
  assert.equal(resumed.status, 'complete');
  assert.equal(downloads, 1);
  assert.equal(new Store(store.directory).playlist('artist').tracks[0].id, 'song');
});

test('an interrupted import is recoverable after a service restart', t => {
  const store = fixture(t);
  store.data.jobs.test = { status: 'importing', imported: 2 };
  store.save();
  const reopened = new Store(store.directory);
  assert.equal(reopened.data.jobs.test.status, 'interrupted');
  assert.equal(reopened.data.jobs.test.imported, 2);
});

test('library requires pairing; media supports byte ranges for mobile seeking', async t => {
  const store = fixture(t);
  const bytes = Buffer.from('0123456789abcdef');
  writeFileSync(path.join(store.mediaDirectory, 'test.m4a'), bytes);
  store.ensurePlaylist('artist').tracks = [{ id: 'media', duration:30, likeCount: 10000, audio: 'test.m4a' }];
  const server = createApp(store, { start: () => ({ id: 'test' }) }, 'test-token', { adminToken: 'admin-only' }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${url}/api/library`)).status, 401);
  assert.equal((await fetch(`${url}/media/test.m4a`)).status, 401);
  const media = await fetch(`${url}/media/test.m4a?token=test-token`, { headers: { Range: 'bytes=3-7' } });
  assert.equal(media.status, 206);
  assert.equal(media.headers.get('content-range'), 'bytes 3-7/16');
  assert.equal(await media.text(), '34567');
  assert.equal((await fetch(`${url}/media/test.m4a?token=test-token`, { headers: { Range: 'bytes=99-100' } })).status, 416);
  const invalid = await fetch(`${url}/api/imports`, { method: 'POST', headers: { Authorization: 'Bearer admin-only', 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: 'https://127.0.0.1/private' }) });
  assert.equal(invalid.status, 400);
});

test('monthly listeners count unique installations in a rolling 30 day window and survive restart', t => {
  const store = fixture(t);
  store.ensurePlaylist('artist');
  const now = Date.now();
  store.recordListener('artist', 'listener-one', now - 31 * 86400000);
  assert.equal(store.monthlyListeners('artist', now), 0);
  store.recordListener('artist', 'listener-two', now - 5 * 86400000);
  store.recordListener('artist', 'listener-two', now);
  store.recordListener('artist', 'listener-three', now);
  assert.equal(store.monthlyListeners('artist', now), 2);
  assert.equal(store.monthlyListeners('different-artist', now), 0);
  assert.equal(new Store(store.directory).monthlyListeners('artist', now), 2);
  assert.equal(store.monthlyListeners('artist', now + 30 * 86400000), 0);
});

test('listen endpoint rejects invalid or unknown tracks and deduplicates valid listeners', async t => {
  const store = fixture(t);
  store.ensurePlaylist('artist').tracks = [{ id: 'track-one', duration:30, likeCount: 10000 }];
  const app = createApp(store, {}, 'test-token');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.on('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = body => fetch(`${base}/api/listens`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' }, body: JSON.stringify(body) });
  assert.equal((await send({ username: '__proto__', trackId: 'track-one', listenerId: 'listener-one' })).status, 404);
  assert.equal((await send({ username: 'artist', trackId: 'missing', listenerId: 'listener-one' })).status, 404);
  assert.equal((await send({ username: 'artist', trackId: 'track-one', listenerId: '__proto__' })).status, 400);
  for (let i = 0; i < 2; i++) assert.deepEqual(await (await send({ username: 'artist', trackId: 'track-one', listenerId: 'listener-one' })).json(), { monthlyListeners: 1 });
});
