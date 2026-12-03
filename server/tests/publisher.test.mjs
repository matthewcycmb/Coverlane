import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { publishCatalog } from '../../scripts/publish-catalog.mjs';

test('failed publishing waits for active uploads and preserves their checkpoints for the retry', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-publisher-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'private')); mkdirSync(path.join(dir, 'media'));
  writeFileSync(path.join(dir, 'private/songify-supabase-keys.json'), JSON.stringify([{ name: 'service_role', api_key: 'test-fixture' }]));
  writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ playlists: { a: { username: 'a', tracks: [{ audio: 'a.m4a', video: 'a.mp4', artwork: 'a.jpg' }] } } }));
  for (const file of ['a.m4a', 'a.mp4', 'a.jpg']) writeFileSync(path.join(dir, 'media', file), file);
  let failing = true, active = 0, maximum = 0, imports = 0;
  let bothStarted;
  const uploadsStarted = new Promise(resolve => { bothStarted = resolve; });
  const uploaded = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/sf_deleted_creators?')) return Response.json([]);
    if (url.endsWith('/rpc/sf_api')) { imports++; return Response.json({ ok: true }); }
    const file = url.split('/').at(-1); uploaded.push(file); active++; maximum = Math.max(maximum, active);
    if (active === 2) bothStarted();
    try {
      // Synchronize the failure with the second upload, rather than assuming
      // filesystem reads always finish within five milliseconds on a busy Mac.
      if (failing) await uploadsStarted;
      if (file === 'a.m4a' && failing) return Response.json({ error: 'Upload rejected' }, { status: 400 });
      await delay(20); return Response.json({ Key: file });
    } finally { active--; }
  });
  await assert.rejects(publishCatalog(dir), /400/);
  assert.equal(active, 0); assert.equal(maximum, 2); assert.equal(imports, 0);
  const checkpoint = JSON.parse(readFileSync(path.join(dir, 'private/publish-state.json')));
  assert.ok(checkpoint.files['a.mp4']); assert.equal(checkpoint.files['a.m4a'], undefined);
  assert.equal(checkpoint.files['a.jpg'], undefined);
  failing = false; await publishCatalog(dir);
  assert.deepEqual(uploaded.slice(0, 2).sort(), ['a.m4a', 'a.mp4']);
  assert.deepEqual(uploaded.slice(2).sort(), ['a.jpg', 'a.m4a']);
  assert.equal(imports, 1);
  assert.equal(Object.keys(JSON.parse(readFileSync(path.join(dir, 'private/publish-state.json'))).files).length, 3);
});

test('publishing recovers dropped connections without losing files or importing before uploads finish', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'coverlane-publisher-recovery-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'private')); mkdirSync(path.join(dir, 'media'));
  writeFileSync(path.join(dir, 'private/songify-supabase-keys.json'), JSON.stringify([{ name: 'service_role', api_key: 'test-fixture' }]));
  writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ playlists: { a: { username: 'a', tracks: [{ audio: 'a.m4a', video: 'a.mp4' }] } } }));
  for (const file of ['a.m4a', 'a.mp4']) writeFileSync(path.join(dir, 'media', file), file);
  const attempts = new Map(), completed = new Set(); let imports = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/sf_deleted_creators?')) return Response.json([]);
    if (url.endsWith('/rpc/sf_api')) {
      assert.equal(completed.size, 2, 'Catalog must wait for every playable media file');
      imports++; return Response.json({ ok: true });
    }
    const file = url.split('/').at(-1), count = (attempts.get(file) || 0) + 1;
    attempts.set(file, count);
    if (file === 'a.m4a' && count === 1) throw new TypeError('fetch failed', { cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }) });
    assert.equal(Buffer.from(options.body).toString(), file, 'Retries must resend the complete original file');
    completed.add(file); return Response.json({ Key: file });
  });
  await publishCatalog(dir);
  assert.equal(attempts.get('a.m4a'), 2); assert.equal(attempts.get('a.mp4'), 1); assert.equal(imports, 1);
  const checkpoint = JSON.parse(readFileSync(path.join(dir, 'private/publish-state.json')));
  assert.deepEqual(Object.keys(checkpoint.files).sort(), ['a.m4a', 'a.mp4']);
});

test('persistent publisher connection failures stop after a bounded number of attempts', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'coverlane-publisher-outage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'private'));
  writeFileSync(path.join(dir, 'private/songify-supabase-keys.json'), JSON.stringify([{ name: 'service_role', api_key: 'test-fixture' }]));
  writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ playlists: { a: { username: 'a', tracks: [] } } }));
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () => { attempts++; throw new TypeError('fetch failed'); });
  await assert.rejects(publishCatalog(dir), /fetch failed/);
  assert.equal(attempts, 3);
});

test('publishing keeps verified archived video references but rejects unexplained missing files', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'songify-archived-publisher-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'private')); mkdirSync(path.join(dir, 'media'));
  writeFileSync(path.join(dir, 'private/songify-supabase-keys.json'), JSON.stringify([{ name: 'service_role', api_key: 'test-fixture' }]));
  writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ playlists: { a: { username: 'a', tracks: [{ video: 'a.mp4' }] } } }));
  writeFileSync(path.join(dir, 'private/publish-state.json'), JSON.stringify({ files: { 'a.mp4': '10:123' } }));
  let imports = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/sf_deleted_creators?')) return Response.json([]);
    if (url.endsWith('/rpc/sf_api')) { imports++; return Response.json({ ok: true }); }
    throw new Error('Archived files must not be uploaded again.');
  });
  await assert.rejects(publishCatalog(dir), { code: 'ENOENT' }); assert.equal(imports, 0);
  writeFileSync(path.join(dir, 'private/media-archive.json'), JSON.stringify({ files: { 'a.mp4': '10:123' } }));
  await publishCatalog(dir); assert.equal(imports, 1);
});
