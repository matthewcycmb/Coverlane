export type ArtworkPriority = 'high' | 'normal' | 'low';
type Job = { id: number; priority: ArtworkPriority; start: () => void; running: boolean };
const rank = { high: 0, normal: 1, low: 2 };

// Native image priority is best-effort and cannot undo 100 already-started
// downloads. Admit a small batch before handing work to the native cache/loader.
export class ArtworkQueue {
  private jobs = new Map<number, Job>();
  private nextId = 0;
  private scheduled = false;
  private readonly limit: number;
  private readonly defer: (run: () => void) => void;
  constructor(limit = 4, defer: (run: () => void) => void = run => queueMicrotask(run)) { this.limit = limit; this.defer = defer; }
  request(priority: ArtworkPriority, start: () => void) {
    const id = ++this.nextId;
    this.jobs.set(id, { id, priority, start, running: false });
    this.schedule();
    const finish = () => { if (this.jobs.delete(id)) this.schedule(); };
    return { finish, cancel: finish, prioritize: (value: ArtworkPriority) => {
      const job = this.jobs.get(id); if (job) { job.priority = value; this.schedule(); }
    } };
  }
  private schedule() {
    if (this.scheduled) return;
    this.scheduled = true;
    this.defer(() => {
      this.scheduled = false;
      let available = this.limit - [...this.jobs.values()].filter(j => j.running).length;
      const waiting = [...this.jobs.values()].filter(j => !j.running).sort((a, b) => rank[a.priority] - rank[b.priority] || a.id - b.id);
      for (const job of waiting) {
        if (available <= 0) break;
        if (!this.jobs.has(job.id)) continue;
        available--; job.running = true; job.start();
      }
    });
  }
}

export const artworkQueue = new ArtworkQueue();
