import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Store } from '../store.mjs';
import { Accounts } from '../accounts.mjs';
import { createApp } from '../app.mjs';
import { classifyTrack } from '../classification.mjs';
import { CreatorSync } from '../sync.mjs';
function fixture(t) { const dir = mkdtempSync(path.join(tmpdir(), 'songify-creators-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return new Store(dir); }

test('private invitations expire, are single-use, persist as hashes, and revoke sessions', t => {
  const store = fixture(t); const accounts = new Accounts(store.directory); const now = Date.now();
  const invite = accounts.invite('alice', now);
  assert.ok(!JSON.stringify(accounts.data).includes(invite.code));
  const session = accounts.claim(invite.code, now + 1);
  assert.throws(() => accounts.claim(invite.code, now + 2));
  assert.equal(new Accounts(store.directory).session(session.token, now + 3).username, 'alice');
  assert.equal(accounts.session(session.token, now + 31 * 86400000), null);
  const expired = accounts.invite('bob', now); assert.throws(() => accounts.claim(expired.code, now + 8 * 86400000));
  accounts.revoke('alice'); assert.equal(accounts.session(session.token, now + 5), null);
});

test('creator deletion requires ownership, cancels imports, removes private data, and preserves other creators', async t => {
  const store = fixture(t); const accounts = new Accounts(store.directory);
  for (const username of ['alice', 'bob']) {
    const p = store.ensurePlaylist(username);
    p.avatar = 'shared.jpg';
    p.tracks = [{ id: username, audio: `${username}.m4a`, publication: { status: 'published' } }];
    store.recordListener(username, 'listener-123');
    writeFileSync(path.join(store.mediaDirectory, `${username}.m4a`), 'audio');
  }
  for (const file of ['shared.jpg', 'owner-alice-orphan.jpg', 'owner-bob-orphan.jpg']) writeFileSync(path.join(store.mediaDirectory, file), 'image');
  store.data.jobs['import-alice'] = { username: 'alice' }; store.data.jobs['import-bob'] = { username: 'bob' }; store.save();
  const session = accounts.claim(accounts.invite('alice').code);
  const outstanding = accounts.invite('alice');
  const bob = accounts.claim(accounts.invite('bob').code);
  let cancelled = false; let finish;
  const importer = { active: { id: 'import-alice' }, completion: new Promise(resolve => { finish = resolve; }), cancel(id) { assert.equal(id, 'import-alice'); cancelled = true; setTimeout(() => { writeFileSync(path.join(store.mediaDirectory, 'owner-alice-late.jpg'), 'late import'); finish(); }, 5); } };
  const server = createApp(store, importer, 'listener-key', { accounts, adminToken: 'admin' }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve)); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const remove = (confirmUsername, token) => fetch(`${base}/api/creator/delete`, { method: 'POST', headers: { Authorization: 'Bearer listener-key', 'Content-Type': 'application/json', ...(token ? { 'X-Creator-Session': token } : {}) }, body: JSON.stringify({ confirmUsername }) });
  assert.equal((await remove('alice')).status, 401);
  assert.equal((await remove('alice', bob.token)).status, 400);
  assert.equal((await remove('bob', session.token)).status, 400);
  assert.equal((await remove('alice', session.token)).status, 200);
  assert.ok(cancelled); assert.equal(store.playlist('alice'), undefined);
  assert.equal(store.data.listeners.alice, undefined); assert.equal(store.data.jobs['import-alice'], undefined);
  assert.equal(accounts.session(session.token), null); assert.throws(() => accounts.claim(outstanding.code));
  for (const file of ['alice.m4a', 'owner-alice-orphan.jpg', 'owner-alice-late.jpg']) assert.equal(existsSync(path.join(store.mediaDirectory, file)), false);
  for (const file of ['bob.m4a', 'owner-bob-orphan.jpg', 'shared.jpg']) assert.equal(existsSync(path.join(store.mediaDirectory, file)), true);
  assert.ok(accounts.session(bob.token)); assert.ok(store.playlist('bob'));
  assert.equal(new Store(store.directory).playlist('alice'), undefined);
});

test('Reel publication no longer depends on captions or whether content resembles music', () => {
  for (const title of ['Guitar cover', 'Life lately', 'Tutorial', 'Movie edit', 'Use my discount code']) {
    const previous = { kind: 'uncertain', status: 'pending' };
    assert.equal(classifyTrack({ title, duration: 30, likeCount:1000, publication: previous }).status, 'published');
  }
  assert.equal(classifyTrack({ title: 'New Reel' }, 'review').status, 'pending');
  for (const status of ['hidden', 'deleted', 'pending', 'published']) {
    const decision = { status, reviewedAt: '2026-11-30' };
    assert.equal(classifyTrack({ publication: decision }), decision);
  }
  for (const status of ['hidden', 'deleted']) {
    const decision = { status };
    assert.equal(classifyTrack({ publication: decision }), decision);
  }
});

test('listener credentials cannot import, provision, publish, or read private creator tracks', async t => {
  const store = fixture(t); const accounts = new Accounts(store.directory);
  for (const name of ['alice', 'bob']) {
    store.ensurePlaylist(name).tracks = [{ id: 'public', duration:30, likeCount: 10000, audio: `${name}.m4a`, publication: { status: 'published' } }, { id: 'private', duration:30, likeCount: 10000, audio: `${name}-private.m4a`, publication: { status: 'pending' } }];
    writeFileSync(path.join(store.mediaDirectory, `${name}.m4a`), '0123456789');
    writeFileSync(path.join(store.mediaDirectory, `${name}-private.m4a`), 'private');
  }
  let imports = 0;
  const app = createApp(store, { start: username => { imports++; return { username }; } }, 'listener-key', { adminToken: 'server-secret', accounts });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (route, body, key = 'listener-key', session) => fetch(`${base}${route}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(session ? { 'X-Creator-Session': session } : {}) }, body: body ? JSON.stringify(body) : undefined });
  for (const route of ['/api/imports', '/api/video-imports', '/api/admin/invites', '/api/admin/tracks']) assert.equal((await call(route, { profile: 'alice', username: 'alice' })).status, 403);
  assert.equal(imports, 0);
  assert.equal((await call('/api/imports', { profile: 'alice' }, 'server-secret')).status, 202); assert.equal(imports, 1);
  const invite = await (await call('/api/admin/invites', { username: 'alice' }, 'server-secret')).json();
  const session = await (await call('/api/creator/claim', { code: invite.code })).json();
  assert.equal(session.username, 'alice'); assert.ok(session.token);
  assert.equal((await call('/api/creator/claim', { code: invite.code })).status, 401);
  const library = await (await call('/api/library')).json(); assert.ok(library.playlists.every(p => p.tracks.length === 1)); assert.equal(library.jobs.length, 0);
  assert.equal((await fetch(`${base}/media/alice-private.m4a?token=listener-key`)).status, 404);
  assert.equal((await call('/media/alice-private.m4a', undefined, 'listener-key', session.token)).status, 200);
  assert.equal((await call('/media/bob-private.m4a', undefined, 'listener-key', session.token)).status, 404);
  assert.equal((await call('/api/creator/tracks', { username: 'bob', trackId: 'private', status: 'published' }, 'listener-key', session.token)).status, 200);
  assert.equal(store.playlist('bob').tracks[1].publication.status, 'pending'); assert.equal(store.playlist('alice').tracks[1].publication.status, 'published');
  assert.equal((await call('/api/creator/profile', { name: 'Alice Updated', biography: 'Guitar', avatar: 'bob.jpg' }, 'listener-key', session.token)).status, 400);
  assert.equal((await call('/api/creator/profile', { name: 'Alice Updated', biography: 'Guitar' }, 'listener-key', session.token)).status, 200);
  store.playlist('alice').name = 'Instagram name'; assert.equal(store.publicPlaylist('alice').name, 'Alice Updated');
  await call('/api/creator/logout', {}, 'listener-key', session.token);
  assert.equal((await call('/api/creator/me', undefined, 'listener-key', session.token)).status, 401);
});

test('automatic sync is serialized, skips disabled creators, and backs off on failure', async t => {
  const store = fixture(t); let now = Date.now(); const alice = store.ensurePlaylist('alice'); const bob = store.ensurePlaylist('bob');
  alice.sync = { enabled: true, nextCheckAt: new Date(now - 10).toISOString() }; bob.sync = { enabled: false };
  let starts = 0; let finish; let job;
  const importer = { active: null, start(username, options) { starts++; assert.equal(username, 'alice'); assert.equal(options.incremental, true); this.completion = new Promise(resolve => { finish = resolve; }); job = { status: 'failed', message: 'Browser offline' }; return job; } };
  const scheduler = new CreatorSync(store, importer, { now: () => now, intervalMs: 60000 });
  const pending = scheduler.tick(); await scheduler.tick(); assert.equal(starts, 1); finish(); await pending;
  assert.equal(alice.sync.state, 'needs_attention'); assert.equal(Date.parse(alice.sync.nextCheckAt), now + 120000);
  await scheduler.tick(); assert.equal(starts, 1);
  now += 120001; const successful = scheduler.tick(); job.status = 'complete'; job.message = '1 new song'; finish(); await successful;
  assert.equal(alice.sync.failures, 0); assert.equal(alice.sync.state, 'ready'); assert.ok(alice.sync.lastCheckedAt);
});
