// Read-only verification of the app's hosted catalog and public creator links.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { meetsLikeMinimum } from '../supabase/functions/_shared/catalog.mjs';

const api = 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify';
const website = 'https://coverlane.vercel.app';
const names = process.argv.slice(2);
assert.ok(names.length && names.every(name => /^[\w.]{1,30}$/.test(name)), 'Provide creator usernames.');

async function get(url, options = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(45000) });
      assert.ok(response.ok, `${response.status}: ${url}`);
      return response;
    } catch (error) {
      if (attempt >= 2) throw error;
      await delay(2000 * (attempt + 1));
    }
  }
}

const results = [];
for (const username of names) {
  const profile = await (await get(`${api}/api/playlists/${username}`)).json();
  assert.equal(profile.username, username);
  assert.ok(profile.tracks.every(meetsLikeMinimum));
  assert.ok(profile.tracks.every((t, i, tracks) => !i || tracks[i - 1].likeCount >= t.likeCount));
  const link = `${website}/artist/${username}/`;
  const html = await (await get(link)).text();
  const snapshot = JSON.parse(html.match(/<script id="profile-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1] || 'null');
  assert.equal(snapshot?.username, username);
  assert.deepEqual(snapshot.tracks.map(t => t.id), profile.tracks.map(t => t.id));
  const top = profile.tracks[0];
  if (top) {
    for (const file of [top.audio, top.video].filter(Boolean)) {
      const response = await get(`${api}/media/${encodeURIComponent(file)}`, { headers: { Range: 'bytes=0-127' } });
      assert.equal(response.status, 206);
      assert.match(response.headers.get('content-range'), /^bytes 0-127\//);
      assert.equal((await response.arrayBuffer()).byteLength, 128);
    }
    assert.equal((await get(`${link}?track=${encodeURIComponent(top.id)}`)).status, 200);
  }
  if (profile.avatar) {
    const response = await get(`${api}/media/${encodeURIComponent(profile.avatar)}`, { method: 'HEAD' });
    assert.match(response.headers.get('content-type'), /^image\//);
  }
  results.push({ username, tracks: profile.tracks.length, lowestLikes: profile.tracks.at(-1)?.likeCount ?? null, link, checkedAt: new Date().toISOString() });
  console.error(`${username}: ${profile.tracks.length} ranked tracks, website and media verified`);
}
const directory = await (await get(website + '/')).text();
for (const name of names) assert.ok(directory.includes(`/artist/${name}/`), `Directory missing ${name}`);
assert.equal((await fetch(`${website}/artist/djnatron/`)).status, 404);
console.log(JSON.stringify(results, null, 2));
