import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, publicProfile, mayReadMedia } from '../../supabase/functions/songify/handler.mjs';
const profile = { username: 'alice', name: 'Alice', avatar: 'alice.jpg', sync: { private: true }, overrides: { name: 'Owner name' }, tracks: [
  { id: 'one', audio: 'one.m4a', video: 'one.mp4', duration: 30, likeCount: 10002, publication: { status: 'published', reviewedBy: 'admin' } },
  { id: 'two', audio: 'two.m4a', duration: 30, likeCount: 10020, publication: { status: 'published' } },
  { id: 'private', audio: 'private.m4a', publication: { status: 'hidden' } },
] };
test('hosted public catalog strips private fields and ranks only published songs', () => {
  const result = publicProfile(profile);
  assert.equal(result.name, 'Owner name'); assert.equal(result.sync, undefined); assert.equal(result.overrides, undefined);
  assert.deepEqual(result.tracks.map(t => t.id), ['two', 'one']); assert.ok(result.tracks.every(t => !t.publication));
  assert.equal(publicProfile({ ...profile, deleting: true }), null);
  assert.equal(publicProfile({ ...profile, reviewOnly: true }), null);
});
test('hosted media rejects traversal, hidden media, another owner, and deleting profiles', () => {
  assert.ok(mayReadMedia([profile], 'one.m4a'));
  assert.equal(mayReadMedia([{ ...profile, reviewOnly: true }], 'one.m4a'), false);
  assert.ok(mayReadMedia([{ ...profile, reviewOnly: true }], 'one.m4a', 'alice'));
  assert.ok(mayReadMedia([profile], 'alice.jpg'));
  assert.equal(mayReadMedia([profile], 'private.m4a'), false);
  assert.equal(mayReadMedia([profile], 'private.m4a', 'bob'), false);
  assert.ok(mayReadMedia([profile], 'private.m4a', 'alice'));
  assert.equal(mayReadMedia([profile], '../one.m4a', 'alice', true), false);
  assert.equal(mayReadMedia([{ ...profile, deleting: true }], 'one.m4a', 'alice'), false);
});
test('media requests read only file candidates and immediately honor visibility changes', async () => {
  let candidates = [structuredClone(profile)], calls = 0;
  const handler = createHandler({ storage: { sign: async file => `https://storage.example/${file}` }, rpc: async (action, actor, payload) => {
    assert.equal(action, 'media-candidates'); assert.equal(actor, null); assert.equal(payload.file, 'one.m4a'); calls++; return candidates;
  } });
  const get = () => handler(new Request('https://example.test/functions/v1/songify/media/one.m4a'));
  assert.equal((await get()).status, 307);
  candidates[0].tracks[0].publication.status = 'hidden';
  assert.equal((await get()).status, 404);
  candidates = [];
  assert.equal((await get()).status, 404);
  assert.equal(calls, 3);
});
test('catalog batches only visible first-screen artwork and reuses unexpired image URLs', async () => {
  const visible = { ...structuredClone(profile), tracks: Array.from({ length: 20 }, (_, i) => ({ id: `${i}`, duration: 30, likeCount: 2000 + i, artwork: `${i}.jpg`, audio: `${i}.m4a`, publication: { status: 'published' } })) };
  visible.tracks.push({ id: 'hidden', duration: 30, likeCount: 50000, artwork: 'private.jpg', publication: { status: 'hidden' } });
  let calls = 0, signed = [];
  const handler = createHandler({ rpc: async () => [visible, { ...visible, username: 'review', reviewOnly: true, avatar: 'review.jpg' }], storage: {
    signMany: async files => { calls++; if (files.some(f => f.endsWith('.jpg'))) signed = files; return Object.fromEntries(files.map(file => [file, `https://storage.example/${file}?signed=1`])); },
  } });
  const get = async () => (await handler(new Request('https://example.test/functions/v1/songify/api/library'))).json();
  const first = await get();
  assert.equal(first.artwork.urls['alice.jpg'], 'https://storage.example/alice.jpg?signed=1');
  assert.equal(signed.length, 16); // avatar + top 15, not every offscreen track
  assert.ok(signed.every(file => !['private.jpg', 'review.jpg'].includes(file) && !file.endsWith('.m4a')));
  await get(); assert.equal(calls, 2);
  visible.tracks[19].publication = { status: 'hidden' };
  assert.equal((await get()).artwork.urls['19.jpg'], undefined, 'removed artwork must not survive in a fresh catalog');
});
test('a failed image URL batch never takes the music catalog offline', async () => {
  const handler = createHandler({ rpc: async () => [profile], storage: { signMany: async () => { throw new Error('Storage temporarily unavailable'); } } });
  const result = await handler(new Request('https://example.test/functions/v1/songify/api/library'));
  assert.equal(result.status, 200); assert.equal((await result.json()).playlists[0].username, 'alice');
});
test('unchanged catalogs return no body but visibility changes invalidate the validator', async () => {
  let profiles = [structuredClone(profile)];
  const handler = createHandler({ rpc: async () => profiles, storage: {} });
  const url = 'https://example.test/functions/v1/songify/api/library';
  const initial = await handler(new Request(url));
  const etag = initial.headers.get('etag'); assert.ok(etag);
  const headers = { 'If-None-Match': etag };
  const unchanged = await handler(new Request(url, { headers }));
  assert.equal(unchanged.status, 304); assert.equal(await unchanged.text(), '');
  // The hosted CDN weakens ETags when it compresses the JSON response.
  const compressed = await handler(new Request(url, { headers: { 'If-None-Match': `W/${etag}` } }));
  assert.equal(compressed.status, 304); assert.equal(await compressed.text(), '');
  const otherInstance = createHandler({ rpc: async () => profiles, storage: { signMany: async () => { throw new Error('A valid client manifest does not need re-signing'); } } });
  assert.equal((await otherInstance(new Request(url, { headers }))).status, 304);
  const expired = etag.replace(/:\d+"$/, `:${Date.now() - 1}"`);
  assert.equal((await handler(new Request(url, { headers: { 'If-None-Match': expired } }))).status, 200);
  profiles = [];
  const removed = await handler(new Request(url, { headers }));
  assert.equal(removed.status, 200); assert.notEqual(removed.headers.get('etag'), etag);
  assert.deepEqual((await removed.json()).playlists, []);
});
test('hosted owner identity comes from the session, and listener requests cannot mutate creators', async () => {
  const mutations = [];
  const handler = createHandler({ adminToken: 'operator-only', storage: {}, rpc: async (action, actor, payload) => {
    if (action === 'session') return { username: 'alice', expiresAt: Date.now() + 50000 };
    if (action === 'limit') return true;
    if (action === 'catalog') return [profile];
    mutations.push({ action, actor, payload }); return true;
  } });
  const call = (route, body, session) => handler(new Request(`https://example.test/functions/v1/songify${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(session ? { 'X-Creator-Session': session } : {}) }, body: JSON.stringify(body) }));
  assert.equal((await call('/api/admin/invites', { username: 'alice' })).status, 403);
  assert.equal((await call('/api/creator/tracks', { trackId: 'one', status: 'hidden' })).status, 401);
  assert.equal((await call('/api/creator/delete', { confirmUsername: 'bob' }, 'owner-session')).status, 400);
  assert.equal((await call('/api/creator/tracks', { username: 'bob', trackId: 'one', status: 'hidden' }, 'owner-session')).status, 200);
  assert.deepEqual(mutations, [{ action: 'track', actor: 'alice', payload: { trackId: 'one', status: 'hidden' } }]);
});
