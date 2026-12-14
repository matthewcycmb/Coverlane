import test from 'node:test';
import assert from 'node:assert/strict';
import { artistHandler } from '../../website/api/artist.js';
import { renderSite, fetchCatalog } from '../../website/lib/render.mjs';
import { webCatalog, renderPlayer } from '../../website/lib/player.mjs';
import { comparePopularity, engagementCount } from '../../website/lib/engagement.mjs';

const profile = { username: 'new_creator', name: 'Fresh artist <script>', biography: 'Bio & music\nSecond line', avatar: 'artist.jpg', tracks: [
  { id: 'one', title: 'First song', artwork: 'one.jpg', likeCount: 20000, duration: 50 },
  { id: 'two', title: 'Second song', artwork: 'two.jpg', likeCount: 10000, duration: 20 },
], creatorPlaylists: [{ id: 'acoustic', name: 'Acoustic & calm', trackIds: ['two', 'one'] }] };
const request = async (handler, url) => {
  const response = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
  await handler({ url }, response); return response;
};

test('TikTok followers survive the website catalog and render beside Instagram followers', async () => {
  const creator = { ...profile, followers: '30.4K', tiktokFollowers: 116600 };
  const catalog = webCatalog({ playlists: [creator] });
  assert.equal(catalog.playlists[0].tiktokFollowers, 116600);
  const html = await renderPlayer({ catalog, artist: creator });
  const snapshot = html.split('<script type="application/json" id="web-player-data">')[0];
  assert.match(snapshot, /TikTok followers/);
  assert.match(snapshot, /116\.6K/);
  assert.match(snapshot, /30\.4K/);
});

test('Bloodydrums web profiles retain views and rank by them before and after hydration', async () => {
  const creator = { ...profile, username: '_bloodydrums_', name: 'Bloodydrums', creatorPlaylists: [], tracks: [
    { ...profile.tracks[0], likeCount: 90000, viewCount: 100 },
    { ...profile.tracks[1], likeCount: null, viewCount: 5000 },
  ] };
  const catalog = webCatalog({ playlists: [creator] });
  assert.deepEqual([...catalog.playlists[0].tracks].sort(comparePopularity).map(t => t.id), ['two', 'one']);
  assert.equal(engagementCount(catalog.playlists[0].tracks[1]), 5000);
  const html = await renderPlayer({ catalog: { playlists: [creator] }, artist: creator });
  const snapshot = html.split('<script type="application/json" id="web-player-data">')[0];
  assert.ok(snapshot.indexOf('Second song') < snapshot.indexOf('First song'));
  assert.match(snapshot, /5,000/);
  const ordinary = webCatalog({ playlists: [{ ...creator, username: 'another', tracks: creator.tracks.map(t => ({ ...t, rankingMetric: 'views' })) }] });
  assert.deepEqual([...ordinary.playlists[0].tracks].sort(comparePopularity).map(t => t.id), ['one', 'two']);
});

test('creator links reflect catalog edits and removals without rebuilding the website', async () => {
  let current = structuredClone(profile);
  const handler = artistHandler(async route => { assert.equal(route, '/api/web-library?username=new_creator'); if (!current) throw Object.assign(new Error('removed'), { status: 404 }); return {scope: 'new_creator', playlists:[current]}; });
  let response = await request(handler, '/artist/new_creator/?track=one');
  assert.equal(response.statusCode, 200); assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.match(response.body, /Fresh artist &lt;script&gt;/); assert.doesNotMatch(response.body, /Fresh artist <script>/);
  assert.match(response.body, /artist.jpg/); assert.match(response.body, /Second line/);
  current = { ...current, name: 'Renamed artist', tracks: [current.tracks[1]] };
  response = await request(handler, '/artist/new_creator/');
  assert.match(response.body, /Renamed artist/); assert.doesNotMatch(response.body, /First song/);
  assert.equal((await request(handler, '/artist/new_creator/?track=one')).statusCode, 404);
  current = null;
  assert.equal((await request(handler, '/artist/new_creator/')).statusCode, 404);
  assert.equal((await request(handler, '/artist/%2e%2e/')).statusCode, 404);
});

test('public creator playlists retain order, have shareable links, and reject removed IDs', async () => {
  const html = await renderSite(profile, { query: new URLSearchParams('playlist=acoustic') });
  const data = JSON.parse(html.match(/<script id="profile-data" type="application\/json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(data.tracks.map(t => t.id), ['two', 'one']);
  assert.match(html, /<h2 id="music-title">Acoustic &amp; calm<\/h2>/);
  assert.match(html, /\/artist\/new_creator\/\?playlist=acoustic/);
  const home = await renderSite(profile, { page: 'home', catalog: [profile, { ...profile, username: 'second_creator' }] });
  assert.match(home, /href="\/artist\/second_creator\/"/);
  await assert.rejects(() => renderSite(profile, { query: new URLSearchParams('playlist=removed') }), { status: 404 });
});

test('public catalog retries one transient failure without retaining a stale creator', async () => {
  for (const transient of [new TypeError('fetch failed'), new Response('temporary', { status: 503 })]) {
    let attempts = 0;
    const actual = await fetchCatalog('/api/playlists/alice', { pause: async () => {}, request: async () => {
      attempts++;
      if (attempts === 1) { if (transient instanceof Error) throw transient; return transient; }
      return Response.json({ username: 'alice', tracks: [] });
    } });
    assert.equal(attempts, 2); assert.equal(actual.username, 'alice');
  }
});

test('website catalog executes beside its database and falls back if that region fails', async () => {
  const regions = [];
  await fetchCatalog('/api/web-library?view=home', { pause: async () => {}, request: async (_, options) => {
    regions.push(new Headers(options.headers).get('x-region'));
    return regions.length === 1 ? new Response('regional outage', { status: 503 }) : Response.json({ playlists: [] });
  } });
  assert.deepEqual(regions, ['us-west-2', null]);
});

test('public catalog removal and access denials fail immediately; repeated outages stay bounded', async () => {
  for (const status of [404, 401, 403, 503]) {
    let attempts = 0;
    await assert.rejects(fetchCatalog('/api/playlists/alice', { pause: async () => {}, request: async () => {
      attempts++; return new Response('', { status });
    } }), error => error.status === (status === 404 ? 404 : 503));
    assert.equal(attempts, status === 503 ? 2 : 1);
  }
});
