import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { normalizeTikTokMedia, parseImportProfile, assertMediaUrl } from '../domain.mjs';
import { Importer } from '../importer.mjs';
import { Store } from '../store.mjs';
import vm from 'node:vm';
import { readTikTokProfile } from '../tiktok.mjs';

test('TikTok reports Chrome access and rate-limit pages immediately instead of waiting for a profile', () => {
  for (const status of [403, 429]) {
    const response = vm.runInNewContext(`(${readTikTokProfile.toString()})('creator')`, {
      location: { protocol: 'chrome-error:', hostname: 'chromewebdata', pathname: '/' },
      document: { querySelector: () => ({ innerText: `HTTP ERROR ${status}` }) },
    });
    assert.equal(response.stop, true);
    assert.match(response.error, status === 403 ? /denied browser access/ : /limiting requests/);
    assert.match(response.error, /Saved tracks are retained/);
  }
});
const post = { id: '7658625700773072145', desc: 'Example DJ remix #music', createTime: 1700000000, author: { uniqueId: 'creator', nickname: 'Creator' }, stats: { diggCount: 1250, playCount: 900000 }, video: { duration: 35, playAddr: 'https://v16-webapp-prime.tiktok.com/video/example' } };
test('TikTok profile parsing cannot redirect to a different host or a single video', () => {
  assert.deepEqual(parseImportProfile('https://www.tiktok.com/@creator?_t=share'), { username: 'creator', source: 'tiktok' });
  assert.deepEqual(parseImportProfile('https://www.instagram.com/creator/reels/'), { username: 'creator', source: 'instagram' });
  for (const input of ['https://www.tiktok.com/@creator/video/123', 'https://www.tiktok.com.evil.test/@creator', 'https://www.tiktok.com:444/@creator', 'https://evil@www.tiktok.com/@creator']) assert.throws(() => parseImportProfile(input));
});
test('TikTok normalization verifies author, privacy, media host and actual likes, not views', () => {
  const media = normalizeTikTokMedia(post, 'creator');
  assert.equal(media.likeCount, 1250); assert.equal(media.title, 'Example DJ remix');
  assert.equal(media.sourceUrl, 'https://www.tiktok.com/@creator/video/7658625700773072145');
  assert.throws(() => normalizeTikTokMedia(post, 'other'));
  assert.throws(() => normalizeTikTokMedia({ ...post, privateItem: true }, 'creator'));
  assert.throws(() => normalizeTikTokMedia({ ...post, video: { ...post.video, playAddr: 'https://localhost/video' } }, 'creator'));
  assert.equal(normalizeTikTokMedia({ ...post, stats: { playCount: 900000 } }, 'creator').likeCount, null);
  for (const url of ['https://tiktokcdn.com.evil.test/video', 'http://v16.tiktok.com/video', 'https://127.0.0.1/video']) assert.throws(() => assertMediaUrl(url));
});
test('TikTok imports apply the same 1K policy and retain platform identity on refresh', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'coverlane-tiktok-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir), sources = [], extracted = [];
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, requestIntervalMs: 0, browserFactory: (_id, _signal, source) => {
    sources.push(source); return { discover: async () => ({ codes: ['low', 'high', 'edge'], likeCounts: { low: 999, high: 9000, edge: 1000 }, complete: true }), media: async (username, code) => ({ code, title: code, artist: { username, name: username } }), close: async () => {} };
  }, extract: async m => { extracted.push(m.code); return { id: m.code, title: m.title, duration:30 }; } });
  importer.start('creator', { source: 'tiktok' }); await importer.completion;
  assert.deepEqual(extracted.sort(), ['edge', 'high']);
  assert.deepEqual(store.playlist('creator').tracks.map(t => t.id), ['high', 'edge']);
  importer.start('creator', { incremental: true }); await importer.completion;
  assert.deepEqual(sources, ['tiktok', 'tiktok']);
  assert.throws(() => importer.start('creator', { source: 'instagram' }), /another source/);
});
