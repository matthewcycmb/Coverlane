import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, statSync, renameSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CloudMedia, archiveUploadedVideos, archiveUploadedMedia, archivedSignature } from '../cloud-media.mjs';
import { Importer } from '../importer.mjs';
import { Store } from '../store.mjs';
import { createApp } from '../app.mjs';

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-archive-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'private')); mkdirSync(path.join(dir, 'media'));
  writeFileSync(path.join(dir, 'private/songify-supabase-keys.json'), JSON.stringify([{ name: 'service_role', api_key: 'private-test-key' }]));
  const file = path.join(dir, 'media', 'creator-reel.mp4'); writeFileSync(file, 'video-bytes');
  const info = statSync(file); const signature = `${info.size}:${info.mtimeMs}`;
  writeFileSync(path.join(dir, 'private/publish-state.json'), JSON.stringify({ files: { 'creator-reel.mp4': signature } }));
  const profiles = [{ username: 'creator', tracks: [{ id: 'reel', video: 'creator-reel.mp4', duration: 30, likeCount: 1000, publication: { status: 'published' } }] }];
  return { dir, file, signature, profiles };
}

test('cached archive lookup observes replacement and removal even when the file size and modified time match', t => {
  const { dir } = fixture(t);
  const file = path.join(dir, 'private/media-archive.json');
  writeFileSync(file, JSON.stringify({ files: { 'old.m4a': '10:100' } }));
  const cloud = new CloudMedia(dir);
  assert.equal(cloud.has('old.m4a'), true);
  assert.equal(cloud.has('new.m4a'), false);
  const info = statSync(file);
  writeFileSync(file + '.tmp', JSON.stringify({ files: { 'new.m4a': '10:200' } }));
  utimesSync(file + '.tmp', info.atime, info.mtime);
  renameSync(file + '.tmp', file);
  assert.equal(cloud.has('old.m4a'), false);
  assert.equal(archivedSignature(dir, 'new.m4a'), '10:200');
  rmSync(file);
  assert.equal(cloud.has('new.m4a'), false);
});

test('only a published video with a matching uploaded checkpoint and remote size is reclaimed and recoverable', async t => {
  const { dir, file, profiles, signature } = fixture(t);
  let status = 'hidden', size = 2;
  const cloud = new CloudMedia(dir, { fetcher: async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer private-test-key');
    if (url.endsWith('/sf_api')) return Response.json([{ ...profiles[0], tracks: [{ ...profiles[0].tracks[0], publication: { status } }] }]);
    if (options.method === 'HEAD') return new Response(null, { headers: { 'content-length': String(size) } });
    return new Response('video-bytes');
  } });
  const options = { cloud, targetFreeBytes: 1, freeBytes: async () => existsSync(file) ? 0 : 1 };
  assert.deepEqual(await archiveUploadedVideos(dir, options), { files: 0, bytes: 0 });
  status = 'published';
  writeFileSync(path.join(dir, 'private/publish-state.json'), JSON.stringify({ files: { 'creator-reel.mp4': 'wrong-checkpoint' } }));
  assert.deepEqual(await archiveUploadedVideos(dir, options), { files: 0, bytes: 0 });
  writeFileSync(path.join(dir, 'private/publish-state.json'), JSON.stringify({ files: { 'creator-reel.mp4': signature } }));
  await assert.rejects(archiveUploadedVideos(dir, options), /could not be verified/);
  assert.ok(existsSync(file)); assert.equal(archivedSignature(dir, 'creator-reel.mp4'), undefined);
  size = 11; assert.deepEqual(await archiveUploadedVideos(dir, options), { files: 1, bytes: 11 });
  assert.ok(!existsSync(file)); assert.equal(archivedSignature(dir, 'creator-reel.mp4'), signature);
  await cloud.local('creator-reel.mp4'); assert.equal(readFileSync(file, 'utf8'), 'video-bytes');
  const info = statSync(file); assert.ok(Math.abs(info.mtimeMs - Number(signature.split(':')[1])) < 1);
});

test('a truncated hosted video cannot replace the archived copy', async t => {
  const { dir, file, signature } = fixture(t);
  writeFileSync(path.join(dir, 'private/media-archive.json'), JSON.stringify({ files: { 'creator-reel.mp4': signature } })); rmSync(file);
  const cloud = new CloudMedia(dir, { fetcher: async () => new Response('short') });
  await assert.rejects(cloud.local('creator-reel.mp4'), /incomplete/);
  assert.ok(!existsSync(file)); assert.ok(!existsSync(file + '.restoring.tmp'));
});

test('verified audio cache can be reclaimed, streamed with ranges, and reimported without downloading it again', async t => {
  const { dir } = fixture(t);
  const audio = 'creator-reel.m4a', local = path.join(dir, 'media', audio);
  writeFileSync(local, 'audio-bytes'); const info = statSync(local);
  const signature = `${info.size}:${info.mtimeMs}`;
  writeFileSync(path.join(dir, 'private/publish-state.json'), JSON.stringify({ files: { [audio]: signature } }));
  const store = new Store(dir), p = store.ensurePlaylist('creator');
  p.tracks = [{ id: 'reel', audio, duration: 30, likeCount: 1500, publication: { status: 'published' } }]; store.save();
  const cloud = new CloudMedia(dir, { fetcher: async (url, options) => {
    if (url.endsWith('/sf_api')) return Response.json([p]);
    if (options.method === 'HEAD') return new Response(null, { headers: { 'content-length': '11' } });
    assert.equal(options.headers.Range, 'bytes=0-4');
    return new Response('audio', { status: 206, headers: { 'content-range': 'bytes 0-4/11', 'content-length': '5', 'content-type': 'audio/mp4' } });
  } });
  assert.deepEqual(await archiveUploadedMedia(dir, { cloud, targetFreeBytes: 1, freeBytes: async () => existsSync(local) ? 0 : 1 }), { files: 1, bytes: 11 });
  assert.equal(cloud.has(audio), true); assert.equal(existsSync(local), false);
  const server = createApp(store, {}, 'listener', { cloudMedia: cloud, adminToken: 'admin' }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve)); t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/media/${audio}`;
  assert.equal((await fetch(url)).status, 401);
  const response = await fetch(url, { headers: { Authorization: 'Bearer listener', Range: 'bytes=0-4' } });
  assert.equal(response.status, 206); assert.equal(await response.text(), 'audio');
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, requestIntervalMs: 0, browserFactory: () => ({
    discover: async (_username, _progress, { savedCodes }) => { assert.deepEqual(savedCodes, ['reel']); return { codes: ['reel'], likeCounts: { reel: 1700 }, complete: true }; },
    media: async () => assert.fail('Archived audio must not be extracted again'), close: async () => {},
  }), extract: async () => assert.fail('Archived audio must not be extracted again') });
  const job = importer.start('creator'); await importer.completion;
  assert.equal(job.status, 'complete'); assert.equal(job.existing, 1); assert.equal(p.tracks[0].likeCount, 1700);
  p.tracks[0].publication.status = 'hidden'; store.save();
  assert.equal((await fetch(url, { headers: { Authorization: 'Bearer listener' } })).status, 404);
});

test('archived media retains authorization and byte-range playback without exposing storage credentials', async t => {
  const { dir, file, signature, profiles } = fixture(t);
  writeFileSync(path.join(dir, 'private/media-archive.json'), JSON.stringify({ files: { 'creator-reel.mp4': signature } })); rmSync(file);
  const store = new Store(dir); const p = store.ensurePlaylist('creator'); p.tracks = profiles[0].tracks; store.save();
  let calls = 0;
  const cloud = new CloudMedia(dir, { fetcher: async (_url, options) => {
    calls++; assert.equal(options.headers.Range, 'bytes=0-4');
    return new Response('video', { status: 206, headers: { 'content-range': 'bytes 0-4/11', 'content-length': '5', 'content-type': 'video/mp4' } });
  } });
  const server = createApp(store, {}, 'listener', { cloudMedia: cloud, adminToken: 'admin' }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve)); t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/media/creator-reel.mp4`;
  assert.equal((await fetch(url)).status, 401); assert.equal(calls, 0);
  const headers = { Authorization: 'Bearer listener', Range: 'bytes=0-4' };
  const response = await fetch(url, { headers });
  assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), 'bytes 0-4/11');
  assert.equal(await response.text(), 'video'); assert.ok(!JSON.stringify([...response.headers]).includes('private-test-key'));
  p.tracks[0].publication.status = 'hidden'; store.save();
  assert.equal((await fetch(url, { headers })).status, 404); assert.equal(calls, 1);
});
