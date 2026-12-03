// Developer-only resumable queue. Existing audio and owner hide/delete choices
// are retained by Importer. Credentials never enter the mobile application.
import { readFileSync, writeFileSync, existsSync, statfsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { parseImportProfile } from '../server/domain.mjs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const targets = process.argv.slice(2);
const output = process.env.IMPORT_RESULTS || '.data/creator-batch-results.json';
const results = existsSync(output) ? JSON.parse(readFileSync(output)) : [];
const free = () => { const d = statfsSync('.data'); return d.bavail * d.bsize; };
const request = async (route, body) => {
  // Start/cancel are idempotent: a repeated start returns the active import.
  // A dropped local keep-alive connection must not abandon a healthy job.
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`http://127.0.0.1:${process.env.SONGIFY_PORT || 8787}${route}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${process.env.SONGIFY_ADMIN_TOKEN}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
      const data = await r.json(); if (!r.ok) throw Object.assign(new Error(data.error), { status: r.status }); return data;
    } catch (error) {
      if (error.status || attempt >= 4) throw error;
      await delay(Math.min(1000 * 2 ** attempt, 8000));
    }
  }
};
for (const profile of targets) {
  const { username, source } = parseImportProfile(profile);
  if (results.some(r => r.username === username && r.status === 'complete')) continue;
  let paused = false;
  for (let attempt = 0; attempt < 16; attempt++) {
    let job;
    for (let wait = 0; wait < 360; wait++) {
      try { job = await request('/api/imports', { profile }); break; }
      catch (e) { if (e.status !== 409) throw e; await delay(5000); }
    }
    if (!job) throw new Error('Another import is still active. Batch is saved for retry.');
    console.log(`${username}: started ${job.id}`);
    let last = 0, diskPause = false;
    for (;;) {
      await delay(3000); job = await request(`/api/imports/${job.id}`);
      if (Date.now() - last > 20000) { console.log(`${username}: ${job.status}, ${job.processed}/${job.discovered}, saved ${job.imported}, skipped ${job.skipped || 0}, failed ${job.failed.length}`); last = Date.now(); }
      if (!['queued', 'discovering', 'importing'].includes(job.status)) break;
      if (free() < 768 * 1024 ** 2 && !diskPause) {
        diskPause = true; await request(`/api/imports/${job.id}/cancel`, {});
        console.log(`${username}: preserving saved tracks while verified hosted media copies are reclaimed`);
      }
    }
    results.push(job); writeFileSync(output, JSON.stringify(results, null, 2));
    console.log(`${username}: ${job.status}: ${job.message}`);
    if (diskPause || job.needsStorage) {
      for (let wait = 0; wait < 60 && free() < 1024 * 1024 ** 2; wait++) await delay(5000);
      if (free() >= 1024 * 1024 ** 2) continue;
      paused = true; break;
    }
    if (job.needsBrowserAttention && source === 'instagram') throw new Error('Instagram needs a browser check. Remaining targets are preserved for retry.');
    break;
  }
  if (paused) throw new Error('Media is saved, but more disk space is needed to continue the queue.');
  await delay(3000);
}
