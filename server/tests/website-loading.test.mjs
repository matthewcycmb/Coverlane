import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { homeHandler } from '../../website/api/home.js';
import { createHandler } from '../../supabase/functions/songify/handler.mjs';

test('home sends a usable document before the catalog resolves, then includes fresh crawlable songs', async () => {
  let release;
  const catalogReady = new Promise(resolve => { release = resolve; });
  const home = homeHandler(async () => {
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
    assert.equal(logo.url, 'https://coverlane.app/assets/coverlane-mark.png');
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
