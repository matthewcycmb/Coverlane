export type CoverVideo = {
  currentTime: number;
  status: string;
  bufferedPosition: number;
  play: () => void;
  pause: () => void;
};

export class VideoSync {
  private lastSeconds?: number;
  private lastUpdate = 0;
  private lastSeek = -Infinity;
  private aligned = false;
  private commanded?: boolean;
  video: CoverVideo;
  constructor(video: CoverVideo) { this.video = video; }
  update(playing: boolean, seconds?: number, now = Date.now()) {
    const elapsed = Math.max(0, now - this.lastUpdate) / 1000;
    const jumped = seconds !== undefined && this.lastSeconds !== undefined && Math.abs(seconds - this.lastSeconds) > Math.max(1, elapsed + 0.75);
    this.lastSeconds = seconds;
    this.lastUpdate = now;
    if (jumped) this.aligned = false;
    // Repeated seeks cancel AVPlayer's pending seek while it is buffering.
    if (this.video.status !== 'readyToPlay') return;
    if (seconds !== undefined) {
      const drift = Math.abs(this.video.currentTime - seconds);
      const buffered = this.video.bufferedPosition >= seconds + 0.5;
      if (drift > 0.15 && (!this.aligned || jumped || (drift > 1.2 && buffered && now - this.lastSeek > 3000))) {
        this.video.currentTime = seconds;
        this.lastSeek = now;
      }
      this.aligned = true;
    }
    if (this.commanded !== playing) {
      if (playing) this.video.play(); else this.video.pause();
      this.commanded = playing;
    }
  }
  suspend() {
    this.video.pause();
    this.commanded = false;
    this.aligned = false;
    this.lastSeconds = undefined;
  }
}
