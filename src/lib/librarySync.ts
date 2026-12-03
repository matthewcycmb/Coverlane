import { isImporting, type Library } from './types';

const refreshInterval = 30_000;
type Timer = ReturnType<typeof setTimeout> | number;
type Options = {
  load: () => Promise<Library>;
  onData: (library: Library) => void;
  onError: (error: Error) => void;
  now?: () => number;
  later?: (callback: () => void, delay: number) => Timer;
  cancel?: (timer: Timer) => void;
};

// One request shared by launch, foreground, pull-to-refresh and retry. Schedule
// after completion, so slow/offline connections never create a request backlog.
export class LibrarySync {
  private active = true;
  private stopped = false;
  private pending: Promise<void> | undefined;
  private timer: Timer | undefined;
  private lastSuccess = -Infinity;
  private failures = 0;
  private importing = false;
  private readonly now;
  private readonly later;
  private readonly cancel;
  constructor(private readonly options: Options) {
    this.now = options.now || Date.now;
    this.later = options.later || ((callback, delay) => setTimeout(callback, delay));
    this.cancel = options.cancel || (timer => clearTimeout(timer));
  }
  private clearTimer() {
    if (this.timer !== undefined) this.cancel(this.timer);
    this.timer = undefined;
  }
  private schedule(delay: number) {
    this.clearTimer();
    if (this.active && !this.stopped) this.timer = this.later(() => { void this.refresh(); }, delay);
  }
  refresh(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.pending) return this.pending;
    this.clearTimer();
    this.pending = this.options.load().then(data => {
      if (this.stopped) return;
      this.failures = 0; this.lastSuccess = this.now();
      this.importing = data.jobs.some(isImporting);
      this.options.onData(data);
    }).catch(error => {
      if (this.stopped) return;
      this.failures++;
      this.options.onError(error instanceof Error ? error : new Error(String(error)));
    }).finally(() => {
      this.pending = undefined;
      this.schedule(this.failures ? Math.min(60_000, 5000 * 2 ** Math.min(this.failures - 1, 4)) : this.importing ? 1500 : refreshInterval);
    });
    return this.pending;
  }
  setActive(active: boolean) {
    this.active = active;
    if (!active) { this.clearTimer(); return; }
    const elapsed = this.now() - this.lastSuccess;
    if (this.failures || elapsed >= refreshInterval || this.importing) void this.refresh();
    else this.schedule(refreshInterval - elapsed);
  }
  stop() { this.stopped = true; this.clearTimer(); }
}
