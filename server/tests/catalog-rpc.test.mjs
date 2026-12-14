import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalogRpc } from '../../supabase/functions/songify/rpc.mjs';
import { createHandler } from '../../supabase/functions/songify/handler.mjs';

test('public and owner catalogs use the bounded-memory read without changing their profiles', async () => {
  const calls = [], profiles = [{ username: 'artist', deleting: false, monthlyListeners: 12, tracks: [] }];
  const rpc = createCatalogRpc(async (route, options) => { calls.push([route, JSON.parse(options.body)]); return profiles.map(profile => ({ cursor: profile.username, profile })); });
  assert.deepEqual(await rpc('catalog'), profiles);
  assert.deepEqual(await rpc('catalog', 'artist'), profiles);
  assert.deepEqual(calls, [
    ['/rest/v1/rpc/sf_catalog_page', { actor: null, after_name: null }],
    ['/rest/v1/rpc/sf_catalog_page', { actor: 'artist', after_name: null }],
  ]);
});

test('the live health route checks the database without constructing or loading the catalog', async () => {
  const calls = [];
  const handler = createHandler({ storage: {}, rpc: createCatalogRpc(async route => {
    calls.push(route);
    assert.equal(route, '/rest/v1/sf_creators?select=username&limit=1');
    return [];
  }) });
  const response = await handler(new Request('https://coverlane.test/health'));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(calls.length, 1);
});

test('health still fails when its database dependency fails', async () => {
  const handler = createHandler({ storage: {}, rpc: createCatalogRpc(async () => { throw new Error('Database unavailable'); }) });
  assert.equal((await handler(new Request('https://coverlane.test/health'))).status, 503);
});

test('catalog errors propagate without serving stale profiles; mutation and media paths are preserved', async () => {
  const calls = [];
  const rpc = createCatalogRpc(async (route, options) => {
    calls.push([route, options && JSON.parse(options.body)]);
    if (route.endsWith('/sf_catalog_page')) throw new Error('Catalog failed');
    return true;
  });
  await assert.rejects(rpc('catalog'), /Catalog failed/);
  await rpc('media-candidates', 'owner', { file: 'cover.jpg' });
  await rpc('import', 'owner', { name: 'Edited' });
  await rpc('revoke', 'owner');
  assert.deepEqual(calls.slice(1), [
    ['/rest/v1/rpc/sf_media_candidates', { asset: 'cover.jpg', owner_name: 'owner' }],
    ['/rest/v1/rpc/sf_api', { action: 'import', actor: 'owner', payload: { name: 'Edited' } }],
    ['/rest/v1/rpc/cl_creator_access', { action: 'revoke', payload: { username: 'owner' } }],
    ['/rest/v1/rpc/sf_api', { action: 'revoke', actor: 'owner', payload: {} }],
  ]);
});

test('catalog reads every page once for concurrent visitors and fetches fresh data afterward', async () => {
  let calls = 0, revision = 1;
  const rpc = createCatalogRpc(async (_, options) => {
    calls++;
    const { after_name } = JSON.parse(options.body);
    await new Promise(resolve => setImmediate(resolve));
    return after_name === null
      ? Array.from({ length: 20 }, (_, i) => ({ cursor: 'artist_' + i, profile: { id: i, revision } }))
      : [{ cursor: 'last', profile: { id: 20, revision } }];
  });
  const [a, b] = await Promise.all([rpc('catalog'), rpc('catalog')]);
  assert.equal(calls, 2);
  assert.equal(a, b);
  assert.equal(a.length, 21);
  revision = 2;
  const fresh = await rpc('catalog');
  assert.equal(calls, 4);
  assert.ok(fresh.every(p => p.revision === 2));
});

test('failed pages never return partial catalogs or poison subsequent reads', async () => {
  let fail = true;
  const rpc = createCatalogRpc(async (_, options) => {
    if (!fail) return [];
    if (JSON.parse(options.body).after_name) throw new Error('Page unavailable');
    return Array.from({ length: 20 }, (_, i) => ({ cursor: String(i), profile: { id: i } }));
  });
  await assert.rejects(rpc('catalog'), /Page unavailable/);
  fail = false;
  assert.deepEqual(await rpc('catalog'), []);
});

test('owner reads stay separate from public reads and bad cursors cannot loop', async () => {
  const calls = [];
  const rpc = createCatalogRpc(async (_, options) => {
    const { actor } = JSON.parse(options.body);
    calls.push(actor);
    return [{ cursor: actor || 'public', profile: { username: actor || 'public' } }];
  });
  const [all, owner] = await Promise.all([rpc('catalog'), rpc('catalog', 'owner')]);
  assert.deepEqual(calls, [null, 'owner']);
  assert.equal(all[0].username, 'public');
  assert.equal(owner[0].username, 'owner');
  const repeating = createCatalogRpc(async () => Array.from({ length: 20 }, (_, i) => ({ cursor: String(i), profile: { id: i } })));
  await assert.rejects(repeating('catalog'), /Invalid catalog cursor/);
});
