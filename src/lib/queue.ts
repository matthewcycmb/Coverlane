import type { Track } from './types';

export const audioKey = (track: Track) => `${track.creatorUsername || ''}:${track.id}`;
export function shuffleTracks(tracks: Track[], random = Math.random): Track[] {
  const result = [...tracks];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
export function orderFromSelection(tracks: Track[], index: number, shuffled: boolean): { tracks: Track[]; index: number } {
  if (!shuffled) return { tracks, index };
  return { tracks: [tracks[index], ...shuffleTracks(tracks.filter((_, i) => i !== index))], index: 0 };
}
export function upcomingOrder(queue: Track[], currentIndex: number, original: Track[], shuffled: boolean): Track[] {
  const prefix = queue.slice(0, currentIndex + 1);
  const previous = new Set(prefix.map(audioKey));
  const remaining = original.filter(track => !previous.has(audioKey(track)));
  return [...prefix, ...(shuffled ? shuffleTracks(remaining) : remaining)];
}
