import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { homeHandler } from '../../website/api/home.js';
import { artistHandler } from '../../website/api/artist.js';
import { playlistHandler } from '../../website/api/playlist.js';
import { createHandler } from '../../supabase/functions/songify/handler.mjs';

test('creator landing pages never wait for or serialize the unrelated catalog', async () => {
  const creator = { username: 'alice', name: 'Alice', avatar: 'alice.jpg', tracks: [{ id: 'one', title: 'Fresh song', duration: 30, likeCount: 2000 }], creatorPlaylists: [] };
  for (const [factory, path] of [[artistHandler, '/artist/alice/'], [playlistHandler, '/playlist/artist/alice/']]) {
    const reads = [];
    const handler = factory(async route => {
      reads.push(route);
      // An unavailable global catalog must not hold a valid creator page hostage.
      if (route !== '/api/web-library?username=alice') throw new Error('Global catalog is unavailable');
      return { scope: 'alice', playlists: [creator] };
    });
    const response = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
    await handler({ url: path }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(reads, ['/api/web-library?username=alice']);
    const boot = JSON.parse(response.body.match(/id="web-player-data">(.*?)<\/script>/s)[1]);
    assert.equal(boot.catalog.scope, 'alice', 'The browser must know this is not the full discovery catalog');
    assert.deepEqual(boot.catalog.playlists.map(p => p.username), ['alice']);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.match(response.body, /Fresh song/);
  }
});

test('scoped web catalog reads only the requested public creator and refreshes edits and removals', async () => {
  let creator = { username: 'alice', name: 'Alice', avatar: 'alice.jpg', tracks: [
    { id: 'public', title: 'Public song', artwork: 'public.jpg', audio: 'public.m4a', duration: 30, likeCount: 2000, publication: { status: 'published' } },
    { id: 'private', title: 'Private song', artwork: 'private.jpg', audio: 'private.m4a', duration: 30, likeCount: 2000, publication: { status: 'withdrawn' } },
  ] };
  const reads = [], signed = [];
  const handler = createHandler({ rpc: async (action, actor) => {
    reads.push([action, actor]);
    if (action !== 'catalog' || actor !== 'alice') throw new Error('Global catalog is unavailable');
    return creator ? [creator] : [];
  }, storage: { signMany: async files => { signed.push(...files); return Object.fromEntries(files.map(f => [f, `https://storage.test/${f}`])); } } });
  const get = query => handler(new Request(`https://example.test/functions/v1/songify/api/web-library?username=${query}`));
  let response = await get('alice');
  assert.equal(response.status, 200);
  let data = await response.json();
  assert.equal(data.scope, 'alice');
  assert.deepEqual(data.playlists[0].tracks.map(t => t.id), ['public']);
  assert.deepEqual(signed.sort(), ['alice.jpg', 'public.jpg']);
  assert.doesNotMatch(JSON.stringify(data), /private|\.m4a|publication/);
  creator = { ...creator, overrides: { name: 'New name' } };
  data = await (await get('alice')).json();
  assert.equal(data.playlists[0].name, 'New name');
  creator.reviewOnly = true;
  assert.equal((await get('alice')).status, 404);
  creator = null;
  assert.equal((await get('alice')).status, 404);
  const beforeInvalid = reads.length;
  assert.equal((await get('')).status, 404);
  assert.equal((await get('../private')).status, 404);
  assert.equal(reads.length, beforeInvalid, 'Invalid profile links must not fall back to an expensive global read');
});

test('home sends a usable document before the catalog resolves, then includes fresh crawlable songs', async () => {
  let release;
  const catalogReady = new Promise(resolve => { release = resolve; });
  const home = homeHandler(async route => {
    assert.equal(route, '/api/web-library?view=home', 'Home must not wait for every song in the search catalog');
    await catalogReady;
    return { playlists: [{ username: 'alice', name: 'Alice', tracks: [{ id: 'one', title: 'Fresh song', duration: 30, likeCount: 2000 }], creatorPlaylists: [] }] };
  });
  const server = createServer(home);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = fetch(`http://127.0.0.1:${server.address().port}/`);
    const first = result.then(async response => ({ response, reader: response.body.getReader() })).then(async value => ({ ...value, chunk: await value.reader.read() }));
    const early = await Promise.race([first, new Promise(resolve => setTimeout(() => resolve(null), 1000))]);
    assert.ok(early, 'The browser must receive its shell without waiting for the catalog database');
    const prefix = new TextDecoder().decode(early.chunk.value);
    assert.match(prefix, /Coverlane/);
    assert.match(prefix, /src="\/player.js"/);
    assert.doesNotMatch(prefix, /Fresh song/);
    const head = prefix.split('</head>')[0];
    assert.match(head, /<title>Coverlane - Web Player: Listen to Music Covers<\/title>/);
    const identity = JSON.parse(head.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)?.[1] || '{}');
    const website = identity['@graph']?.find(node => node['@type'] === 'WebSite');
    assert.equal(website?.name, 'Coverlane', 'Brand identity must not wait for the catalog');
    assert.equal(website?.url, 'https://coverlane.app/');
    const logo = identity['@graph'].find(node => node['@type'] === 'Organization').logo;
    assert.equal(logo.url, 'https://coverlane.app/assets/coverlane-mark-v2.png');
    assert.equal(logo.width, logo.height);
    release();
    let html = prefix;
    for (;;) { const { value, done } = await early.reader.read(); if (done) break; html += new TextDecoder().decode(value); }
    assert.match(html, /Fresh song/);
    assert.match(html, /href="\/artist\/alice\/\?track=one"/);
    assert.match(html, /id="web-catalog-ready"/);
    const graph = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].flatMap(match => JSON.parse(match[1])['@graph']);
    assert.equal(graph.filter(node => node['@type'] === 'WebSite').length, 1);
    assert.equal(graph.filter(node => node['@type'] === 'CollectionPage').length, 1);
    assert.equal(early.response.headers.get('cache-control'), 'no-store');
  } finally {
    release();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('home includes every public creator but only the discovery songs, with fresh publication checks', async () => {
  const tracks = Array.from({ length: 40 }, (_, i) => ({ id: String(i), title: `Song ${i}`, artwork: `${i}.jpg`, duration: 30, likeCount: 2000 + i, publication: { status: 'published' } }));
  const profile = { username: 'alice', name: 'Alice', tracks, creatorPlaylists: [] };
  const profiles = [profile, { ...profile, username: 'bob' }, { ...profile, username: 'private', reviewOnly: true }];
  const handler = createHandler({ rpc: async () => profiles, storage: {} });
  const get = () => handler(new Request('https://example.test/api/web-library?view=home'));
  let data = await (await get()).json();
  assert.equal(data.view, 'home');
  assert.deepEqual(data.playlists.map(p => p.username), ['alice', 'bob']);
  assert.deepEqual(data.playlists[0].tracks.map(t => t.id), tracks.slice(-15).reverse().map(t => t.id));
  assert.equal(data.playlists[0].discoveryEngagement, tracks.reduce((n, t) => n + t.likeCount, 0), 'Popular artist order must still use the complete public catalog');
  tracks[39].publication.status = 'withdrawn';
  data = await (await get()).json();
  assert.ok(data.playlists.every(p => p.tracks.every(t => t.id !== '39')));
  assert.doesNotMatch(JSON.stringify(data), /publication|private/);
  const full = await (await handler(new Request('https://example.test/api/web-library?username=alice'))).json();
  assert.equal(full.playlists[0].tracks.length, 39, 'Opening a creator must still return every public song');
});

test('web catalog signs only initial artwork, excludes media streams, and honors removals', async () => {
  const creator = { username: 'alice', name: 'Alice', avatar: 'alice.jpg', tracks: Array.from({ length: 20 }, (_, i) => ({ id: String(i), title: `Song ${i}`, artwork: `${i}.jpg`, audio: `${i}.m4a`, video: `${i}.mp4`, duration: 30, likeCount: 2000 + i, publication: { status: 'published' } })) };
  creator.followers = '30.4K';
  creator.overrides = { tiktokFollowers: 116600 };
  let profiles = [creator], signed = [];
  const handler = createHandler({ rpc: async () => profiles, storage: { signMany: async files => {
    signed.push(...files);
    assert.ok(files.every(file => file.endsWith('.jpg')), 'Web browsing must never prepare audio streams');
    return Object.fromEntries(files.map(file => [file, `https://storage.test/${file}`]));
  } } });
  const get = () => handler(new Request('https://example.test/functions/v1/songify/api/web-library'));
  const first = await get();
  assert.equal(first.status, 200);
  const catalog = await first.json();
  assert.equal(catalog.playlists[0].tracks.length, 20, 'Search and artist navigation still need the full metadata catalog');
  assert.equal(catalog.playlists[0].tracks[0].hasVideo, true);
  assert.equal(catalog.playlists[0].followers, '30.4K');
  assert.equal(catalog.playlists[0].tiktokFollowers, 116600);
  assert.equal(signed.length, 5, 'Only the avatar and top four covers are prepared for each home shelf');
  assert.doesNotMatch(JSON.stringify(catalog), /\.m4a|\.mp4|"publication"|"playback"/);
  profiles = [];
  assert.deepEqual((await (await get()).json()).playlists, []);
});
