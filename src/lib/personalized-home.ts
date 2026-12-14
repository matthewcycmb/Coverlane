import type { Playlist, Track } from './types';
import { trendingTracks, popularArtists } from './home-feed.ts';
import { buildRecommendationCatalog, type RecommendationCatalog } from './playlist-recommendations.ts';
import { coverStyle, coverStyleId } from './cover-styles.ts';

type Preferences = { artists?: string[]; sounds?: string[]; follows?: string[]; liked?: { username: string; trackId: string }[] };
export type PersonalMix = Playlist & { key: string; description: string; color?: string };
const featureCatalogs = new WeakMap<Playlist[], RecommendationCatalog>();
export function personalizedHome(creators: Playlist[], preferences: Preferences, session = 0, preparedCatalog?: RecommendationCatalog) {
  const pool = trendingTracks(creators, session);
  const available = new Map(creators.filter(a => pool.some(t => t.creatorUsername === a.username)).map(a => [a.username, a]));
  const chosen = [...new Set([...(preferences.artists || []), ...(preferences.follows || [])])].flatMap(id => available.get(id) || []);
  const likedArtists = [...new Set((preferences.liked || []).map(t => t.username))].flatMap(id => available.get(id) || []);
  const artists = chosen.length ? chosen : likedArtists.length ? likedArtists : popularArtists(creators).slice(0, 6);
  const base = { createdAt: '', updatedAt: '' };
  const mixes: PersonalMix[] = artists.map(artist => ({ ...base, key: `artist:${artist.username}`, username: `mix:artist:${artist.username}`, name: `${artist.name} Mix`, avatar: artist.avatar, description: `Covers from ${artist.name}.\nPicked for your first listen.`, tracks: pool.filter(t => t.creatorUsername === artist.username) }));
  // Restrict feature analysis to the same top-fifteen pool used by Home playback.
  let catalog = preparedCatalog ?? featureCatalogs.get(creators);
  if (!catalog) { catalog = buildRecommendationCatalog(creators.map(a => ({ ...a, tracks: pool.filter(t => t.creatorUsername === a.username) }))); featureCatalogs.set(creators, catalog); }
  const selected = new Set(artists.map(a => a.username));
  const covers: PersonalMix[] = [...new Set((preferences.sounds || []).map(coverStyleId))].flatMap(id => {
    const style = coverStyle(id);
    if (!style) return [];
    const matches = new Set(catalog.songs.filter(s => s.features.has(style.feature)).map(s => `${s.ref.username}:${s.ref.trackId}`));
    const tracks = pool.filter(t => matches.has(`${t.creatorUsername}:${t.id}`));
    // Favor selected artists without excluding other creators in the same style.
    tracks.sort((a, b) => Number(selected.has(b.creatorUsername!)) - Number(selected.has(a.creatorUsername!)));
    return tracks.length ? [{ ...base, key: `style:${id}`, username: `mix:style:${id}`, name: style.name, color: style.color, avatar: tracks[0].artwork, tracks, description: `Your ${style.name.toLowerCase()} selection` }] : [];
  });
  const preferred = new Set(covers.flatMap(mix => mix.tracks.map(t => `${t.creatorUsername}:${t.id}`)));
  const firstListen: Track[] = pool.filter(t => selected.has(t.creatorUsername!) || preferred.has(`${t.creatorUsername}:${t.id}`));
  return { artists, mixes, covers, firstListen };
}
