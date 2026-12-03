import { candidatesFor, DEFAULT_POLICY, rankMusic, type ListeningEvent, type RankPolicy, type TasteInput } from '../_shared/recommendation-engine.ts';
import { validMusicProfile, type MusicProfile, type MusicTrack } from '../_shared/music-profile.ts';
type Artist = { username: string; tracks: MusicTrack[] };
type Deps = {
  user: (token: string) => Promise<{ id: string } | null>;
  catalog: () => Promise<Artist[]>;
  profiles: () => Promise<{ username: string; track_id: string; audio_path: string; profile: MusicProfile }[]>;
  taste: (uid: string) => Promise<TasteInput>;
  policy: () => Promise<RankPolicy>;
  limit: (uid: string) => Promise<boolean>;
};
const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
export function recommendationHandler(deps: Deps) {
  return async (request: Request) => {
    const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { headers });
    if (request.method !== 'POST') return reply({ error: 'Use POST' }, 405);
    const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply({ error: 'Sign in first' }, 401);
    try {
      const user = await deps.user(token); if (!user) return reply({ error: 'Sign in first' }, 401);
      if (!await deps.limit(user.id)) return reply({ error: 'Try again shortly' }, 429);
      const raw = await request.text(); if (raw.length > 32000) return reply({ error: 'Request too large' }, 413);
      const body = JSON.parse(raw);
      if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({ error: 'Invalid recommendation request' }, 400);
      if (!['home', 'playlist'].includes(body.surface) || !Number.isSafeInteger(body.session) || Math.abs(body.session) > 2147483647 || (body.name !== undefined && (typeof body.name !== 'string' || body.name.length > 100)) || (body.seeds !== undefined && (!Array.isArray(body.seeds) || body.seeds.length > 1000 || body.seeds.some((s: { username: string; trackId: string }) => !s || !/^[\w.]{1,30}$/.test(s.username) || !/^[\w-]{1,100}$/.test(s.trackId))))) return reply({ error: 'Invalid recommendation request' }, 400);
      if (body.deviceMarket !== undefined && (!body.deviceMarket || typeof body.deviceMarket !== 'object' || Array.isArray(body.deviceMarket) || (body.deviceMarket.region != null && !/^[A-Z]{2}$/.test(body.deviceMarket.region)) || (body.deviceMarket.language != null && !/^[a-z]{2,3}$/.test(body.deviceMarket.language)))) return reply({ error: 'Invalid device region' }, 400);
      const [artists, taste, analysis, remotePolicy] = await Promise.all([deps.catalog(), deps.taste(user.id), deps.profiles().catch(() => []), deps.policy().catch(() => DEFAULT_POLICY)]);
      const profiles = new Map(analysis.filter(row => validMusicProfile(row.profile)).map(row => [`${row.username}/${row.track_id}`, row]));
      const enriched = artists.map(a => ({ ...a, tracks: a.tracks.map(t => { const row = profiles.get(`${a.username}/${t.id}`); return row && row.audio_path === t.audio ? { ...t, music: row.profile } : t; }) }));
      const policy = ['popularity', 'affinity', 'context', 'discovery'].every(k => Number.isFinite(remotePolicy[k as keyof RankPolicy]) && Number(remotePolicy[k as keyof RankPolicy]) >= 0 && Number(remotePolicy[k as keyof RankPolicy]) <= 1) && Number.isInteger(remotePolicy.exploreEvery) && remotePolicy.exploreEvery >= 5 && remotePolicy.exploreEvery <= 20 ? remotePolicy : DEFAULT_POLICY;
      const result = rankMusic(candidatesFor(enriched, body.surface === 'home'), { ...taste, deviceMarket: body.deviceMarket }, { home: body.surface === 'home', session: body.session, limit: body.surface === 'home' ? 60 : 12, seeds: body.surface === 'playlist' ? body.seeds || [] : [], name: body.name || '', policy, evidence: candidatesFor(enriched) });
      return reply({ version: policy.version, generatedAt: Date.now(), songs: result.map(r => ({ username: r.username, trackId: r.track.id, reason: r.reason })) });
    } catch (e) { return reply({ error: e instanceof SyntaxError ? 'Invalid request' : 'Recommendations are temporarily unavailable' }, e instanceof SyntaxError ? 400 : 503); }
  };
}
export function eventRows(rows: Record<string, unknown>[]): ListeningEvent[] {
  return rows.map(e => ({ id: String(e.id), username: String(e.username), trackId: String(e.track_id), at: Date.parse(String(e.played_at)), heardMs: Number(e.heard_ms), durationMs: Number(e.duration_ms), coverage: Number(e.coverage), reason: e.reason as ListeningEvent['reason'], manual: e.manual === true, context: String(e.context) }));
}
