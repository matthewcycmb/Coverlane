import type { Playlist, Track } from './types';
import { comparePopularity } from './ranking.ts';
import { meetsImportMinimum } from '../../supabase/functions/_shared/catalog.mjs';

export const RECOMMENDATIONS_PER_CREATOR = 15;

function hash(text: string, seed: number) {
  let value = seed;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

// Rank within each creator before shuffling the combined pool. Never mutate the
// full catalog: every eligible song remains available in its creator's playlist.
export function discoveryTracks(creators: Playlist[], seed: number): Track[] {
  return creators.flatMap(creator => {
    const unique = new Map(creator.tracks.map(track => [track.id, track]));
    return [...unique.values()]
      .filter(track => meetsImportMinimum(track) && (!track.publication || track.publication.status === 'published'))
      .sort(comparePopularity)
      .slice(0, RECOMMENDATIONS_PER_CREATOR)
      .map(track => ({ ...track, creatorUsername: creator.username }));
  }).map(track => ({ track, key: `${track.creatorUsername}:${track.id}`, order: hash(`${track.creatorUsername}:${track.id}`, seed) }))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))
    .map(item => item.track);
}
