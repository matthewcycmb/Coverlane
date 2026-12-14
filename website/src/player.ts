import { useSyncExternalStore } from "react";
import { webRequest } from "./client";
import { trackKey, type Track } from "./types";
import { track } from "./analytics";
import { listenerVisitorId } from "./listeners";
import { AudioPreload } from "./audio-preload";
type Source = { audio: string; video: string | null; expiresAt: number; receipt?: string };
type State = {
  track: Track | null;
  queue: Track[];
  playing: boolean;
  loading: boolean;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  error: string;
  video: string | null;
  context: string | null;
  preview: boolean;
  previewEnded: boolean;
};
export class Playback {
  audio = new Audio();
  private listeners = new Set<() => void>();
  private serial = 0;
  private playSerial = 0;
  private startedSerial = -1;
  private requestedAt = 0;
  private metrics(event: string, extra: Record<string, string | number> = {}) {
    track(event, { creator: this.state.track?.username, track_id: this.state.track?.id, preview: this.state.preview, ...extra });
  }
  private sourceReady = false;
  private loadingSource = false;
  private cacheGeneration = 0;
  private wanted = false;
  private urls = new Map<
    string,
    Source
  >();
  private pending = new Map<
    string,
    Promise<Source>
  >();
  private shuffled: string[] = [];
  private history: Track[] = [];
  private listenReceipt?: string;
  private preload = new AudioPreload();
  private activeBlob?: string;
  onStarted?: (track: Track, receipt?: string) => void;
  onPreviewEnded?: (track: Track) => void;
  state: State = {
    track: null,
    queue: [],
    playing: false,
    loading: false,
    time: 0,
    duration: 0,
    volume: 0.7,
    muted: false,
    shuffle: false,
    repeat: "off",
    error: "",
    video: null,
    context: null,
    preview: false,
    previewEnded: false,
  };
  constructor() {
    this.audio.preload = "none";
    this.audio.volume = 0.7;
    this.audio.addEventListener("timeupdate", () => {
      if (!this.sourceReady) return;
      this.update({ time: this.state.preview ? Math.min(30, this.audio.currentTime) : this.audio.currentTime });
      if (this.state.preview && this.audio.currentTime >= 30) this.finishPreview();
    });
    this.audio.addEventListener("durationchange", () => {
      if (this.sourceReady && Number.isFinite(this.audio.duration))
        this.update({ duration: this.state.preview ? Math.min(30, this.audio.duration) : this.audio.duration });
    });
    this.audio.addEventListener("playing", () => {
      if (!this.sourceReady || !this.wanted) return;
      this.update({ loading: false, playing: true, error: "" });
      this.mediaState();
      this.prepareNext();
    });
    this.audio.addEventListener("pause", () => {
      if (!this.audio.paused) return;
      this.update({ playing: false });
      this.mediaState();
    });
    this.audio.addEventListener("waiting", () => {
      if (this.sourceReady && this.wanted) this.update({ loading: true });
    });
    this.audio.addEventListener("ended", () => this.ended());
    this.audio.addEventListener("error", () => {
      if (this.sourceReady && this.wanted) {
        this.metrics("playback_failed", { stage: "media", code: this.audio.error?.code || 0 });
        if (this.state.track) this.urls.delete(this.sourceKey(this.state.track));
        this.wanted = false;
        this.update({
          error: "This song could not load. Press play to retry.",
          loading: false,
          playing: false,
        });
      }
    });
    if ("mediaSession" in navigator) {
      for (const [key, action] of Object.entries({
        play: () => this.resume(),
        pause: () => this.pause(),
        nexttrack: () => this.next(),
        previoustrack: () => this.previous(),
        seekto: (e: MediaSessionActionDetails) => this.seek(e.seekTime || 0),
      }))
        navigator.mediaSession.setActionHandler(
          key as MediaSessionAction,
          action,
        );
    }
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.state;
  private update(p: Partial<State>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((fn) => fn());
  }
  private mediaState() {
    if ("mediaSession" in navigator)
      navigator.mediaSession.playbackState = this.state.playing
        ? "playing"
        : "paused";
  }
  private async source(t: Track) {
    const key = this.sourceKey(t),
      saved = this.urls.get(key);
    if (saved && saved.expiresAt > Date.now() + 60000) return saved;
    let work = this.pending.get(key);
    if (!work) {
      const generation = this.cacheGeneration;
      work = webRequest(this.state.preview ? "preview" : "stream", { username: t.username, id: t.id, visitorId: listenerVisitorId() })
        .then((data) => {
          if (generation === this.cacheGeneration) this.urls.set(key, data);
          return data;
        })
        .finally(() => { if (generation === this.cacheGeneration) this.pending.delete(key); });
      this.pending.set(key, work);
    }
    return work;
  }
  prepare(t: Track) {
    return this.source(t).then(() => {}, () => {});
  }
  private prepareNext() {
    if (!this.sourceReady || !this.state.playing) return;
    const next = this.upNext()[0] || (this.state.repeat === "all" ? this.state.queue[0] : undefined);
    if (next && this.state.track && trackKey(next) !== trackKey(this.state.track)) {
      this.preload.warm(this.sourceKey(next), () => this.source(next));
    } else this.preload.clear();
  }
  private sourceKey(t: Track) { return `${this.state.preview ? "preview" : "full"}:${trackKey(t)}`; }
  setPreview(preview: boolean) {
    if (preview === this.state.preview) return;
    this.reset();
    this.update({ preview });
  }
  private async playCurrent() {
    const serial = this.serial, intent = ++this.playSerial;
    this.update({ loading: true, error: "" });
    try {
      await this.audio.play();
      if (serial !== this.serial || intent !== this.playSerial || !this.wanted) return;
      if (this.startedSerial !== serial && this.state.track) {
        this.startedSerial = serial;
        this.metrics("playback_started", { startup_ms: Date.now() - this.requestedAt });
        this.onStarted?.(this.state.track, this.listenReceipt);
      }
    } catch (error) {
      // pause/load/source replacement reject play() with AbortError. An older
      // promise must never overwrite the latest pause, resume or song choice.
      if (serial !== this.serial || intent !== this.playSerial || !this.wanted) return;
      this.metrics("playback_failed", { stage: "play", code: error instanceof DOMException ? error.name : "play_failed" });
      this.wanted = false;
      this.update({ loading: false, playing: false, error:
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Ready to listen. Press play to start."
          : "Playback was interrupted. Press play to try again.",
      });
    }
  }
  async start(t: Track, queue: Track[] = this.state.queue, context = this.state.context, { autoplay = true } = {}) {
    const serial = ++this.serial;
    this.requestedAt = autoplay ? Date.now() : 0;
    ++this.playSerial;
    this.wanted = autoplay;
    this.sourceReady = false;
    this.loadingSource = true;
    this.audio.pause();
    const changed = queue !== this.state.queue;
    this.update({
      track: t,
      queue: queue.length ? queue : [t],
      time: 0,
      duration: this.state.preview ? Math.min(30, t.duration) : t.duration,
      previewEnded: false,
      loading: autoplay,
      playing: false,
      error: "",
      video: null,
      context,
    });
    // OAuth/email return documents have no user gesture. Prepare the selected
    // song without attempting autoplay or counting a play request that wasn't a tap.
    if (autoplay) this.metrics("playback_requested");
    if (changed && this.state.shuffle) this.makeShuffle();
    if ("mediaSession" in navigator)
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: "Coverlane",
      });
    try {
      const src = await this.source(t);
      if (serial !== this.serial) return;
      this.loadingSource = false;
      this.listenReceipt = src.receipt;
      this.audio.preload = "auto";
      const previousBlob = this.activeBlob;
      this.activeBlob = this.preload.take(this.sourceKey(t), src);
      this.audio.src = this.activeBlob || src.audio;
      if (previousBlob) URL.revokeObjectURL(previousBlob);
      this.sourceReady = true;
      this.update({ video: src.video });
      if (this.wanted) await this.playCurrent();
    } catch (error) {
      if (serial !== this.serial) return;
      this.loadingSource = false;
      if (!this.wanted) return;
      this.metrics("playback_failed", { stage: "source" });
      this.wanted = false;
      this.update({
        loading: false,
        playing: false,
        error:
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Ready to listen. Press play to start."
            : error instanceof Error
              ? error.message
              : "Playback unavailable.",
      });
    }
  }
  async resume() {
    if (!this.state.track) return;
    if (!this.loadingSource && (!this.sourceReady || this.audio.error)) return this.start(this.state.track);
    if (!this.requestedAt) {
      this.requestedAt = Date.now();
      this.metrics("playback_requested");
    }
    if (this.state.previewEnded) {
      this.seek(0);
      this.update({ previewEnded: false });
    }
    this.wanted = true;
    if (this.loadingSource) {
      this.update({ loading: true, error: "" });
      return;
    }
    if (!this.sourceReady || this.audio.error) return this.start(this.state.track);
    await this.playCurrent();
  }
  pause() {
    ++this.playSerial;
    this.wanted = false;
    this.audio.pause();
    this.update({ playing: false, loading: false });
  }
  toggle() {
    if (this.state.playing || (this.state.loading && this.wanted)) this.pause();
    else void this.resume();
  }
  seek(time: number) {
    if (Number.isFinite(time) && this.sourceReady) {
      this.audio.currentTime = Math.max(0, Math.min(time, this.state.duration));
      this.update({ time: this.audio.currentTime });
    }
  }
  setVolume(n: number) {
    this.audio.volume = Math.max(0, Math.min(1, n));
    this.audio.muted = false;
    this.update({ volume: this.audio.volume, muted: false });
  }
  mute() {
    this.audio.muted = !this.audio.muted;
    this.update({ muted: this.audio.muted });
  }
  shuffle() {
    const enabled = !this.state.shuffle;
    this.shuffled = [];
    this.update({ shuffle: enabled });
    if (enabled) this.makeShuffle();
    this.prepareNext();
  }
  private makeShuffle() {
    const current = this.state.track ? trackKey(this.state.track) : "";
    this.shuffled = this.state.queue.map(trackKey).filter((k) => k !== current);
    for (let i = this.shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.shuffled[i], this.shuffled[j]] = [
        this.shuffled[j],
        this.shuffled[i],
      ];
    }
  }
  repeat() {
    this.update({
      repeat:
        this.state.repeat === "off"
          ? "all"
          : this.state.repeat === "all"
            ? "one"
            : "off",
    });
    this.prepareNext();
  }
  upNext() {
    if (this.state.shuffle) {
      const map = new Map(this.state.queue.map((t) => [trackKey(t), t]));
      return this.shuffled.flatMap((k) => (map.has(k) ? [map.get(k)!] : []));
    }
    const i = this.state.queue.findIndex(
      (t) => this.state.track && trackKey(t) === trackKey(this.state.track),
    );
    return this.state.queue.slice(i + 1);
  }
  async next(auto = false) {
    if (!this.state.track) return;
    if (auto && this.state.repeat === "one") {
      this.seek(0);
      return this.resume();
    }
    if (
      this.state.shuffle &&
      !this.shuffled.length &&
      this.state.repeat === "all"
    )
      this.makeShuffle();
    let next = this.upNext()[0];
    if (!next && this.state.repeat === "all") next = this.state.queue[0];
    if (!next) {
      this.pause();
      return;
    }
    this.history.push(this.state.track);
    this.shuffled = this.shuffled.filter((k) => k !== trackKey(next));
    await this.start(next);
  }
  async previous() {
    if (this.state.time > 3) return this.seek(0);
    const previous =
      this.history.pop() ||
      this.state.queue[
        this.state.queue.findIndex(
          (t) => this.state.track && trackKey(t) === trackKey(this.state.track),
        ) - 1
      ];
    if (previous) await this.start(previous);
    else this.seek(0);
  }
  private ended() {
    if (this.sourceReady && this.wanted && this.audio.ended) {
      if (this.state.preview) this.finishPreview();
      else { this.metrics("track_completed"); void this.next(true); }
    }
  }
  private finishPreview() {
    if (this.state.previewEnded || !this.state.track) return;
    this.metrics("preview_completed", { seconds: Math.min(30, this.audio.currentTime) });
    this.pause();
    this.update({ previewEnded: true });
    this.onPreviewEnded?.(this.state.track);
  }
  add(t: Track) {
    const queue = this.state.queue.filter(
      (x) =>
        trackKey(x) !== trackKey(t) ||
        (this.state.track && trackKey(x) === trackKey(this.state.track)),
    );
    if (this.state.track && trackKey(t) === trackKey(this.state.track)) return;
    const i = queue.findIndex(
      (s) => this.state.track && trackKey(s) === trackKey(this.state.track),
    );
    queue.splice(i + 1, 0, t);
    this.update({ queue });
    if (this.state.shuffle) this.shuffled.unshift(trackKey(t));
    this.prepareNext();
  }
  remove(index: number) {
    if (
      this.state.track &&
      trackKey(this.state.queue[index]) === trackKey(this.state.track)
    )
      return;
    this.update({ queue: this.state.queue.filter((_, i) => i !== index) });
    this.prepareNext();
  }
  reset() {
    ++this.serial;
    ++this.playSerial;
    ++this.cacheGeneration;
    this.sourceReady = false;
    this.loadingSource = false;
    this.wanted = false;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    this.preload.clear();
    if (this.activeBlob) URL.revokeObjectURL(this.activeBlob);
    this.activeBlob = undefined;
    this.urls.clear();
    this.pending.clear();
    this.shuffled = [];
    this.history = [];
    this.update({
      track: null,
      queue: [],
      playing: false,
      loading: false,
      time: 0,
      duration: 0,
      error: "",
      video: null,
      context: null,
      previewEnded: false,
    });
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  }
}
export const playback = new Playback();
export const usePlayback = () =>
  useSyncExternalStore(playback.subscribe, playback.snapshot);
