import { VideoSync, type CoverVideo } from './videoSync.ts';

type ReleasableVideo = CoverVideo & { release: () => void };
type Entry<V> = { video: V; sync: VideoSync; users: Map<symbol, number | null>; listeners: Set<() => void>; timer?: ReturnType<typeof setTimeout>; retryTimer?: ReturnType<typeof setTimeout>; attempts: number; reloading: boolean };

// Reuse prepared decoders across navigation; Android requires only one visible
// VideoView per decoder. Larger covers take precedence over list thumbnails.
export class CoverVideoPool<V extends ReleasableVideo> {
  private entries = new Map<string, Entry<V>>();
  private create: (source: string) => V;
  private graceMs: number;
  private reload?: (video: V, source: string) => Promise<void>;
  private retryMs: number;
  private audioPriority = false;
  constructor(create: (source: string) => V, graceMs = 2500, reload?: (video: V, source: string) => Promise<void>, retryMs = 500) {
    this.create = create; this.graceMs = graceMs; this.reload = reload; this.retryMs = retryMs;
  }
  setAudioPriority(busy: boolean) {
    this.audioPriority = busy;
    if (busy) for (const [source, entry] of this.entries) if (!entry.users.size) this.dispose(source, entry);
  }
  acquire(source: string, priority: number | null) {
    let entry = this.entries.get(source);
    if (!entry) {
      if (this.entries.size >= 3) for (const [key, value] of this.entries) if (!value.users.size) this.dispose(key, value);
      const video = this.create(source);
      entry = { video, sync: new VideoSync(video), users: new Map(), listeners: new Set(), attempts: 0, reloading: false };
      this.entries.set(source, entry);
    }
    const current = entry;
    clearTimeout(current.timer);
    const key = Symbol(source);
    current.users.set(key, priority);
    const owner = () => {
      let selected: symbol | undefined, best = -Infinity;
      for (const [id, rank] of current.users) if (rank !== null && rank >= best) { best = rank; selected = id; }
      return selected;
    };
    const notify = () => current.listeners.forEach(listener => listener());
    notify();
    let released = false;
    return {
      video: current.video, sync: current.sync,
      retry: () => { if (!released && owner() === key) this.retry(source, current); },
      visible: () => !released && owner() === key,
      subscribe: (listener: () => void) => { current.listeners.add(listener); return () => { current.listeners.delete(listener); }; },
      release: () => {
        if (released) return;
        released = true;
        current.users.delete(key);
        if (!owner()) { current.sync.suspend(); clearTimeout(current.retryTimer); current.retryTimer = undefined; }
        notify();
        if (!current.users.size) {
          if (this.audioPriority) this.dispose(source, current);
          else current.timer = setTimeout(() => this.dispose(source, current), this.graceMs);
        }
      },
    };
  }
  private retry(source: string, entry: Entry<V>) {
    if (!this.reload || this.entries.get(source) !== entry || entry.video.status !== 'error' || entry.attempts >= 2 || entry.retryTimer || entry.reloading || ![...entry.users.values()].some(rank => rank !== null)) return;
    entry.retryTimer = setTimeout(() => {
      entry.retryTimer = undefined;
      if (this.entries.get(source) !== entry || ![...entry.users.values()].some(rank => rank !== null)) return;
      entry.attempts++;
      entry.reloading = true;
      entry.sync.suspend();
      // Recover through the same player so ownership stays valid during a
      // Home/full-player handoff. A replacement cannot autoplay after release.
      void this.reload!(entry.video, source).catch(() => {}).finally(() => {
        entry.reloading = false;
        if (this.entries.get(source) === entry) this.retry(source, entry);
      });
    }, this.retryMs * 2 ** entry.attempts);
  }
  private dispose(source: string, entry: Entry<V>) {
    clearTimeout(entry.timer);
    clearTimeout(entry.retryTimer);
    entry.video.release();
    this.entries.delete(source);
  }
}
