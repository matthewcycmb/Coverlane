import type { Creator, Track } from "./types";
import { comparePopularity, engagementCount } from "../lib/engagement.mjs";

export type HomePreferences = { artists?: string[]; sounds?: string[]; hidden?: string[] };
export type HomeMix = { key: string; name: string; description: string; artwork: string; tracks: Track[] };
const key = (t: Track) => `${t.username}/${t.id}`;

function freshOrder<T>(items: T[], seed: number): T[] {
  if (items.length < 2) return [...items];
  const lead = ((seed % items.length) + items.length) % items.length;
  const rest = items.filter((_, i) => i !== lead);
  let state = seed | 0;
  for (let i = rest.length - 1; i > 0; i--) {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    const j = (state >>> 0) % (i + 1);
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [items[lead], ...rest];
}

// The web catalog intentionally omits audio URLs. Its publication rules are
// enforced by the server; Home uses the same top-fifteen-per-artist limit.
export function homeFeed(creators: Creator[], preferences: HomePreferences, likes: string[], follows: string[], seed: number, ranked: string[] = []) {
  const hidden = new Set(preferences.hidden || []);
  const top = new Map(creators.map(p => [p.username, [...p.tracks].sort(comparePopularity).slice(0, 15).filter(t => !hidden.has(key(t)))]));
  const artists = creators.filter(p => top.get(p.username)?.length).sort((a, b) =>
    (b.discoveryEngagement ?? b.tracks.reduce((n, t) => n + Math.max(0, engagementCount(t)), 0)) - (a.discoveryEngagement ?? a.tracks.reduce((n, t) => n + Math.max(0, engagementCount(t)), 0)) || a.username.localeCompare(b.username));
  const buckets = freshOrder(artists, seed).map((p, i) => freshOrder(top.get(p.username)!, seed + i));
  const pool = Array.from({ length: 15 }, (_, row) => buckets.flatMap(list => list[row] || [])).flat();
  let discovery = pool;
  const order = new Map(ranked.map((id, i) => [id, i]));
  if (ranked.length) {
    const rankedTracks = discovery.filter(t => order.has(key(t))).sort((a, b) => order.get(key(a))! - order.get(key(b))!);
    if (rankedTracks.length) discovery = rankedTracks;
  }
  const selected = [...new Set([...(preferences.artists || []), ...follows])].flatMap(id => artists.find(p => p.username === id) || []);
  const liked = [...new Set(likes.map(id => id.split("/")[0]))].flatMap(id => artists.find(p => p.username === id) || []);
  const chosen = selected.length ? selected : liked.length ? liked : artists.slice(0, 6);
  const ordered = (tracks: Track[]) => [...tracks].sort((a, b) => (order.get(key(a)) ?? 1000) - (order.get(key(b)) ?? 1000));
  const mixes: HomeMix[] = chosen.map(p => ({ key: `artist:${p.username}`, name: `${p.name} Mix`, artwork: p.avatar, tracks: ordered(pool.filter(t => t.username === p.username)), description: `Covers from ${p.name}. Picked for your first listen.` }));
  const styles: Record<string, [string, RegExp]> = {
    guitar: ["Guitar covers", /guitar|guitarra|guitare|기타|일렉|吉他|🎸/iu],
    acoustic: ["Acoustic", /acoustic|unplugged|어쿠스틱/iu],
    remix: ["Remixes", /remix|mashup|混音/iu],
    indie: ["Indie", /indie|alternative|bedroompop/iu],
    pop: ["Pop covers", /\bpop\b|popmusic|kpop|k-pop|jpop/iu],
    late: ["Late night", /chill|lofi|lo-fi|relax|study|sleep|late night|night drive/iu],
    rock: ["Rock", /\brock\b|rockmusic|metal|punk|grunge/iu],
    mashup: ["Mashups", /mashup|mash up/iu],
    chill: ["Chill", /chill|lofi|lo-fi|relax|study|sleep|late night|night drive/iu],
    piano: ["Piano", /piano|keyboard|피아노|钢琴|鋼琴|🎹/iu],
    rnb: ["R&B", /\brnb\b|r&b|rhythm and blues|neosoul/iu],
  };
  const covers: HomeMix[] = [...new Set((preferences.sounds || []).map(s => s === "electric" ? "guitar" : s === "remixes" ? "remix" : s))].flatMap(id => {
    const style = styles[id];
    if (!style) return [];
    const selectedArtists = new Set(chosen.map(p => p.username));
    const tracks = ordered(pool.filter(t => style[1].test(`${t.title} ${creators.find(p => p.username === t.username)?.biography || ""}`))).sort((a, b) => Number(selectedArtists.has(b.username)) - Number(selectedArtists.has(a.username)));
    return tracks.length ? [{ key: `style:${id}`, name: style[0], artwork: tracks[0].artwork, tracks, description: `Your ${style[0].toLowerCase()} selection` }] : [];
  });
  return { artists, discovery, mixes, covers };
}
