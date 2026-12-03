import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { download } from '../media.mjs';

test('a temporary CDN connection failure retries without leaving a partial file', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-retry-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++requests === 1) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
    return new Response('complete media');
  });
  const output = path.join(dir, 'video.mp4');
  await download('https://video.cdninstagram.com/test.mp4', output);
  assert.equal(readFileSync(output, 'utf8'), 'complete media');
  assert.equal(requests, 2);
});

for (const advertised of [true, false]) test(`cover-sized media ranges reassemble exact bytes with bounded concurrency (advertised: ${advertised})`, async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-ranges-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 13);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 17 + Math.floor(i / 1000)) % 256;
  let active = 0, maximum = 0; const requested = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const range = options.headers?.Range;
    if (!range) return new Response(new Uint8Array([0]), { headers: { 'content-length': String(bytes.length), ...(advertised ? { 'accept-ranges': 'bytes' } : {}) } });
    const [, a, b] = range.match(/bytes=(\d+)-(\d+)/); const start = Number(a), end = Number(b);
    requested.push([start, end]); active++; maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 10)); active--;
    return new Response(bytes.subarray(start, end + 1), { status: 206, headers: { 'content-range': `bytes ${start}-${end}/${bytes.length}` } });
  });
  const output = path.join(dir, 'video.mp4');
  await download('https://video.cdninstagram.com/test.mp4', output);
  assert.deepEqual(readFileSync(output), bytes); assert.equal(maximum, 4); assert.equal(requested.length, advertised ? 5 : 6);
});

test('a CDN that ignores the range probe streams its full body without corruption', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-ranges-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bytes = Buffer.alloc(8 * 1024 * 1024 + 1, 117); let requests = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requests++;
    if (requests === 2) assert.equal(options.headers.Range, 'bytes=0-0');
    return new Response(bytes, { headers: { 'content-length': String(bytes.length) } });
  });
  const output = path.join(dir, 'video.mp4');
  await download('https://video.cdninstagram.com/test.mp4', output);
  assert.deepEqual(readFileSync(output), bytes); assert.equal(requests, 2);
});

test('truncated range removes the partial file and never produces playable corrupt media', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-ranges-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const total = 8 * 1024 * 1024;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const range = options.headers?.Range;
    if (!range) return new Response(new Uint8Array([0]), { headers: { 'content-length': String(total), 'accept-ranges': 'bytes' } });
    const [, start, end] = range.match(/bytes=(\d+)-(\d+)/);
    return new Response(new Uint8Array(10), { status: 206, headers: { 'content-range': `bytes ${start}-${end}/${total}` } });
  });
  const output = path.join(dir, 'video.mp4');
  await assert.rejects(download('https://video.cdninstagram.com/test.mp4', output), /incomplete|aborted/);
  assert.equal(existsSync(output), false);
});
