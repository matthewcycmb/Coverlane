import { mkdtemp, rm, stat, readFile, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { meetsDurationMinimum, withCreatorPolicy } from '../supabase/functions/_shared/catalog.mjs';
import { extractTrack } from './media.mjs';
import { PublicReelProvider } from './public-reel-provider.mjs';

export function createSyncClient({ url, token, fetcher = fetch, sleep = delay }) {
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || !endpoint.hostname.endsWith('.supabase.co')) throw new Error('Invalid sync backend URL.');
  return async (action, payload = {}) => {
    const retrySafe=['ready','upload','heartbeat','health'].includes(action);
    for(let attempt=0; ; attempt++) {
      try {
        // Older checkpoints may end a truncated title halfway through an emoji.
        // PostgreSQL JSON rejects lone surrogates; normalize transport text while
        // preserving the original checkpoint and complete Unicode characters.
        const body = JSON.stringify({ action, ...payload }, (_key, value) => typeof value === 'string'
          ? value.replace(/[\uD800-\uDBFF]$/u, '').toWellFormed() : value);
        const response = await fetcher(endpoint.href, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(30000) });
        let result;
        try { result=await response.json(); }
        catch(error) { if(response.ok) throw error; result={}; }
        if (!response.ok) throw Object.assign(new Error(result.error || `Sync backend request failed (${response.status}).`),{rpcStatus:response.status});
        return result;
      } catch(error) {
        const transient=error.rpcStatus>=500&&error.rpcStatus<=599||error.name==='TimeoutError'||/fetch failed|network|socket|ECONN/i.test(`${error.message} ${error.cause?.code || ''}`);
        // Lease claims, budget reservations and publication must not be replayed
        // blindly after an ambiguous response. Only safe reads/renewals retry.
        if(!retrySafe||!transient||attempt>=2) throw new Error(`Sync ${action}: ${safeSyncError(error)}`);
        await sleep(1000*(attempt+1));
      }
    }
  };
}

export async function uploadProcessed(track, directory, uploads, { fetcher = fetch, signal, sleep = delay } = {}) {
  const videoFile = uploads.video?.file;
  // The converter versions repaired local videos, while sync publication uses
  // filenames reserved by the backend. Keep the converted bytes and align only
  // this exact same-Reel variant with its reserved upload destination.
  if (typeof videoFile === 'string' && path.basename(videoFile) === videoFile && videoFile.endsWith('.mp4')
    && track.video === `${videoFile.slice(0, -4)}-playback-v2.mp4`) {
    await rename(path.join(directory, track.video), path.join(directory, videoFile));
    track.video = videoFile;
  }
  for (const [kind, type] of [['audio','audio/mp4'],['video','video/mp4'],['artwork','image/jpeg']]) {
    const upload = uploads[kind];
    if (!track[kind] || track[kind] !== upload?.file || path.basename(track[kind]) !== track[kind]) throw new Error('Processed media is incomplete.');
    const url = new URL(upload.url);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co') || url.username || url.password || !url.pathname.startsWith('/storage/v1/object/upload/sign/songify-media/')) throw new Error('Invalid media upload destination.');
    const file = path.join(directory, track[kind]);
    const info = await stat(file);
    if (info.size <= 0 || info.size > 50 * 1024 * 1024) throw new Error('Processed media exceeds the upload limit.');
    const body = await readFile(file);
    // Signed uploads use stable filenames and upsert, so replaying the same
    // bytes after a lost response cannot create a duplicate song or asset.
    for (let attempt=0; ; attempt++) {
      signal?.throwIfAborted();
      try {
        const requestSignal=AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])]);
        const response = await fetcher(url, { method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' }, body, signal: requestSignal });
        await response.body?.cancel();
        if (!response.ok) throw Object.assign(new Error(`Processed media upload failed (${response.status}).`), { uploadStatus: response.status });
        break;
      } catch (error) {
        const transient = error.uploadStatus >= 500 && error.uploadStatus <= 599 || error.name === 'TimeoutError' || /fetch failed|network|socket|ECONN/i.test(`${error.message} ${error.cause?.code || ''}`);
        if (signal?.aborted || !transient || attempt >= 2) throw error;
        await sleep(1000 * (attempt + 1), undefined, { signal });
      }
    }
  }
}

// Sanitize errors before durable status/logging; source URLs can contain signed credentials.
export const safeSyncError = error => String(error?.message || 'Automatic sync failed').replace(/https?:\/\/\S+/g, '[URL]').replace(/(?:apify_api_|Bearer\s+)[\w.-]+/g, '[credential]').slice(0, 250);

// Call before every new paid discovery, recheck or empty-result probe. Only the
// authenticated backend can supply the approved allowance; Actor input cannot.
export function checkSyncCredit(health, limits, job = {}) {
  const used = limits?.current?.monthlyUsageUsd;
  const providerLimit = limits?.limits?.maxMonthlyUsageUsd;
  const charge = job.reservation ? job.maxCharge : health?.maxRunCharge;
  const values = [used, providerLimit, charge, health?.accountCreditCeiling,
    health?.monthlyProviderLimit, health?.reservedOrSpent, health?.pendingProviderReservations];
  if (values.some(value => !Number.isFinite(value) || value < 0) || charge <= 0 || providerLimit <= 0) {
    throw new Error('Cannot verify provider credit budget; no paid request started.');
  }
  if (!health.enabled) throw new Error('Automatic sync is disabled.');
  const additionalReservation = job.reservation ? 0 : charge;
  // Keep $0.50 below the actual provider limit even if that limit is reduced.
  // Pending reservations may overlap billed usage; overcounting is intentional.
  const ceiling = Math.min(health.accountCreditCeiling, Math.max(0, providerLimit - 0.50));
  if (used + health.pendingProviderReservations + additionalReservation > ceiling
      || health.reservedOrSpent + additionalReservation > health.monthlyProviderLimit) {
    throw new Error('Provider credit budget reached; automatic sync will resume when allowance is available.');
  }
}

export async function syncCreator(source, {
  rpc, providerFactory = options => new PublicReelProvider(options), providerToken,
  extract = extractTrack, upload = uploadProcessed, signal = AbortSignal.timeout(20 * 60000),
  log = console.log, now = () => Date.now(), beforeProviderStart = async () => {},
}) {
  const identity = { username: source.username, lease: source.lease };
  const call = (action, payload = {}) => rpc(action, { ...identity, ...payload });
  const stats = { username: source.username, checked: 0, published: 0, failed: 0, excluded: 0, complete: true };
  let leaseError;
  const heartbeat = setInterval(() => { void call('heartbeat').catch(error => { leaseError = error; }); }, 60000);
  heartbeat.unref?.();
  try {
    let job = source.job;
    const jobs = job ? [job] : [
      ...(source.discover ? [{ kind: 'discover' }] : []),
      ...(source.codes?.length ? [{ kind: 'recheck', codes: source.codes }] : []),
    ];
    for (const next of jobs) {
      signal.throwIfAborted(); if (leaseError) throw leaseError;
      // Existing run IDs are polled without buying the same scrape again, even
      // if credits have since run out. A new job checks credit before reserving.
      if (!next.runId) await beforeProviderStart(next);
      job = next.reservation ? next : await call('reserve', next);
      const provider = providerFactory({ token: providerToken, onStarted: runId => call('provider-started', { runId }) });
      const result = await provider.scrape({ username: source.username, since: job.since, limit: job.limit,
        codes: job.kind === 'recheck' ? job.codes : undefined, probe: job.kind === 'probe', maxCharge: job.maxCharge,
        runId: job.runId, attemptStartedAt: job.attemptStartedAt, signal });
      for (let i = 0; i < result.reels.length; i += 50) await call('observe', { reels: result.reels.slice(i, i + 50) });
      await call('job-complete', { complete: result.complete, cost: result.cost });
      stats.checked += result.reels.length;
      if (result.emptyOrPrivate) jobs.push({ kind: 'probe' });
      else stats.complete &&= result.complete;
      job = null;
    }
    for (const media of await call('ready')) {
      signal.throwIfAborted(); if (leaseError) throw leaseError;
      const directory = await mkdtemp(path.join(tmpdir(), 'coverlane-sync-'));
      try {
        const uploads = await call('upload', { code: media.code });
        const track = await extract(media, directory, signal);
        if (!meetsDurationMinimum(withCreatorPolicy(track, source.username))) {
          if (!Number.isFinite(track.duration) || track.duration <= 0) throw new Error('Invalid measured audio duration.');
          await call('duration-excluded', { code: media.code, duration: track.duration });
          stats.excluded++; continue;
        }
        if (!track.audio || !track.video || !track.artwork) throw new Error('Audio, video and poster must all be ready before publishing.');
        await upload(track, directory, uploads, { signal });
        if (leaseError) throw leaseError;
        await call('publish', { code: media.code, track });
        stats.published++; log(`${source.username}/${media.code}: published`);
      } catch (error) {
        stats.failed++;
        await call('candidate-failed', { code: media.code, message: safeSyncError(error) });
        log(`${source.username}/${media.code}: media retry scheduled`);
      } finally { await rm(directory, { recursive: true, force: true }); }
    }
    await call('finish');
    return { ...stats, finishedAt: new Date(now()).toISOString() };
  } catch (error) {
    const message = safeSyncError(error);
    const terminal = error.providerRunTerminal === true;
    await call('failed', { message, terminal, ...(Number.isFinite(error.providerCost) ? { cost: error.providerCost } : {}) }).catch(() => {});
    throw new Error(message);
  } finally { clearInterval(heartbeat); }
}
