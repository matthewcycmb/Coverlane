type Snapshot = { key: string; index: number; loaded: boolean; playing: boolean; buffering: boolean; failed: boolean; position: number; nativeRequested?: boolean; finished?: boolean };
type Timer = ReturnType<typeof setTimeout> | number;
type Options = { retry: (index: number, position: number) => void; waiting: () => void; failed: () => void; later?: (callback: () => void, delay: number) => Timer; cancel?: (timer: Timer) => void };

// Recovery belongs to the user's current play request, never to a catalog
// render. Pause, a new selection and unmount cancel every pending retry.
export class PlaybackRecovery {
  private wanted = false;
  private attempts = 0;
  private timer: Timer | undefined;
  private reason: 'failure' | 'stall' | 'frozen' | undefined;
  private snapshot: Snapshot | undefined;
  private position = 0;
  private readonly later;
  private readonly cancel;
  constructor(private readonly options: Options) {
    this.later = options.later || ((callback, delay) => setTimeout(callback, delay));
    this.cancel = options.cancel || (timer => clearTimeout(timer));
  }
  private clear() {
    if (this.timer !== undefined) this.cancel(this.timer);
    this.timer = undefined; this.reason = undefined;
  }
  request(playing: boolean) { this.clear(); this.wanted = playing; this.attempts = 0; }
  observe(state: Snapshot) {
    if (state.key !== this.snapshot?.key) { this.clear(); this.attempts = 0; this.position = 0; }
    this.snapshot = state;
    if (state.finished) { this.stop(); return; }
    // A loaded/playing flag is not proof of output: AVFoundation can keep it
    // while its clock is frozen. Only actual progress renews this deadline.
    if (state.position > this.position + 0.05 || state.position < this.position - 0.5) {
      this.clear(); this.attempts = 0; this.position = state.position;
      if (state.playing) this.wanted = true;
    }
    if (!this.wanted) { this.clear(); return; }
    // A native lock-screen Pause is authoritative, too. A failed item also
    // pauses natively, so it must be distinguished from that user action.
    if (state.loaded && !state.buffering && !state.failed && state.nativeRequested === false) {
      this.wanted = false; this.clear(); return;
    }
    const reason = state.failed ? 'failure' : state.loaded ? 'frozen' : 'stall';
    if (this.timer !== undefined && reason === this.reason) return;
    this.clear(); this.reason = reason;
    if (!state.playing || !state.loaded || state.buffering || state.failed) this.options.waiting();
    this.timer = this.later(() => {
      this.timer = undefined; this.reason = undefined;
      if (!this.wanted || !this.snapshot) return;
      if (this.attempts >= 2) { this.wanted = false; this.options.failed(); return; }
      this.attempts++;
      try { this.options.retry(this.snapshot.index, this.position); }
      catch { this.wanted = false; this.options.failed(); return; }
      // Even if the platform emits no further failure event, this attempt has
      // a deadline. A healthy status cancels it; another failure retries sooner.
      this.observe({ ...this.snapshot, loaded: false, playing: false, failed: false, buffering: true });
    }, reason === 'failure' ? 600 * 2 ** this.attempts : state.loaded ? 8_000 : 15_000);
  }
  stop() { this.wanted = false; this.clear(); }
}
