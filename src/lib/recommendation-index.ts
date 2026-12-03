import type { Playlist } from './types';
import { buildRecommendationCatalog, type RecommendationCatalog } from './playlist-recommendations.ts';

const empty: RecommendationCatalog = { songs: [], byKey: new Map(), frequencies: new Map() };
type Schedule = (work: () => void) => void;
const idle: Schedule = work => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: 1000 });
  else setTimeout(work, 0);
};

// Shared by playlist screens. Never parse the entire catalog during a render or
// navigation event. A catalog replacement gets a new index, including removals.
export class RecommendationIndex {
  private snapshot = empty;
  private listeners = new Set<() => void>();
  private started = false;
  private creators: Playlist[];
  private schedule: Schedule;
  constructor(creators: Playlist[], schedule: Schedule = idle) { this.creators = creators; this.schedule = schedule; }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener); this.start();
    return () => { this.listeners.delete(listener); };
  };
  start() {
    if (this.started) return;
    this.started = true;
    const result: RecommendationCatalog = { songs: [], byKey: new Map(), frequencies: new Map() };
    let artistIndex = 0, offset = 0;
    const work = () => {
      const start = performance.now(); let chunks = 0;
      while (artistIndex < this.creators.length && chunks < 4 && performance.now() - start < 4) {
        const artist = this.creators[artistIndex];
        const part = buildRecommendationCatalog([{ ...artist, tracks: artist.tracks.slice(offset, offset + 24) }]);
        for (const [key, candidate] of part.byKey) {
          if (result.byKey.has(key)) continue;
          // Keep the real creator's full playlist for playback from a suggestion.
          const song = { ...candidate, artist };
          result.byKey.set(key, song); result.songs.push(song);
          for (const token of song.features.keys()) result.frequencies.set(token, (result.frequencies.get(token) || 0) + 1);
        }
        offset += 24; chunks++;
        if (offset >= artist.tracks.length) { artistIndex++; offset = 0; }
      }
      if (artistIndex < this.creators.length) this.schedule(work);
      else { this.snapshot = result; this.listeners.forEach(listener => listener()); }
    };
    this.schedule(work);
  }
}
const indexes = new WeakMap<Playlist[], RecommendationIndex>();
export function recommendationIndex(creators: Playlist[]) {
  let index = indexes.get(creators);
  if (!index) { index = new RecommendationIndex(creators); indexes.set(creators, index); }
  return index;
}
