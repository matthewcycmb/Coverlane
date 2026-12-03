import { expect, type BrowserContext, type Page, type Route } from '@playwright/test';
export const previewWave = Buffer.alloc(44 + 16000 * 2 * 30);
previewWave.write('RIFF'); previewWave.writeUInt32LE(previewWave.length - 8, 4); previewWave.write('WAVEfmt ', 8);
previewWave.writeUInt32LE(16, 16); previewWave.writeUInt16LE(1, 20); previewWave.writeUInt16LE(1, 22);
previewWave.writeUInt32LE(16000, 24); previewWave.writeUInt32LE(32000, 28); previewWave.writeUInt16LE(2, 32);
previewWave.writeUInt16LE(16, 34); previewWave.write('data', 36); previewWave.writeUInt32LE(previewWave.length - 44, 40);
export async function serveWave(route: Route) {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const start = range ? Number(range[1]) : 0, end = range?.[2] ? Math.min(Number(range[2]), previewWave.length - 1) : previewWave.length - 1;
  return route.fulfill({ status: range ? 206 : 200, contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes', ...(range ? { 'Content-Range': `bytes ${start}-${end}/${previewWave.length}` } : {}) }, body: previewWave.subarray(start, end + 1) });
}
export async function captureAudio(target: BrowserContext | Page) {
  await target.addInitScript(() => {
    const NativeAudio = window.Audio;
    (window as any).__previewAudio = [];
    window.Audio = class extends NativeAudio {
      constructor(...args: ConstructorParameters<typeof Audio>) {
        super(...args); this.muted = true; (window as any).__previewAudio.push(this);
      }
    };
  });
}
export async function mockPreviews(target: BrowserContext | Page) {
  await captureAudio(target);
  const requests: string[] = [];
  await target.route('**/web-player/preview', route => {
    requests.push(route.request().postDataJSON().id);
    return route.fulfill({ json: { audio: new URL('/guest-preview.wav', route.request().headers().origin || 'http://127.0.0.1:4173').href, video: null, preview: true, expiresAt: Date.now() + 600000 } });
  });
  await target.route('**/guest-preview.wav', serveWave);
  return requests;
}
export async function finishGuestPreview(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as any).__previewAudio?.[0]?.readyState || 0)).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => {
    const a = (window as any).__previewAudio[0] as HTMLAudioElement;
    a.currentTime = Math.max(0, a.duration - .1);
    return a.play();
  });
  await expect.poll(() => page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(true);
  await expect(page.getByRole('dialog')).toBeVisible();
}
