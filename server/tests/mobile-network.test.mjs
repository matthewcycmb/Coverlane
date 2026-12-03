import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the same request path used by the phone, with a temporary outage
// followed by a healthy service. No live network or audio output is involved.
function client(responses) {
  const calls = [];
  const output = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  const modules = {
    'expo-constants': { default: { expoConfig: {} } },
    'react-native': { Platform: { OS: 'ios' } },
  };
  vm.runInNewContext(output, {
    exports, require: name => { if (!(name in modules)) throw new Error(`Unmocked ${name}`); return modules[name]; },
    process: { env: { EXPO_PUBLIC_API_URL: 'https://library.test' } },
    AbortController, AbortSignal, Response, Date, Math,
    setTimeout: callback => setTimeout(callback, 0), clearTimeout,
    fetch: async (url, options) => {
      calls.push({ url, options });
      const next = responses.shift();
      if (next instanceof Error) throw next;
      if (!next) throw new Error('No response left');
      return next;
    },
  });
  return { ...exports, calls };
}
const library = { playlists: [], jobs: [] };

test('mobile library recovers a transient timeout without surfacing a connection error', async () => {
  const h = client([new DOMException('Timed out', 'TimeoutError'), Response.json(library)]);
  assert.deepEqual(await h.api.library(), library);
  assert.equal(h.calls.length, 2);
});

test('mobile library recovers a temporary gateway response even when it is HTML', async () => {
  const h = client([new Response('<html>Unavailable</html>', { status: 503 }), Response.json(library)]);
  assert.deepEqual(await h.api.library(), library);
  assert.equal(h.calls.length, 2);
});

test('mobile library recovers a connection lost while reading the response body', async () => {
  const interrupted = { ok: true, status: 200, headers: new Headers(), json: async () => { throw new TypeError('Network request failed'); } };
  const h = client([interrupted, Response.json(library)]);
  assert.deepEqual(await h.api.library(), library);
});

test('a sustained outage has a bounded retry budget and a readable connection error', async () => {
  const h = client(Array.from({ length: 6 }, () => new TypeError('Network request failed')));
  await assert.rejects(h.api.library(), /connect|connection|reach/i);
  assert.equal(h.calls.length, 3);
});

test('missing playlists are not retried and preserve the service error', async () => {
  const h = client([Response.json({ error: 'Creator not found.' }, { status: 404 })]);
  await assert.rejects(h.api.playlist('removed'), /Creator not found/);
  assert.equal(h.calls.length, 1);
});

test('mutations are never automatically replayed after an ambiguous network failure', async () => {
  const h = client([new TypeError('Network request failed'), Response.json({ ok: true })]);
  await assert.rejects(h.request('/api/creator/delete', { confirmUsername: 'owner' }));
  assert.equal(h.calls.length, 1);
});

test('unchanged library responses reuse the catalog and send its conditional validator', async () => {
  const h = client([Response.json(library, { headers: { ETag: '"v1"' } }), new Response(null, { status: 304 }), Response.json({ playlists: [], jobs: [{ id: 'new' }] }, { headers: { ETag: '"v2"' } })]);
  const first = await h.api.library();
  assert.equal(await h.api.library(), first);
  assert.equal(h.calls[1].options.headers['If-None-Match'], '"v1"');
  assert.notEqual(await h.api.library(), first);
});
