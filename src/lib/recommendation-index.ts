import type { Playlist } from './types';
import { buildRecommendationCatalog, type RecommendationCatalog } from './playlist-recommendations.ts';

const empty: RecommendationCatalog = { songs: [], byKey: new Map(), frequencies: new Map() };
type Schedule = (work: () => void) => void;
// Idle callbacks can run back-to-back while a native video is playing. Leave
// a real event-loop turn between slices so touches, timers and player transitions
// are not queued behind the whole catalog.
const idle: Schedule = work => { setTimeout(work, 16); };

// Shared by playlist screens. Never parse the entire catalog during a render or
// navigation event. A catalog replacement gets a new index, including removals.
export class RecommendationIndex {
  private snapshot = empty;
  private listeners = new Set<() => void>();
  private started = false;
  private cancelWork?: () => void;
  private creators: Playlist[];
  private schedule: Schedule;
  constructor(creators: Playlist[], schedule: Schedule = idle) { this.creators = creators; this.schedule = schedule; }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener); this.start();
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) this.cancelWork?.();
    };
  };
  start() {
    if (this.started) return;
    this.started = true;
    let cancelled = false;
    this.cancelWork = () => { cancelled = true; this.started = false; this.cancelWork = undefined; };
    const result: RecommendationCatalog = { songs: [], byKey: new Map(), frequencies: new Map() };
    let artistIndex = 0, offset = 0;
    const work = () => {
      if (cancelled) return;
      const start = performance.now(); let count = 0;
      while (artistIndex < this.creators.length && count < 24 && performance.now() - start < 4) {
        const artist = this.creators[artistIndex];
        // Measure after each song: a batch of 24 multilingual captions can
        // exceed the budget by many frames on Hermes.
        const part = buildRecommendationCatalog([{ ...artist, tracks: artist.tracks.slice(offset, offset + 1) }]);
        for (const [key, candidate] of part.byKey) {
          if (result.byKey.has(key)) continue;
          // Keep the real creator's full playlist for playback from a suggestion.
          const song = { ...candidate, artist };
          result.byKey.set(key, song); result.songs.push(song);
          for (const token of song.features.keys()) result.frequencies.set(token, (result.frequencies.get(token) || 0) + 1);
        }
        offset++; count++;
        if (offset >= artist.tracks.length) { artistIndex++; offset = 0; }
      }
      if (artistIndex < this.creators.length) this.schedule(work);
      else { this.cancelWork = undefined; this.snapshot = result; this.listeners.forEach(listener => listener()); }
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
