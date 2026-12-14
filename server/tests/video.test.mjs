import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { extractTrack, retainVideo, run, saveVideoPoster } from '../media.mjs';
import { Store } from '../store.mjs';
import { createApp } from '../app.mjs';
import { videoContainerInfo } from '../video-container.mjs';

test('the loading poster has the video orientation even when Instagram supplies a sideways thumbnail', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-orientation-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source.mp4');
  const thumbnail = path.join(directory, 'instagram.jpg');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=160x96:r=24:d=1,drawbox=x=80:y=0:w=80:h=96:c=blue:t=fill', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=1', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', source]);
  await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vf', 'transpose=1', '-frames:v', '1', thumbnail]);
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(String(url).endsWith('.jpg') ? thumbnail : source)));
  const track = await extractTrack({ artist: { username: 'creator' }, code: 'orientation', title: 'Song', videoUrl: 'https://video.fna.fbcdn.net/source.mp4', artworkUrl: 'https://video.fna.fbcdn.net/cover.jpg' }, directory);
  // Test the actual imported artwork consumed by SongCover, not a transform
  // helper in isolation. Left/right blocks must not become top/bottom blocks
  // when a video is temporarily replaced by its poster on resume/next.
  const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(directory, track.artwork), '-vf', 'format=rgb24,scale=2:2:flags=neighbor', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
  for (const offset of [0, 6]) assert.ok(rgb[offset] > rgb[offset + 2] + 100, 'left side must stay red');
  for (const offset of [3, 9]) assert.ok(rgb[offset + 2] > rgb[offset] + 100, 'right side must stay blue');
});

test('Reel covers retain video, strip audio, and support authenticated streaming ranges', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-video-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const store = new Store(directory);
  const source = path.join(directory, 'source.mp4');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=96x160:r=24:d=1', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=1', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', source]);
  const video = await retainVideo({ artist: { username: 'creator' }, code: 'sample' }, store.mediaDirectory, undefined, source);
  const info = JSON.parse(await run('ffprobe', ['-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', path.join(store.mediaDirectory, video)]));
  assert.equal(info.streams.length, 1);
  assert.equal(info.streams[0].codec_type, 'video');
  assert.ok(Number(info.format.duration) > 0.9);
  assert.ok(statSync(source).size > 0, 'caller still owns the source file');
  store.ensurePlaylist('creator').tracks = [{ id: 'sample', duration: 30, likeCount: 10000, video }];
  const server = createApp(store, {}, 'test-pairing-token').listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/media/${video}`)).status, 401);
  const response = await fetch(`${base}/media/${video}`, { headers: { Authorization: 'Bearer test-pairing-token', Range: 'bytes=0-99' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-type'), 'video/mp4');
  assert.match(response.headers.get('content-range'), /^bytes 0-99\//);
  assert.equal((await response.arrayBuffer()).byteLength, 100);
});

test('VP9 Reel imports produce native-playable H.264 covers at the original resolution', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-native-video-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source.mp4');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=1', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', source]);
  const file = await retainVideo({ artist: { username: 'creator' }, code: 'vp9' }, directory, undefined, source);
  const { streams, format } = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path.join(directory, file)]));
  assert.equal(streams.length, 1, 'The cover must remain silent');
  assert.equal(streams[0].codec_name, 'h264', 'An MP4 container alone does not make VP9 playable in AVPlayer');
  assert.equal(streams[0].pix_fmt, 'yuv420p');
  assert.deepEqual([streams[0].width, streams[0].height], [640, 360]);
  assert.equal(streams[0].avg_frame_rate, '30/1');
  assert.ok(Number(format.duration) >= 1);
  assert.notEqual(file, 'creator-vp9.mp4', 'Changed encoding needs a new URL so existing cached failures are replaced');
  const bytes = readFileSync(path.join(directory, file));
  assert.deepEqual(videoContainerInfo(bytes.subarray(0, 32768)), { codec_name: 'h264', width: 640, height: 360, avcProfile: 100, compatible: true });
  assert.equal(videoContainerInfo(bytes.subarray(0, 100)), null, 'Truncated metadata must not be classified as compatible');
  assert.ok(bytes.indexOf('moov') < bytes.indexOf('mdat'), 'Playback metadata must precede the video payload');
});

test('compatible H.264 covers retain the original compressed video without quality loss', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-preserve-video-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source.mp4');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=1', '-c:v', 'libx264', source]);
  const file = await retainVideo({ artist: { username: 'creator' }, code: 'h264' }, directory, undefined, source);
  const packets = file => execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_packets', '-show_entries', 'packet=data_hash', '-show_data_hash', 'sha256', '-of', 'json', file], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(packets(path.join(directory, file))), JSON.parse(packets(source)));
});

test('a poster honors source display rotation exactly once, matching the retained video', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-display-rotation-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source.mp4');
  const rotated = path.join(directory, 'rotated.mp4');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=160x96:r=24:d=1', '-c:v', 'libx264', source]);
  await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-c', 'copy', '-metadata:s:v:0', 'rotate=90', rotated]);
  const video = await retainVideo({ artist: { username: 'creator' }, code: 'rotated' }, directory, undefined, rotated);
  const poster = await saveVideoPoster(path.join(directory, video), 'creator-rotated', directory, 1);
  const decode = (file, filter) => execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.5', '-i', file, '-vf', filter, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
  const expected = decode(path.join(directory, video), 'scale=600:600:force_original_aspect_ratio=increase,crop=600:600,format=rgb24,scale=16:16');
  const actual = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(directory, poster), '-vf', 'format=rgb24,scale=16:16', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
  assert.equal(actual.length, expected.length);
  const difference = actual.reduce((sum, value, i) => sum + Math.abs(value - expected[i]), 0) / actual.length;
  assert.ok(difference < 8, `Poster and displayed video must agree; mean channel difference was ${difference}`);
});

test('imported posters preserve HD detail without enlarging low-resolution sources', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-poster-quality-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const [width, height, expected] of [[1080, 1920, 1080], [1440, 1920, 1080], [360, 640, 360]]) {
    const source = path.join(directory, `${width}.mp4`);
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=${width}x${height}:r=24:d=1`, '-c:v', 'libx264', '-preset', 'ultrafast', source]);
    const poster = await saveVideoPoster(source, String(width), directory, 1);
    const { streams: [image] } = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', path.join(directory, poster)]));
    assert.equal(image.width, expected); assert.equal(image.height, expected);
  }
});
