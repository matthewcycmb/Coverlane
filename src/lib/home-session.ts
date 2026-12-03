type Storage = { get: (key: string) => string | null; set: (key: string, value: string) => void };
const key = 'coverlane.home-session.v1';

// Shared by the mounted library, not individual tabs. iOS briefly becomes
// inactive for system sheets; only a real background visit refreshes Home.
export class HomeFeedSession {
  seed = 0;
  private backgrounded: boolean;
  private storage: Storage;
  constructor(storage: Storage, state: string | null | undefined) {
    this.storage = storage;
    this.backgrounded = state === 'background';
    try { this.seed = Number(storage.get(key)) || 0; } catch { /* Storage can be unavailable in a browser. */ }
    this.advance();
  }
  private advance() {
    this.seed = (Number.isSafeInteger(this.seed) && this.seed >= 0 ? this.seed : 0) % 2_000_000_000 + 1;
    try { this.storage.set(key, String(this.seed)); } catch { /* The current session still refreshes in memory. */ }
  }
  change(state: string) {
    if (state === 'background') this.backgrounded = true;
    if (state === 'active' && this.backgrounded) { this.backgrounded = false; this.advance(); }
    return this.seed;
  }
}
