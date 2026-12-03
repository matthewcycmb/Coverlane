import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
const exec = promisify(execFile);

/** Sample a tiny RGB image; favor colored midtones rather than black letterboxing. */
export async function artworkColor(file) {
  try {
    const { stdout } = await exec('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-vf', 'scale=24:24', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { encoding: 'buffer', maxBuffer: 4096, timeout: 5000 });
    const bins = new Map();
    for (let i = 0; i + 2 < stdout.length; i += 3) {
      const pixel = [stdout[i], stdout[i + 1], stdout[i + 2]];
      const hi = Math.max(...pixel), lo = Math.min(...pixel);
      if (hi < 40 || lo > 225) continue;
      const weight = 0.2 + (hi - lo) / Math.max(1, hi);
      const key = pixel.map(v => v >> 5).join(':');
      const bin = bins.get(key) || { weight: 0, sum: [0, 0, 0] };
      bin.weight += weight; pixel.forEach((v, j) => bin.sum[j] += v * weight); bins.set(key, bin);
    }
    const winner = [...bins.values()].sort((a, b) => b.weight - a.weight)[0];
    if (!winner) return '#4a4646';
    const rgb = winner.sum.map(v => v / winner.weight);
    const lift = Math.max(0, 105 - Math.max(...rgb));
    return '#' + rgb.map(v => Math.round(Math.min(175, v * 0.8 + 24 + lift)).toString(16).padStart(2, '0')).join('');
  } catch { return '#4a4646'; }
}
export async function populateArtworkColors(store) {
  const tracks = Object.values(store.data.playlists).flatMap(p => p.tracks).filter(t => t.artwork && !t.color);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(4, tracks.length) }, async () => {
    while (cursor < tracks.length) { const track = tracks[cursor++]; track.color = await artworkColor(path.join(store.mediaDirectory, path.basename(track.artwork))); }
  }));
  if (tracks.length) store.save();
}
