import { discoveryTracks } from './discovery.ts';
import { comparePopularity } from './ranking.ts';
import type { Playlist, Track } from './types';
import { meetsImportMinimum } from '../../supabase/functions/_shared/catalog.mjs';
const eligible = (track: Track) => meetsImportMinimum(track) && (!track.publication || track.publication.status === 'published');

const score = (tracks: Track[]) => tracks.reduce((sum, track) => sum + (track.likeCount || 0), 0);

function shuffled<T>(items: T[], seed: number): T[] {
  const result = [...items]; let state = seed | 0;
  for (let i = result.length - 1; i > 0; i--) {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    const j = (state >>> 0) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Rotate the lead card as well as shuffling the rest, so consecutive app
// sessions cannot accidentally start with the same card in an unchanged pool.
function freshOrder<T>(items: T[], seed: number): T[] {
  if (items.length < 2) return [...items];
  const lead = ((seed % items.length) + items.length) % items.length;
  return [items[lead], ...shuffled(items.filter((_, i) => i !== lead), seed)];
}

// Home still recommends only each creator's top fifteen. The visible shelf and
// continuous playback queue share the same order and creator-qualified IDs.
const homePools = new WeakMap<Playlist[], { ranked: Track[]; session?: number; ordered?: Track[] }>();
export function trendingTracks(creators: Playlist[], session?: number): Track[] {
  let cached = homePools.get(creators);
  if (!cached) {
    cached = { ranked: discoveryTracks(creators, 0).sort(comparePopularity) };
    homePools.set(creators, cached);
  }
  const { ranked } = cached;
  if (session === undefined) return ranked;
  if (cached.session === session && cached.ordered) return cached.ordered;
  const groups = new Map<string, Track[]>();
  for (const track of ranked) {
    const group = groups.get(track.creatorUsername!) || [];
    group.push(track); groups.set(track.creatorUsername!, group);
  }
  const buckets = freshOrder([...groups.values()], session).map((tracks, i) => freshOrder(tracks, session + i));
  const result: Track[] = [];
  for (let row = 0; buckets.some(bucket => row < bucket.length); row++) {
    for (const bucket of buckets) if (bucket[row]) result.push(bucket[row]);
  }
  cached.session = session; cached.ordered = result;
  return result;
}

export type PopularPlaylist = {
  key: string; username: string; creatorPlaylistId?: string; name: string;
  artistName: string; artwork: string | null; trackCount: number; likes: number;
};

// These are public catalog playlists, never another listener's private library.
export function popularPlaylists(creators: Playlist[], session?: number): PopularPlaylist[] {
  const ranked = creators.flatMap(creator => {
    const tracks = creator.tracks.filter(eligible).sort(comparePopularity);
    if (!tracks.length) return [];
    const cards: PopularPlaylist[] = [{ key: creator.username, username: creator.username,
      name: creator.playlistName || creator.name, artistName: creator.name,
      artwork: tracks[0]?.artwork || creator.avatar, trackCount: tracks.length, likes: score(tracks) }];
    for (const playlist of creator.creatorPlaylists || []) {
      const included = tracks.filter(track => playlist.trackIds.includes(track.id));
      if (!included.length) continue;
      cards.push({ key: `${creator.username}/${playlist.id}`, username: creator.username,
        creatorPlaylistId: playlist.id, name: playlist.name, artistName: creator.name,
        artwork: included[0]?.artwork || creator.avatar, trackCount: included.length, likes: score(included) });
    }
    return cards;
  }).sort((a, b) => b.likes - a.likes || a.key.localeCompare(b.key));
  return session === undefined ? ranked : freshOrder(ranked, session);
}

export function popularArtists(creators: Playlist[]): Playlist[] {
  return creators.map(creator => ({ creator, likes: score(creator.tracks.filter(eligible)) }))
    .filter(item => item.likes > 0)
    .sort((a, b) => b.likes - a.likes || a.creator.username.localeCompare(b.creator.username))
    .map(item => item.creator);
}
