import { contentWebURL, parseContentLink, type ContentDestination } from '../../website/shared/content-links.ts';

export const CONTENT_INTENT_KEY = 'coverlane.pending-content.v1';
const lifetime = 7 * 86400000;
export type ContentIntent = { id: string; url: string; savedAt: number; destination: ContentDestination };
type Storage = { get: (key: string) => string | null; set: (key: string, value: string) => void };

export class ContentIntentStore {
  private current: ContentIntent | null = null;
  private loaded = false;
  private listeners = new Set<() => void>();
  private storage: Storage;
  private now: () => number;
  constructor(storage: Storage, now = () => Date.now()) { this.storage = storage; this.now = now; }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const saved = JSON.parse(this.storage.get(CONTENT_INTENT_KEY) || 'null');
        const destination = saved && typeof saved.url === 'string' ? parseContentLink(saved.url) : null;
        if (destination && typeof saved.id === 'string' && Number.isFinite(saved.savedAt) && saved.savedAt <= this.now() && this.now() - saved.savedAt < lifetime) this.current = { ...saved, destination, url: contentWebURL(destination) };
      } catch { /* A corrupt local preference must never block startup. */ }
    }
    return this.current;
  };
  remember = (input: string) => {
    const destination = parseContentLink(input);
    if (!destination) return null;
    this.loaded = true;
    this.current = { id: `${this.now()}-${Math.random().toString(36).slice(2)}`, savedAt: this.now(), destination, url: contentWebURL(destination) };
    this.persist();
    return this.current;
  };
  clear = (id: string) => {
    if (this.getSnapshot()?.id !== id) return;
    this.current = null; this.persist();
  };
  private persist() {
    try { this.storage.set(CONTENT_INTENT_KEY, JSON.stringify(this.current)); } catch { /* Keep the current session usable if disk storage is unavailable. */ }
    this.listeners.forEach(listener => listener());
  }
}
