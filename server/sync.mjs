export class CreatorSync {
  constructor(store, importer, { intervalMs = 60 * 60 * 1000, now = () => Date.now(), externallyManaged = () => false } = {}) {
    this.store = store; this.importer = importer; this.intervalMs = intervalMs; this.now = now; this.externallyManaged = externallyManaged; this.running = false;
  }
  async tick() {
    if (this.running || this.importer.active) return;
    const now = this.now();
    const playlist = Object.values(this.store.data.playlists).filter(p => p.sync?.enabled && !this.externallyManaged(p) && (!p.sync.nextCheckAt || Date.parse(p.sync.nextCheckAt) <= now))
      .sort((a, b) => (a.sync.nextCheckAt || '').localeCompare(b.sync.nextCheckAt || ''))[0];
    if (!playlist) return;
    this.running = true;
    const sync = playlist.sync;
    try {
      sync.lastAttemptAt = new Date(now).toISOString(); sync.state = 'checking'; this.store.save();
      const job = this.importer.start(playlist.username, { incremental: true });
      await this.importer.completion;
      sync.state = job.status === 'complete' ? 'ready' : 'needs_attention';
      sync.message = job.message;
      if (sync.state === 'ready') { sync.lastCheckedAt = new Date(this.now()).toISOString(); sync.failures = 0; }
      else sync.failures = (sync.failures || 0) + 1;
    } catch (error) { sync.state = 'needs_attention'; sync.message = error.message; sync.failures = (sync.failures || 0) + 1; }
    finally {
      sync.nextCheckAt = new Date(this.now() + Math.min(this.intervalMs * 2 ** (sync.failures || 0), 24 * 3600000)).toISOString();
      this.store.save(); this.running = false;
    }
  }
  start() { this.timer = setInterval(() => { void this.tick(); }, 60000); this.timer.unref(); void this.tick(); }
  stop() { clearInterval(this.timer); }
}
