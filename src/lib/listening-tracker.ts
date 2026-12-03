import type { ListeningEvent, MusicRef } from '../../supabase/functions/_shared/recommendation-engine.ts';
type Sample = { key: MusicRef; position: number; duration: number; playing: boolean; buffering: boolean; loaded: boolean; muted?: boolean; finished?: boolean; context: string };
// Monotonic audible progress is the evidence. Seeking, buffering and tapping
// play do not count as listening. This class never controls audio playback.
export class ListeningTracker {
  private emit: (event: ListeningEvent) => void;
  private uuid: () => string;
  private clock: () => number;
  private event?: ListeningEvent;
  private previous?: { position: number; time: number; audible: boolean };
  private intervals: [number, number][] = [];
  private manual = false;
  private emittedAt = 0;
  constructor(emit: (event: ListeningEvent) => void, uuid: () => string, clock = Date.now) { this.emit = emit; this.uuid = uuid; this.clock = clock; }
  select() { this.finish(this.previous?.audible ? 'skip' : 'stop'); this.manual = true; }
  seek() { this.previous = undefined; }
  sample(s: Sample) {
    const now = this.clock(), position = Math.max(0, s.position * 1000), duration = Math.round(s.duration * 1000);
    if (!Number.isFinite(position) || !Number.isFinite(duration) || duration < 1000) return;
    const changed = this.event && (this.event.username !== s.key.username || this.event.trackId !== s.key.trackId);
    if (changed) this.finish(this.event!.coverage >= 0.8 ? 'complete' : 'stop');
    const looped = this.event && this.previous && this.previous.position > duration - 1500 && position < 1000;
    if (looped) this.finish(this.event!.coverage >= 0.8 ? 'complete' : 'stop');
    const audible = s.playing && s.loaded && !s.buffering && !s.muted;
    if (!this.event && audible) {
      this.event = { ...s.key, id: this.uuid(), at: now, heardMs: 0, durationMs: duration, coverage: 0, reason: 'progress', manual: this.manual, context: s.context.slice(0, 160) };
      this.manual = false; this.emittedAt = now;
    }
    if (!this.event) return;
    const p = this.previous;
    // Large jumps are seeks unless elapsed wall time could account for them.
    if (audible && p?.audible && position > p.position && position - p.position <= (now - p.time) * 1.25 + 250) {
      this.event.heardMs = Math.min(duration * 2, this.event.heardMs + Math.round(position - p.position));
      this.intervals.push([p.position, Math.min(duration, position)]);
      this.intervals.sort((a, b) => a[0] - b[0]);
      const merged: [number, number][] = [];
      for (const interval of this.intervals) { const last = merged.at(-1); if (last && interval[0] <= last[1] + 1) last[1] = Math.max(last[1], interval[1]); else merged.push([...interval]); }
      this.intervals = merged;
      this.event.coverage = Math.min(1, merged.reduce((n, [a, b]) => n + b - a, 0) / duration);
    }
    this.previous = { position, time: now, audible };
    if (s.finished) this.finish(this.event.coverage >= 0.8 ? 'complete' : 'stop');
    else if (now - this.emittedAt >= 10000 || (!audible && p?.audible)) { this.flush(); this.emittedAt = now; }
  }
  flush() { if (this.event && this.event.heardMs >= 2000) this.emit({ ...this.event }); }
  finish(reason: ListeningEvent['reason'] = 'stop') {
    if (this.event) { this.event.reason = reason; this.flush(); }
    this.event = undefined; this.previous = undefined; this.intervals = [];
  }
}
