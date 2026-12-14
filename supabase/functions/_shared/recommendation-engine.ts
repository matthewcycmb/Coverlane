import { engagementCount, withCreatorPolicy } from './catalog.mjs';
import { regionalHomePool, type DeviceMarket } from './region-preferences.ts';
import { eligibleMusic, metadataProfile, musicFeatures, STYLE_FEATURES, type MusicTrack } from './music-profile.ts';

export type MusicRef = { username: string; trackId: string };
export type ListeningEvent = MusicRef & { id: string; at: number; heardMs: number; durationMs: number; coverage: number; reason: 'progress' | 'complete' | 'skip' | 'stop'; manual: boolean; context: string };
export type TasteInput = { deviceMarket?: DeviceMarket; artists?: string[]; sounds?: string[]; languages?: string[]; scenes?: string[]; follows?: string[]; liked?: MusicRef[]; saved?: MusicRef[]; events?: ListeningEvent[]; hidden?: string[]; learning?: boolean };
export type MusicCandidate = { key: string; username: string; track: MusicTrack; features: Map<string, number> };
export type RankPolicy = { version: string; popularity: number; affinity: number; context: number; discovery: number; exploreEvery: number; audioEnabled?: boolean };
export const DEFAULT_POLICY: RankPolicy = { version: 'recommendations-v1', popularity: 0.40, affinity: 0.35, context: 0.15, discovery: 0.10, exploreEvery: 7 };
export const musicKey = (ref: MusicRef) => `${ref.username}/${ref.trackId}`;
export function candidatesFor(creators: { username: string; tracks: MusicTrack[] }[], home = false): MusicCandidate[] {
  return creators.flatMap(creator => {
    const tracks = [...new Map(creator.tracks.map(t => withCreatorPolicy(t, creator.username) as MusicTrack).filter(eligibleMusic).map(t => [t.id, t])).values()].sort((a, b) => engagementCount(b) - engagementCount(a) || a.id.localeCompare(b.id));
    return (home ? tracks.slice(0, 15) : tracks).map(track => ({ key: `${creator.username}/${track.id}`, username: creator.username, track, features: musicFeatures(track) }));
  });
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const add = (v: Map<string, number>, features: Map<string, number>, weight: number) => { for (const [k, n] of features) v.set(k, (v.get(k) || 0) + n * weight); };
function overlap(a: Map<string, number>, b: Map<string, number>) {
  let dot = 0, aa = 0, bb = 0;
  for (const [k, n] of a) { dot += Math.max(0, n) * (b.get(k) || 0); aa += Math.max(0, n) ** 2; }
  for (const n of b.values()) bb += n * n;
  return aa && bb ? clamp(dot / Math.sqrt(aa * bb)) : 0;
}
function random(key: string, seed: number) { let h = seed | 0; for (const char of key) h = Math.imul(h ^ char.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }
export function validListeningEvent(e: ListeningEvent, now = Date.now()) {
  return !!e && /^[a-zA-Z0-9._]{1,30}$/.test(e.username) && /^[a-zA-Z0-9_-]{1,100}$/.test(e.trackId) && /^[a-zA-Z0-9-]{16,80}$/.test(e.id)
    && Number.isFinite(e.at) && e.at <= now + 60000 && e.at >= now - 90 * 86400000
    && Number.isFinite(e.durationMs) && e.durationMs >= 1000 && e.durationMs <= 7200000
    && Number.isFinite(e.heardMs) && e.heardMs >= 0 && e.heardMs <= e.durationMs * 2
    && Number.isFinite(e.coverage) && e.coverage >= 0 && e.coverage <= 1 && typeof e.manual === 'boolean'
    && ['progress', 'complete', 'skip', 'stop'].includes(e.reason) && typeof e.context === 'string' && e.context.length <= 160;
}
export function rankMusic(catalog: MusicCandidate[], input: TasteInput, options: { limit?: number; session?: number; now?: number; seeds?: MusicRef[]; name?: string; policy?: RankPolicy; evidence?: MusicCandidate[]; home?: boolean } = {}) {
  const now = options.now ?? Date.now(), seed = options.session || 0, policy = options.policy || DEFAULT_POLICY;
  const lookup = new Map((options.evidence || catalog).map(s => [s.key, s])), taste = new Map<string, number>(), recent = new Map<string, number>(), context = new Map<string, number>();
  const excluded = new Set([...(input.hidden || []), ...(options.seeds || []).map(musicKey)]);
  const artistWeights = new Map<string, number>();
  for (const artist of [...(input.artists || []), ...(input.follows || [])]) artistWeights.set(artist, 1);
  // Learn an artist's musical range from their recordings, never from their
  // name or nationality. Balance artists with very different catalog sizes.
  for (const artist of artistWeights.keys()) {
    const songs = [...lookup.values()].filter(c => c.username === artist).sort((a, b) => engagementCount(b.track) - engagementCount(a.track)).slice(0, 15);
    for (const song of songs) add(taste, song.features, 2 / songs.length);
  }
  for (const sound of input.sounds || []) if (STYLE_FEATURES[sound]) taste.set(STYLE_FEATURES[sound], 2);
  const languageKeys = (input.languages || []).flatMap(id => [`language:${id}`, `origin-language:${id}`]);
  const sceneKeys = (input.scenes || []).map(id => `scene:${id}`);
  for (const feature of [...languageKeys, ...sceneKeys]) taste.set(feature, 3);
  const signal = (ref: MusicRef, weight: number, target = taste) => { const c = lookup.get(musicKey(ref)); if (c) add(target, c.features, weight); };
  for (const ref of input.liked || []) { signal(ref, 3); artistWeights.set(ref.username, Math.min(2, (artistWeights.get(ref.username) || 0) + 0.25)); }
  for (const ref of input.saved || []) signal(ref, 2);
  // Old repeated events are collapsed by playback ID before learning. A loop
  // cannot multiply evidence without bound, and automatic listening is weaker.
  const dailyCounts = new Map<string, number>(), seen = new Map<string, number>(), skips = new Map<string, number>();
  const events = [...new Map((input.learning === false ? [] : input.events || []).filter(e => validListeningEvent(e, now)).map(e => [e.id, e])).values()].sort((a, b) => b.at - a.at);
  for (const e of events) {
    const key = musicKey(e), age = Math.max(0, now - e.at), day = `${key}:${Math.floor(e.at / 86400000)}`;
    seen.set(key, Math.min(seen.get(key) ?? Infinity, age));
    const count = dailyCounts.get(day) || 0; dailyCounts.set(day, count + 1); if (count >= 3) continue;
    const qualified = e.heardMs >= Math.min(10000, e.durationMs * 0.4);
    const early = e.reason === 'skip' && e.heardMs >= 2000 && e.coverage < 0.25;
    if (early) skips.set(key, (skips.get(key) || 0) + Math.exp(-age / (14 * 86400000)));
    const weight = early ? -0.3 : qualified ? (e.coverage >= 0.8 ? 1.5 : 0.6) * (e.manual ? 1 : 0.4) : 0;
    if (weight > 0) artistWeights.set(e.username, Math.min(2, (artistWeights.get(e.username) || 0) + 0.15 * weight * Math.exp(-age / (30 * 86400000))));
    signal(e, weight * Math.exp(-age / (30 * 86400000)));
    if (age < 86400000 && weight > 0) signal(e, weight * Math.exp(-age / (6 * 3600000)), recent);
  }
  const genericName = /^(my playlist\s*#?\d*|playlist\s*\d*|liked songs)$/i.test((options.name || '').trim());
  const named = genericName ? [] : metadataProfile({ title: options.name }).tags;
  for (const tag of named) context.set(tag.key, 4);
  for (const ref of options.seeds || []) signal(ref, 2 / Math.max(1, options.seeds!.length), context);
  const audioSeeds = [...(options.seeds || []), ...(input.liked || []), ...events.filter(e => e.coverage >= 0.8)].slice(0, 30).flatMap(ref => lookup.get(musicKey(ref))?.track.music?.embedding || []);
  const audioMatch = (track: MusicTrack) => {
    const embedding = track.music?.embedding;
    if (!policy.audioEnabled || !embedding) return 0;
    let best = 0;
    for (const other of audioSeeds) {
      if (other.model !== embedding.model || other.values.length !== embedding.values.length) continue;
      let dot = 0, a = 0, b = 0;
      for (let i = 0; i < other.values.length; i++) { dot += other.values[i] * embedding.values[i]; a += other.values[i] ** 2; b += embedding.values[i] ** 2; }
      if (a && b) best = Math.max(best, clamp(dot / Math.sqrt(a * b)));
    }
    return best;
  };
  const primary = ['origin-language:', 'language:', 'scene:', 'instrument:', 'genre:', 'style:', 'mood:', 'format:'].map(prefix => [...context.keys()].filter(k => k.startsWith(prefix))).find(group => group.length) || [];
  let candidates = catalog.filter(c => !excluded.has(c.key) && eligibleMusic(c.track));
  if (options.home) candidates = regionalHomePool(candidates, input);
  // Playlist context is authoritative. Do not fill an acoustic playlist with
  // unrelated high-like remixes simply because the listener also likes remixes.
  if (primary.length && candidates.some(c => primary.some(k => c.features.has(k)))) candidates = candidates.filter(c => primary.some(k => c.features.has(k)));
  const preferred = [...languageKeys, ...sceneKeys];
  // Language choices are preferences, not an exclusive filter. A small Hindi
  // catalog must not trap a listener in a three-song autoplay loop.
  if (!primary.length && !preferred.length && taste.size && candidates.some(c => overlap(taste, c.features) > 0.1)) candidates = candidates.filter(c => overlap(taste, c.features) > 0.1 || artistWeights.has(c.username));
  const maxLikes = Math.max(1001, ...candidates.map(c => Math.max(0, engagementCount(c.track))));
  const ranked = candidates.map(c => {
    const affinity = clamp((policy.audioEnabled && audioSeeds.length ? 0.6 : 0.8) * overlap(taste, c.features) + (policy.audioEnabled && audioSeeds.length ? 0.2 * audioMatch(c.track) : 0) + 0.2 * Math.min(1, artistWeights.get(c.username) || 0));
    const contextual = context.size ? overlap(context, c.features) : overlap(recent, c.features);
    const popularity = Math.log1p(Math.max(0, engagementCount(c.track))) / Math.log1p(maxLikes);
    const last = seen.get(c.key), novelty = last === undefined ? 1 : clamp(last / (7 * 86400000));
    const published = Date.parse(c.track.publishedAt || ''), freshness = Number.isFinite(published) ? Math.exp(-Math.max(0, now - published) / (30 * 86400000)) : 0;
    const repeatPenalty = last !== undefined && last < 30 * 60000 ? 0.5 : 0;
    const score = policy.popularity * popularity + policy.affinity * affinity + policy.context * contextual + policy.discovery * (0.7 * novelty + 0.3 * freshness) - repeatPenalty - Math.min(0.6, (skips.get(c.key) || 0) * 0.2);
    const jitter = random(c.key, seed);
    return { ...c, score, jitter, exploration: novelty * 0.4 + affinity * 0.2 + popularity * 0.2 + jitter * 0.2, reason: preferred.some(k => c.features.has(k)) ? 'Matches your music preferences' : affinity > 0.2 ? 'Based on your favorite covers' : 'Popular with listeners' };
  });
  const result: typeof ranked = [], counts = new Map<string, number>(), selected = new Set<string>();
  const limit = Math.min(Math.max(0, options.limit ?? 30), ranked.length);
  while (result.length < limit) {
    const explore = policy.exploreEvery > 0 && (result.length + 1) % policy.exploreEvery === 0;
    const previous = result.at(-1)?.username;
    let available = ranked.filter(c => !selected.has(c.key));
    if (!primary.length && preferred.length && !explore) {
      const matches = available.filter(c => preferred.some(k => c.features.has(k)));
      if (matches.length) available = matches;
    }
    // Soft diversity remains feasible for small language catalogs.
    // Only the winner is needed. Re-sorting thousands of songs for each slot
    // blocked the mobile JS thread on every listening update.
    let next: typeof ranked[number] | undefined, best = -Infinity;
    for (const candidate of available) {
      const value = (explore ? candidate.exploration : candidate.score) - (counts.get(candidate.username) || 0) * 0.18 - (previous === candidate.username ? 0.2 : 0) + candidate.jitter * 0.025;
      if (!next || value > best || value === best && (engagementCount(candidate.track) > engagementCount(next.track) || engagementCount(candidate.track) === engagementCount(next.track) && candidate.key.localeCompare(next.key) < 0)) {
        next = candidate; best = value;
      }
    }
    if (!next) break;
    result.push(next); selected.add(next.key); counts.set(next.username, (counts.get(next.username) || 0) + 1);
  }
  return result;
}
