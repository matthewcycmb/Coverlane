import { metadataProfile, validMusicProfile } from '../_shared/music-profile.ts';
import { publicTrack, withCreatorPolicy } from '../_shared/catalog.mjs';
const base = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const secret = Deno.env.get('COVERLANE_MUSIC_WORKER_TOKEN');
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
async function api(path: string, body?: unknown) {
  const r = await fetch(`${base}${path}`, { headers, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw Error('Storage unavailable'); return r.json();
}
const digest = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].join(',');
Deno.serve(async request => {
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return reply({ error: 'POST required' }, 405);
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
  if (!secret || token.length > 256 || await digest(token) !== await digest(secret)) return reply({ error: 'Denied' }, 401);
  try {
    const raw = await request.text(); if (raw.length > 33000) return reply({ error: 'Too large' }, 413);
    const body = JSON.parse(raw);
    if (body?.action === 'claim') {
      const rows = await api('/rest/v1/rpc/cl_claim_music', { batch_size: 8 });
      const jobs = await Promise.all(rows.map(async (row: { username: string; track_id: string; audio_path: string; lease_id: string }) => {
        const profiles = await api(`/rest/v1/sf_creators?username=eq.${encodeURIComponent(row.username)}&select=data&deleting=eq.false`);
        const data = profiles[0]?.data, track = data?.tracks?.find((t: { id: string }) => t.id === row.track_id);
        if (!track || data.reviewOnly || track.audio !== row.audio_path || !publicTrack(withCreatorPolicy(track, row.username))) return null;
        const signed = await api(`/storage/v1/object/sign/songify-media/${encodeURIComponent(row.audio_path)}`, { expiresIn: 900 });
        return { username: row.username, trackId: row.track_id, lease: row.lease_id, url: `${base}/storage/v1${signed.signedURL}`, profile: metadataProfile(track) };
      }));
      return reply({ jobs: jobs.filter(Boolean) });
    }
    if (body?.action === 'finish' && /^[\w.]{1,30}$/.test(body.username) && /^[\w-]{1,100}$/.test(body.trackId) && /^[\da-f-]{36}$/i.test(body.lease) && (body.profile === null || validMusicProfile(body.profile))) {
      const accepted = await api('/rest/v1/rpc/cl_finish_music', { artist: body.username, song: body.trackId, lease: body.lease, result: body.profile });
      return reply({ accepted });
    }
    return reply({ error: 'Invalid analysis' }, 400);
  } catch { return reply({ error: 'Analysis unavailable' }, 503); }
});
