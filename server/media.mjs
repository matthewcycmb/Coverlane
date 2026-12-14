import { artworkColor } from './colors.mjs';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { stat, rm, rename, open } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { assertMediaUrl } from './domain.mjs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export function run(command, args, signal, { timeoutMs = 90000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 600000) {
      reject(new RangeError('Media command timeout must be between 1 and 600000 milliseconds.'));
      return;
    }
    const child = spawn(command, args, { signal, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', data => { stdout = (stdout + data).slice(-16000); });
    child.stderr.on('data', data => { stderr = (stderr + data).slice(-4000); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(timedOut ? `${command} timed out after ${timeoutMs} milliseconds.` : `${command} could not process this file. ${stderr.slice(-300)}`));
    });
  });
}

async function mediaResponse(url, signal, headers) {
  let response;
  for (let redirects = 0; redirects < 4; redirects++) {
    response = await fetch(assertMediaUrl(url), { redirect: 'manual', signal, headers });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      url = new URL(response.headers.get('location'), url).href;
      continue;
    }
    return response;
  }
  throw new Error('Too many media redirects.');
}

async function downloadRanges(url, destination, size, signal, progress) {
  const controller = new AbortController();
  const combined = AbortSignal.any([signal, controller.signal]);
  const file = await open(destination, 'w');
  const chunkSize = 512 * 1024;
  let cursor = 0;
  const worker = async () => {
    while (cursor < size) {
      combined.throwIfAborted();
      const start = cursor; cursor += chunkSize;
      const end = Math.min(start + chunkSize, size) - 1;
      const response = await mediaResponse(url, combined, { Range: `bytes=${start}-${end}` });
      if (response.status !== 206 || response.headers.get('content-range') !== `bytes ${start}-${end}/${size}` || !response.body) {
        await response.body?.cancel(); throw new Error('The media server returned an invalid download range. Retry this import.');
      }
      let received = 0;
      for await (const bytes of Readable.fromWeb(response.body)) {
        progress();
        if (received + bytes.length > end - start + 1) throw new Error('The media download range is too large.');
        let offset = 0;
        while (offset < bytes.length) {
          const { bytesWritten } = await file.write(bytes, offset, bytes.length - offset, start + received + offset);
          if (!bytesWritten) throw new Error('Could not save the media download.');
          offset += bytesWritten;
        }
        received += bytes.length;
      }
      if (received !== end - start + 1) throw new Error('The media download was incomplete. Retry this import.');
    }
  };
  try {
    const results = await Promise.allSettled(Array.from({ length: 4 }, () => worker().catch(error => { controller.abort(error); throw error; })));
    const failed = results.find(r => r.status === 'rejected');
    if (failed) throw failed.reason;
  } finally { await file.close(); }
}

export async function download(url, destination, signal, limit = 100 * 1024 * 1024) {
  for (let attempt = 0; ; attempt++) {
    try { return await downloadOnce(url, destination, signal, limit); }
    catch (error) {
      const transient = /fetch failed|network|socket|ECONN|transfer stalled|download failed \(5\d\d\)/i.test(`${error.message} ${error.cause?.code || ''}`);
      if (signal?.aborted || !transient || attempt >= 2) throw error;
      await delay(1500 * (attempt + 1), undefined, { signal });
    }
  }
}

async function downloadOnce(url, destination, signal, limit) {
  // A large Reel can still be transferring normally after one minute. Bound
  // total time and size, but abort a connection that stops making progress.
  const idle = new AbortController();
  let idleTimer = setTimeout(() => idle.abort(new Error('The media transfer stalled. Retry to refresh its link.')), 30000);
  const progress = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => idle.abort(new Error('The media transfer stalled. Retry to refresh its link.')), 30000); };
  const timeout = AbortSignal.any([AbortSignal.timeout(600000), idle.signal, ...(signal ? [signal] : [])]);
  try {
  let response = await mediaResponse(url, timeout);
  if (!response?.ok || !response.body) throw new Error(`Instagram's media download failed (${response?.status ?? 'no response'}). Retry this import to refresh the link.`);
  if (Number(response.headers.get('content-length')) > limit) { await response.body.cancel(); throw new Error('This media exceeds the prototype file size limit.'); }
  const size = Number(response.headers.get('content-length'));
  if (Number.isSafeInteger(size) && size >= 2 * 1024 * 1024 && response.headers.get('accept-ranges') !== 'none') {
    let supportsRanges = response.headers.get('accept-ranges') === 'bytes';
    if (!supportsRanges) {
      // Instagram's CDN often supports ranges without advertising them. Probe
      // one byte; a server that ignores Range returns the full fallback body.
      await response.body.cancel();
      response = await mediaResponse(url, timeout, { Range: 'bytes=0-0' });
      supportsRanges = response.status === 206 && response.headers.get('content-range') === `bytes 0-0/${size}`;
      if (!supportsRanges && (response.status !== 200 || !response.body)) {
        await response.body?.cancel();
        throw new Error('The media server returned an invalid download range. Retry this import.');
      }
    }
    if (supportsRanges) {
      await response.body?.cancel();
      try { await downloadRanges(url, destination, size, timeout, progress); }
      catch (error) { await rm(destination, { force: true }); throw error; }
      return;
    }
  }
  let bytes = 0;
  const guard = new Transform({ transform(chunk, encoding, callback) { progress(); bytes += chunk.length; callback(bytes > limit ? new Error('The media file is too large.') : null, chunk); } });
  try { await pipeline(Readable.fromWeb(response.body), guard, createWriteStream(destination), { signal: timeout }); }
  catch (error) { await rm(destination, { force: true }); throw error; }
  } finally { clearTimeout(idleTimer); }
}

export async function extractTrack(media, directory, signal, { downloadVideo = download, downloadAudio = download } = {}) {
  const base = `${media.artist.username}-${media.code}`;
  const video = path.join(directory, `${base}.mp4.tmp`);
  const audio = path.join(directory, `${base}.pending.m4a`);
  const separateAudio = path.join(directory, `${base}.source-audio.tmp`);
  try {
    await downloadVideo(media.videoUrl, video, signal);
    // Some public CDN responses split video and audio into separate streams.
    // Prefer embedded audio; use only the same Reel's validated public audio URL
    // when the video has no audio stream. Never publish a silent song.
    let audioInput = video;
    if (media.audioUrl) {
      const streams = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', video], signal)).streams || [];
      if (!streams.some(stream => stream.codec_type === 'audio')) {
        await downloadAudio(assertMediaUrl(media.audioUrl), separateAudio, signal, 50 * 1024 * 1024);
        audioInput = separateAudio;
      }
    }
    await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', audioInput, '-map', '0:a:0', '-vn', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', audio], signal);
    const info = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', audio], signal));
    const duration = Number(info.format?.duration);
    if (!Number.isFinite(duration) || duration <= 0 || !info.streams?.some(stream => stream.codec_type === 'audio')) throw new Error('This Reel did not produce playable audio.');
    let artwork = null;
    // Instagram's grid thumbnail is a separately edited image. It can be turned
    // 90 degrees even though the Reel itself is upright. Using it underneath a
    // video makes the cover flip whenever that player loads or resumes.
    try { artwork = await saveVideoPoster(video, base, directory, duration, signal); }
    catch { signal?.throwIfAborted(); }
    await rename(audio, path.join(directory, `${base}.m4a`));
    let retainedVideo = null;
    try { retainedVideo = await retainVideo(media, directory, signal, video); }
    catch { signal?.throwIfAborted(); }
    return { id: media.code, title: media.title, caption: media.caption, duration, sourceUrl: media.sourceUrl, publishedAt: media.publishedAt, likeCount: media.likeCount ?? null, audio: `${base}.m4a`, video: retainedVideo, artwork, color: artwork ? await artworkColor(path.join(directory, artwork)) : undefined, artworkSource: artwork ? 'video-frame-v1' : null, bytes: (await stat(path.join(directory, `${base}.m4a`))).size };
  } finally {
    await Promise.all([video, audio, separateAudio].map(file => rm(file, { force: true })));
  }
}

// Decode with FFmpeg's default autorotation, then use the same center-square crop
// as VideoView's contentFit="cover". A versioned filename bypasses cached grid
// thumbnails on existing installs without modifying or rotating the source video.
export async function saveVideoPoster(video, base, directory, duration, signal) {
  const name = `${base}-poster-v1.jpg`;
  const pending = path.join(directory, `${base}.poster.pending.jpg`);
  try {
    const seconds = Number.isFinite(duration) && duration > 0 ? Math.min(1, duration / 2) : 0;
    // Keep source detail for large covers and Story stickers, up to 1080 px.
    // Crop before resizing so a low-resolution source is never enlarged here.
    await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-ss', String(seconds), '-i', video, '-map', '0:v:0', '-frames:v', '1', '-vf', "crop='min(iw,ih)':'min(iw,ih)',scale='min(1080,iw)':-1,setsar=1", '-q:v', '3', pending], signal);
    await rename(pending, path.join(directory, name));
    return name;
  } finally { await rm(pending, { force: true }); }
}

export async function saveArtwork(url, base, directory, signal) {
  const input = path.join(directory, `${base}.image.tmp`);
  const pending = path.join(directory, `${base}.pending.jpg`);
  const name = `${base}-cover.jpg`;
  try {
    await download(url, input, signal, 10 * 1024 * 1024);
    await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', input, '-frames:v', '1', '-vf', 'scale=600:600:force_original_aspect_ratio=increase,crop=600:600', '-q:v', '3', pending], signal);
    await rename(pending, path.join(directory, name));
    return name;
  } finally { await Promise.all([input, pending].map(file => rm(file, { force: true }))); }
}

// Keep a silent, native-playable video stream. An MP4 container can also hold
// VP9/AV1, which may work in a browser but fail in AVPlayer. Copy compatible AVC
// without quality loss; normalize other encodings without shrinking the source.
export async function retainVideo(media, directory, signal, downloaded) {
  const base = `${media.artist.username}-${media.code}`;
  const input = downloaded || path.join(directory, `${base}.video.tmp`);
  const output = path.join(directory, `${base}.pending.mp4`);
  try {
    if (!downloaded) await download(media.videoUrl, input, signal);
    const { streams: [video] = [] } = JSON.parse(await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt', '-of', 'json', input], signal));
    if (!video) throw new Error('This Reel has no video stream.');
    const compatible = video.codec_name === 'h264' && ['yuv420p', 'yuvj420p'].includes(video.pix_fmt);
    const encoding = compatible ? ['-c:v', 'copy'] : ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-threads', '2', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,setsar=1', '-g', '60'];
    await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', input, '-map', '0:v:0', '-an', ...encoding, '-movflags', '+faststart', output], signal, { timeoutMs: compatible ? 90000 : 600000 });
    const name = `${base}${compatible ? '' : '-playback-v2'}.mp4`;
    await rename(output, path.join(directory, name));
    return name;
  } finally {
    await rm(output, { force: true });
    if (!downloaded) await rm(input, { force: true });
  }
}
