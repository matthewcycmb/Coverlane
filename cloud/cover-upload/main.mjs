import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform } from 'node:stream';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { processCoverUpload } from '../../server/cover-upload-media.mjs';

const gateway = process.env.COVERLANE_UPLOAD_URL;
const token = process.env.COVERLANE_UPLOAD_WORKER_TOKEN;
if (!gateway || !token) throw new Error('Upload worker is not configured.');
async function rpc(action, body = {}) {
  const response = await fetch(`${gateway}/worker/${action}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const result = await response.json();
  if (!response.ok) throw new Error(`Upload worker request failed (${response.status}).`);
  return result;
}
function trusted(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.origin !== new URL(gateway).origin || !u.pathname.startsWith('/storage/v1/')) throw new Error('Invalid upload storage URL.');
  return url;
}
async function download(url, destination, size, signal) {
  const r = await fetch(trusted(url), { signal, redirect: 'error' });
  if (!r.ok || !r.body) throw new Error('Source transfer failed.');
  let bytes = 0;
  const guard = new Transform({ transform(chunk, _, cb) { bytes += chunk.length; cb(bytes > size ? new Error('Source exceeds expected size.') : null, chunk); } });
  await pipeline(Readable.fromWeb(r.body), guard, createWriteStream(destination), { signal });
  if (bytes !== size) throw new Error('Source transfer was incomplete.');
}
for (let count = 0; count < 1; count++) {
  const job = await rpc('claim'); if (!job) break;
  const directory = await mkdtemp(path.join(tmpdir(), 'cover-upload-'));
  const signal = AbortSignal.timeout(17 * 60 * 1000);
  try {
    await download(job.downloads.video, path.join(directory, 'video'), job.video_bytes, signal);
    await download(job.downloads.image, path.join(directory, 'image'), job.image_bytes, signal);
    const track = await processCoverUpload(job, directory, signal);
    for (const [file, type, suffix] of [[track.audio,'audio/mp4','m4a'],[track.video,'video/mp4','mp4'],[track.artwork,'image/jpeg','jpg']]) {
      const local = path.join(directory, file); const size = (await stat(local)).size;
      if (size > 52428800) throw Object.assign(new Error('The processed video is too large. Please use a shorter video.'), { permanent: true });
      const r = await fetch(trusted(job.uploads[suffix]), { method: 'PUT', headers: { 'Content-Type': type, 'Content-Length': String(size), 'x-upsert': 'true' }, body: createReadStream(local), duplex: 'half', signal, redirect: 'error' });
      if (!r.ok) throw new Error('Processed media transfer failed.');
      await r.body?.cancel();
    }
    await rpc('publish', { id: job.id, lease: job.lease, track });
    console.log(JSON.stringify({ uploadId: job.id, status: 'published' }));
  } catch (error) {
    const permanent = error.permanent || /could not process/.test(error.message);
    await rpc('fail', { id: job.id, lease: job.lease, retryable: !permanent, error: error.permanent ? error.message : permanent ? 'This video or cover image could not be read. Please select another file.' : 'Processing was interrupted. We will retry automatically.' }).catch(() => {});
    console.log(JSON.stringify({ uploadId: job.id, status: 'failed', retryable: !permanent }));
  } finally { await rm(directory, { recursive: true, force: true }); }
}
