import { publicTrack } from '../supabase/functions/_shared/catalog.mjs';
// Imported audio/video can be cached in verified, already-published Storage.
// Artwork, catalog metadata, and unpublished media always remain on disk.
import { existsSync, readFileSync, createWriteStream, statSync } from 'node:fs';
import { mkdir, writeFile, rename, stat, statfs, unlink, utimes, rm, open } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';

const read = (file, fallback) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
};
const archiveLedgers = new Map();
export const archivedSignature = (directory, file) => {
  const ledgerPath = path.resolve(directory, 'private/media-archive.json');
  let info;
  try { info = statSync(ledgerPath); }
  catch (error) { if (error.code !== 'ENOENT') throw error; archiveLedgers.delete(ledgerPath); return undefined; }
  // Large catalogs check thousands of archived files per publish. Parse once
  // per revision; inode + timestamps also detect atomic replacement/removal.
  const revision = `${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
  let cached = archiveLedgers.get(ledgerPath);
  if (cached?.revision !== revision) {
    cached = { revision, files: read(ledgerPath, {}).files || {} };
    if (!archiveLedgers.has(ledgerPath) && archiveLedgers.size >= 8) archiveLedgers.delete(archiveLedgers.keys().next().value);
    archiveLedgers.set(ledgerPath, cached);
  }
  return cached.files[file];
};

export class CloudMedia {
  constructor(directory, { fetcher = (...args) => fetch(...args), origin = process.env.SONGIFY_SUPABASE_URL || 'https://ouofneypzbgrshoeaofx.supabase.co' } = {}) {
    this.directory = directory; this.fetcher = fetcher; this.origin = origin; this.restoring = new Map();
  }
  has(file) { return /^[\w.-]+\.(mp4|m4a)$/.test(file || '') && !!archivedSignature(this.directory, file); }
  async request(route, options = {}) {
    const key = read(path.join(this.directory, 'private/songify-supabase-keys.json'), [])
      .find(k => k.name === 'service_role')?.api_key;
    if (!key) throw new Error('Hosted media credentials are unavailable.');
    return this.fetcher(this.origin + route, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers }, signal: options.signal || AbortSignal.timeout(600000) });
  }
  object(file) {
    if (!/^[\w.-]+\.(mp4|m4a)$/.test(file)) throw new Error('Invalid cached media.');
    return '/storage/v1/object/authenticated/songify-media/' + encodeURIComponent(file);
  }
  async local(file, signal) {
    const destination = path.join(this.directory, 'media', file);
    this.object(file);
    if (existsSync(destination)) return destination;
    if (!this.has(file)) throw new Error('Video is not backed up to hosted storage.');
    if (!this.restoring.has(file)) this.restoring.set(file, (async () => {
      const signature = archivedSignature(this.directory, file);
      const [size, modified] = signature.split(':').map(Number);
      const pending = destination + '.restoring.tmp';
      try {
        const response = await this.request(this.object(file), { signal });
        if (!response.ok || !response.body) throw new Error('Hosted video is unavailable.');
        let received = 0;
        const guard = new Transform({ transform(chunk, _, done) { received += chunk.length; done(received > size ? new Error('Hosted video size changed.') : null, chunk); } });
        await pipeline(Readable.fromWeb(response.body), guard, createWriteStream(pending, { mode: 0o600 }), ...(signal ? [{ signal }] : []));
        if (received !== size) throw new Error('Hosted video download was incomplete.');
        await rename(pending, destination);
        await utimes(destination, modified / 1000, modified / 1000);
        return destination;
      } finally { await rm(pending, { force: true }); }
    })().finally(() => this.restoring.delete(file)));
    return this.restoring.get(file);
  }
  async serve(file, req, res) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once('close', cancel);
    try {
      const response = await this.request(this.object(file), {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: req.headers.range ? { Range: req.headers.range } : {},
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(600000)]),
      });
      if (![200, 206, 416].includes(response.status)) { await response.body?.cancel(); res.sendStatus(response.status === 404 ? 404 : 502); return; }
      res.status(response.status);
      for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const value = response.headers.get(header); if (value) res.setHeader(header, value);
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (!response.body || req.method === 'HEAD') { await response.body?.cancel(); res.end(); }
      else await pipeline(Readable.fromWeb(response.body), res);
    } catch (error) {
      if (!res.headersSent && !controller.signal.aborted) res.sendStatus(502);
      else if (!res.destroyed) res.destroy();
    } finally { res.removeListener('close', cancel); }
  }
}

export async function archiveUploadedVideos(directory, options = {}) {
  return archiveUploadedMedia(directory, { ...options, includeAudio: false });
}

export async function archiveUploadedMedia(directory, { includeAudio = true, targetFreeBytes = 4 * 1024 ** 3, maxFiles = Infinity, cloud = new CloudMedia(directory), freeBytes = async () => { const s = await statfs(directory); return s.bavail * s.bsize; } } = {}) {
  if (await freeBytes() >= targetFreeBytes) return { files: 0, bytes: 0 };
  const lockPath = path.join(directory, 'private/media-archive.lock');
  await mkdir(path.dirname(lockPath), { recursive: true });
  const lock = await open(lockPath, 'wx', 0o600).catch(error => {
    if (error.code === 'EEXIST') throw new Error('A video cache cleanup is already running.');
    throw error;
  });
  try {
  const response = await cloud.request('/rest/v1/rpc/sf_api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'catalog', actor: null, payload: {} }) });
  if (!response.ok) throw new Error('Could not verify hosted catalog before reclaiming cache.');
  const profiles = await response.json();
  const candidates = [...new Set(profiles.flatMap(p => (p.tracks || [])
    .filter(publicTrack)
    .flatMap(t => includeAudio ? [t.video, t.audio] : [t.video]).filter(Boolean)))];
  const state = read(path.join(directory, 'private/publish-state.json'), { files: {} });
  const ledgerPath = path.join(directory, 'private/media-archive.json');
  const ledger = read(ledgerPath, { files: {} });
  const verified = [];
  for (const file of candidates) {
    cloud.object(file);
    const local = path.join(directory, 'media', file);
    let info; try { info = await stat(local); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    const signature = `${info.size}:${info.mtimeMs}`;
    if (state.files[file] !== signature) continue;
    verified.push({ file, local, info, signature });
  }
  let files = 0, bytes = 0;
  // Reclaim the largest duplicates first to minimize verification requests.
  for (const { file, local, info, signature } of verified.sort((a, b) => b.info.size - a.info.size)) {
    if (files >= maxFiles || await freeBytes() >= targetFreeBytes) break;
    const remote = await cloud.request(cloud.object(file), { method: 'HEAD', signal: AbortSignal.timeout(30000) });
    if (!remote.ok || Number(remote.headers.get('content-length')) !== info.size) throw new Error(`Hosted backup could not be verified: ${file}`);
    const latest = await stat(local);
    if (`${latest.size}:${latest.mtimeMs}` !== signature) continue;
    // Persist the recovery record before removing this verified duplicate.
    ledger.files[file] = signature;
    await mkdir(path.dirname(ledgerPath), { recursive: true });
    await writeFile(ledgerPath + '.tmp', JSON.stringify(ledger), { mode: 0o600 });
    await rename(ledgerPath + '.tmp', ledgerPath);
    await unlink(local); files++; bytes += info.size;
  }
  return { files, bytes };
  } finally { await lock.close(); await unlink(lockPath); }
}
