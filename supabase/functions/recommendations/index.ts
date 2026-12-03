import { recommendationHandler, eventRows } from './handler.ts';
import { DEFAULT_POLICY, type TasteInput } from '../_shared/recommendation-engine.ts';
import { publicProfile } from '../songify/handler.mjs';
const base = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
async function db(path: string, options: RequestInit = {}) {
  const r = await fetch(`${base}/rest/v1/${path}`, { ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('Database unavailable'); return r.json();
}
const refs = (ids: string[]) => ids.flatMap(value => { const [username, trackId] = value.split('/'); return username && trackId ? [{ username, trackId }] : []; });
Deno.serve(recommendationHandler({
  async user(token) { const r = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }); return r.ok ? r.json() : null; },
  async limit(uid) { return db('rpc/sf_api', { method: 'POST', body: JSON.stringify({ action: 'limit', actor: null, payload: { key: `recommendations:${uid}`, seconds: 60, max: 30 } }) }); },
  async catalog() { return (await db('sf_creators?select=data&deleting=eq.false&limit=1000')).map((r: { data: unknown }) => publicProfile(r.data)).filter(Boolean); },
  async profiles() {
    const rows = [];
    for (let offset = 0; offset < 100000; offset += 1000) {
      const page = await db(`cl_music_profiles?select=username,track_id,audio_path,profile&status=eq.ready&order=username,track_id&limit=1000&offset=${offset}`);
      rows.push(...page); if (page.length < 1000) break;
    }
    return rows;
  },
  async policy() { return (await db('cl_recommendation_policy?select=policy&limit=1'))[0]?.policy || DEFAULT_POLICY; },
  async taste(uid): Promise<TasteInput> {
    const [pref, onboarding, likes, follows, playlists, events] = await Promise.all([
      db(`cl_taste?user_id=eq.${uid}&limit=1`), db(`cl_onboarding?user_id=eq.${uid}&select=artists,sounds&limit=1`),
      db(`cl_likes?user_id=eq.${uid}&select=track_id&limit=1000`), db(`cl_follows?user_id=eq.${uid}&select=username&limit=1000`),
      db(`cl_playlists?user_id=eq.${uid}&select=track_ids&limit=1000`), db(`cl_listening_events?user_id=eq.${uid}&order=played_at.desc&limit=400`),
    ]);
    return { ...(onboarding[0] || {}), ...(pref[0] || {}), liked: refs(likes.map((r: { track_id: string }) => r.track_id)), follows: follows.map((r: { username: string }) => r.username), saved: refs(playlists.flatMap((p: { track_ids: string[] }) => p.track_ids)), events: eventRows(events) };
  },
}));
