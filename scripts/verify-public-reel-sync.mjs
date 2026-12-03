// Live private fixture: real FFmpeg -> signed Storage uploads -> atomic publication.
// The fixture is marked reviewOnly before insertion and removed in finally.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm, copyFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createSyncClient, uploadProcessed } from '../server/cloud-sync-worker.mjs';
import { extractTrack, run } from '../server/media.mjs';
const { supabaseUrl, supabaseKey } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
const client = createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
const rpc = createSyncClient({ url: `${supabaseUrl}/functions/v1/creator-sync`, token: readFileSync('.data/private/coverlane-sync-worker-token', 'utf8').trim() });
const username = `qa_sync_${randomBytes(6).toString('hex')}`, code = 'CloudTest_1';
const directory = await mkdtemp(path.join(tmpdir(), 'coverlane-sync-qa-')), files = [], checks = [];
const ok = result => { if (result.error) throw result.error; return result.data; };
const pass = text => { checks.push(text); console.log('PASS', text); };
try {
  const endpoint = `${supabaseUrl}/functions/v1/creator-sync`;
  for (const token of [null, supabaseKey]) {
    const r = await fetch(endpoint, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claim' }) });
    assert.equal(r.status, 401);
  }
  pass('Live sync gateway rejects unauthenticated and mobile-anonymous requests');
  ok(await client.from('sf_creators').insert({ username, data: { username, name: 'Private sync verification', source: 'instagram', reviewOnly: true, tracks: [] } }));
  ok(await client.from('cl_sync_sources').insert({ username }));
  const source = await rpc('claim', { username }); assert.ok(source?.lease);
  const identity = { username, lease: source.lease };
  const media = { code, title: 'Silent private QA fixture', likeCount: 1000, publishedAt: new Date().toISOString(), sourceUrl: `https://www.instagram.com/reel/${code}/`, artist: { username }, videoUrl: 'https://scontent.cdninstagram.com/qa.mp4' };
  await rpc('observe', { ...identity, reels: [media] });
  const file = path.join(directory, 'silent-fixture.mp4');
  await run('ffmpeg', ['-v','error','-nostdin','-y','-f','lavfi','-i','color=c=0x90B8F0:s=320x480:r=15','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t','1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);
  const track = await extractTrack(media, directory, undefined, { downloadVideo: async (_url, output) => copyFile(file, output) });
  const uploads = await rpc('upload', { ...identity, code });
  files.push(...Object.values(uploads).map(item => item.file));
  await uploadProcessed(track, directory, uploads);
  await rpc('publish', { ...identity, code, track });
  pass('Real media extraction and all three signed uploads publish atomically');
  for (const [kind, upload] of Object.entries(uploads)) {
    const signed = ok(await client.storage.from('songify-media').createSignedUrl(upload.file, 60));
    const bytes = Buffer.from(await (await fetch(signed.signedUrl)).arrayBuffer());
    const digest = b => createHash('sha256').update(b).digest('hex');
    assert.equal(digest(bytes), digest(await readFile(path.join(directory, upload.file))));
    if (kind === 'audio') {
      const info = JSON.parse(await run('ffprobe', ['-v','error','-show_entries','stream=codec_type:format=duration','-of','json',path.join(directory, upload.file)]));
      assert.ok(Number(info.format.duration) > 0); assert.ok(info.streams.some(s => s.codec_type === 'audio'));
    }
  }
  pass('Hosted audio, video and artwork match the verified generated files');
  await rpc('observe', { ...identity, reels: [media] });
  assert.deepEqual(await rpc('ready', identity), []);
  assert.equal(ok(await client.from('sf_creators').select('data').eq('username',username).single()).data.tracks.length,1);
  assert.equal((await fetch(`${supabaseUrl}/functions/v1/songify/api/playlists/${username}`)).status,404);
  pass('Duplicate observations do not republish; the verification profile is never public');
  await rpc('finish', identity);
} finally {
  if (files.length) ok(await client.storage.from('songify-media').remove(files));
  ok(await client.from('sf_creators').delete().eq('username',username));
  await rm(directory, { recursive: true, force: true });
  mkdirSync('.data/automatic-sync', { recursive: true });
  writeFileSync('.data/automatic-sync/live-gateway-checks.json', JSON.stringify({ checkedAt: new Date().toISOString(), checks }, null, 2));
}
