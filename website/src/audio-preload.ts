type Source = { audio: string; expiresAt: number };
type Ready = Source & { key: string; url: string };

// One next song, at most 2 MiB. Keep the same audible HTMLAudioElement so
// Safari's user-gesture permission survives track changes. Never play to warm.
const MAX_BYTES = 2 * 1024 * 1024;
export class AudioPreload {
  private ready?: Ready;
  private work?: { key: string; controller: AbortController };

  warm(key: string, source: () => Promise<Source>) {
    if (this.work?.key === key || (this.ready?.key === key && this.ready.expiresAt > Date.now() + 60000)) return;
    this.clear();
    const controller = new AbortController();
    this.work = { key, controller };
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    void (async () => {
      const src = await source();
      if (controller.signal.aborted || this.work?.controller !== controller) return;
      // Save-Data still gets the authorized URL, without a speculative download.
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
      const response = await fetch(src.audio, {
        signal: controller.signal,
        credentials: "omit",
      });
      const range = response.headers.get("Content-Range")?.match(/^bytes 0-(\d+)\/(\d+)$/);
      const size = Number(response.headers.get("Content-Length"));
      // Use a normal GET: storage does not expose Content-Range through CORS.
      // Reject large files at the headers, and cap chunked bodies while reading.
      // A partial song is not a playable Blob; leave it to normal streaming.
      if (!response.ok || !response.body || size > MAX_BYTES ||
          (response.status === 206 && (!range || Number(range[2]) > MAX_BYTES || Number(range[1]) + 1 !== Number(range[2])))) {
        await response.body?.cancel();
        return;
      }
      const reader = response.body.getReader();
      const chunks: ArrayBuffer[] = [];
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) { await reader.cancel(); return; }
        chunks.push(value.slice().buffer);
      }
      if (!bytes || (size && bytes !== size) || controller.signal.aborted || this.work?.controller !== controller || src.expiresAt <= Date.now() + 60000) return;
      const url = URL.createObjectURL(new Blob(chunks, { type: response.headers.get("Content-Type") || "audio/mp4" }));
      this.ready = { ...src, key, url };
    })().catch(() => {
      // Prefetch is optional: offline, CORS, expiry and cancellation fall back
      // to the original authorized media URL without surfacing a player error.
    }).finally(() => {
      window.clearTimeout(timeout);
      if (this.work?.controller === controller) this.work = undefined;
    });
  }

  take(key: string, source: Source) {
    const ready = this.ready;
    const url = ready?.key === key && ready.audio === source.audio && ready.expiresAt > Date.now() + 60000 ? ready.url : undefined;
    if (url) this.ready = undefined; // Caller now owns and releases this URL.
    this.clear();
    return url;
  }

  clear() {
    this.work?.controller.abort();
    this.work = undefined;
    if (this.ready) URL.revokeObjectURL(this.ready.url);
    this.ready = undefined;
  }
}
