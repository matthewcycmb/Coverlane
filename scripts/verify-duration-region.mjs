// Live checks using one disposable, email-confirmed QA account. No emails sent,
// no audible playback, no changes to Matthew's listening history or playlists.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { hostedClient, BACKEND } from '../server/outreach-hosted.mjs';
import { candidatesFor } from '../supabase/functions/_shared/recommendation-engine.ts';
import { musicFeatures } from '../supabase/functions/_shared/music-profile.ts';
import { regionalPreference, matchesRegionalMusic } from '../supabase/functions/_shared/region-preferences.ts';
import { engagementCount } from '../supabase/functions/_shared/catalog.mjs';
const config = JSON.parse(fs.readFileSync('src/lib/auth-config.json'));
const admin = hostedClient(), client = createClient(BACKEND, config.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
const must = r => { if (r.error) throw r.error; return r.data; };
const report = { at: new Date().toISOString(), checks: [] };
let uid;
try {
  const catalogResponse = await fetch(`${BACKEND}/functions/v1/songify/api/library`);
  assert.equal(catalogResponse.status, 200);
  const catalog = (await catalogResponse.json()).playlists;
  for (const creator of catalog) {
    assert.ok(creator.tracks.every(t => t.duration >= 20));
    assert.ok(creator.tracks.every((t, i) => !i || engagementCount(creator.tracks[i - 1]) >= engagementCount(t)));
  }
  report.checks.push({ publicCatalog: true, creators: catalog.length, tracks: catalog.reduce((n, p) => n + p.tracks.length, 0) });
  const analysis = [];
  for (let offset = 0; ; offset += 1000) {
    const rows = must(await admin.from('cl_music_profiles').select('username,track_id,audio_path,profile').eq('status', 'ready').order('username').order('track_id').range(offset, offset + 999));
    analysis.push(...rows); if (rows.length < 1000) break;
  }
  const profiles = new Map(analysis.map(r => [`${r.username}/${r.track_id}`, r]));
  const enriched = catalog.map(p => ({ ...p, tracks: p.tracks.map(t => { const row = profiles.get(`${p.username}/${t.id}`); return row && row.audio_path === t.audio ? { ...t, music: row.profile } : t; }) }));
  const top = new Map(candidatesFor(enriched, true).map(c => [`${c.username}/${c.track.id}`, c.track]));
  const email = `duration-region-${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa9!';
  uid = must(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  const session = must(await client.auth.signInWithPassword({ email, password })).session;
  const query = async region => {
    const r = await fetch(`${BACKEND}/functions/v1/recommendations`, { method: 'POST', headers: { apikey: config.supabaseKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ surface: 'home', session: 42, deviceMarket: { region, language: 'en' } }) });
    assert.equal(r.status, 200); return (await r.json()).songs;
  };
  for (const region of ['CA', 'US', 'IN', 'KR']) {
    const songs = await query(region), pref = regionalPreference({ region, language: 'en' });
    assert.ok(songs.length > 0, `No verified repertoire for ${region}`);
    for (const s of songs) {
      const track = top.get(`${s.username}/${s.trackId}`);
      assert.ok(track, 'Every suggestion must belong to the eligible top-15 pool');
      assert.ok(matchesRegionalMusic(musicFeatures(track), pref), `Regional mismatch for ${region}`);
    }
    report.checks.push({ region, matched: songs.length, outsideTop15: 0, outsideRegion: 0 });
  }
  must(await client.rpc('cl_taste_update', { details: { languages: ['ko'] } }));
  const explicit = await query('CA');
  assert.ok(matchesRegionalMusic(musicFeatures(top.get(`${explicit[0].username}/${explicit[0].trackId}`)), regionalPreference({ region: 'KR' })));
  report.checks.push({ explicitKoreanOverridesCanada: true });
  const drums = catalog.find(p => p.username === '_bloodydrums_');
  if (drums) {
    assert.ok(drums.tracks.every(t => t.rankingMetric === 'views' && Number.isSafeInteger(t.viewCount)));
    const tracks = drums.tracks.filter(t => !t.likeCount || t.likeCount < 1000).slice(0, 3);
    assert.equal(tracks.length, 3);
    const playlist = must(await client.rpc('cl_prepare_first_playlist', { details: { name: 'Views policy QA', tracks: tracks.map(t => `_bloodydrums_/${t.id}`) } }));
    assert.ok(playlist);
    must(await client.rpc('cl_record_listens', { events: [{ id: randomUUID(), username: '_bloodydrums_', trackId: tracks[0].id, at: Date.now(), heardMs: 5000, durationMs: Math.round(tracks[0].duration * 1000), coverage: 0.05, reason: 'progress', manual: true, context: 'verification' }] }));
    assert.equal(must(await client.from('cl_listening_events').select('id')).length, 1);
    report.checks.push({ bloodydrums: drums.tracks.length, ranking: 'views', lowLikesPlaylistAndHistory: true });
  }
} finally {
  if (uid) { must(await admin.auth.admin.deleteUser(uid)); report.qaAccountRemoved = true; }
  fs.writeFileSync('.data/verification/duration-region-api.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}
