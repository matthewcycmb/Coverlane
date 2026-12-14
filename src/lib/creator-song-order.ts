import type { Track } from './types';

export const creatorSongOrders = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'likes', label: 'Most liked' },
] as const;
export type CreatorSongOrder = typeof creatorSongOrders[number]['value'];

export function sortCreatorSongs(tracks: readonly Track[], order: CreatorSongOrder): Track[] {
  const date = (track: Track) => track.publishedAt ? Date.parse(track.publishedAt) : NaN;
  const compare = (a: number, b: number, ascending = false) => {
    if (!Number.isFinite(a)) return Number.isFinite(b) ? 1 : 0;
    if (!Number.isFinite(b)) return -1;
    return ascending ? a - b : b - a;
  };
  return [...tracks].sort((a, b) => order === 'likes'
    ? compare(a.likeCount ?? NaN, b.likeCount ?? NaN) || compare(date(a), date(b))
    : compare(date(a), date(b), order === 'oldest'));
}
