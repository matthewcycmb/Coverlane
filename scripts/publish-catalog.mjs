// Developer-only publishing worker. Never bundle keys or local source media.
import { readFile, writeFile, stat, mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { archivedSignature } from '../server/cloud-media.mjs';
const origin = process.env.SONGIFY_SUPABASE_URL || 'https://ouofneypzbgrshoeaofx.supabase.co';
const mime = { '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const digest = value => createHash('sha256').update(value).digest('hex');
const readJson = async (file, fallback) => { try { return JSON.parse(await readFile(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; } };
export async function publishCatalog(dataDir = '.data') {
  const keys = await readJson(path.join(dataDir, 'private/songify-supabase-keys.json'));
  const key = keys.find(k => k.name === 'service_role')?.api_key;
  if (!key) throw new Error('Provision the developer-only Supabase service key first.');
  const auth = { apikey: key, Authorization: `Bearer ${key}` };
  const request = async (route, options = {}) => {
    const { timeoutMs = 90000, ...fetchOptions } = options;
    // These operations read/reconcile catalog state or upsert identical bytes.
    // A closed keep-alive socket can be retried without duplicating media.
    // Permanent denials still stop immediately; an outage stays bounded.
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(origin + route, { ...fetchOptions, headers: { ...auth, ...fetchOptions.headers }, signal: AbortSignal.timeout(timeoutMs) });
        if (!response.ok) throw Object.assign(new Error(`Hosted catalog request failed (${response.status}).`), { status: response.status });
        return await response.json();
      } catch (error) {
        const transient = error.status ? [502, 503, 504].includes(error.status) : error instanceof TypeError || error.name === 'TimeoutError';
        if (!transient || attempt >= 2) throw error;
        await delay(250 * 2 ** attempt);
      }
    }
  };
  const rpc = (action, actor, payload) => request('/rest/v1/rpc/sf_api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, actor, payload }) });
  const stateFile = path.join(dataDir, 'private/publish-state.json');
  const state = await readJson(stateFile, { files: {} });
  let saving = Promise.resolve();
  const persist = () => {
    const snapshot = JSON.stringify(state);
    saving = saving.then(async () => {
      await writeFile(stateFile + '.tmp', snapshot, { mode: 0o600 });
      await rename(stateFile + '.tmp', stateFile);
    });
    return saving;
  };
  await mkdir(path.dirname(stateFile), { recursive: true });
  const library = await readJson(path.join(dataDir, 'library.json'));
  // Explicit operator removals are synchronized before any additions. A hosted
  // tombstone also makes a publisher with an older snapshot fail closed.
  for (const username of Object.keys(library.removedCreators || {})) {
    const removed = (await rpc('catalog', username, {}))[0];
    if (!removed) continue;
    await rpc('delete-start', username, {});
    const others = (await rpc('catalog', null, {})).filter(p => p.username !== username);
    const media = p => [p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner, ...(p.tracks || []).flatMap(t => [t.audio, t.video, t.artwork])].filter(Boolean);
    const shared = new Set(others.flatMap(media));
    const files = [...new Set(media(removed))].filter(f => !shared.has(f));
    for (let i = 0; i < files.length; i += 100) await request('/storage/v1/object/songify-media', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: files.slice(i, i + 100) }) });
    await rpc('delete-finish', username, {});
    for (const file of files) delete state.files[file];
    await persist(); console.log(`${username}: removed from hosted catalog and media`);
  }
  for (const profile of Object.values(library.playlists)) {
    const optedOut = async () => (await request(`/rest/v1/sf_deleted_creators?username_hash=eq.${digest(profile.username)}&select=username_hash`)).length > 0;
    if (await optedOut()) { console.log(`${profile.username}: account removed; synchronization skipped`); continue; }
    const files = [...new Set([profile.avatar, profile.banner, ...profile.tracks.flatMap(t => [t.audio, t.video, t.artwork])].filter(Boolean))];
    if (files.some(f => !/^[\w.-]+\.(m4a|mp4|jpg|png|webp)$/.test(f))) throw new Error('Unexpected media filename.');
    const uploaded = []; const queue = [...files]; let stopped = false;
    const workers = await Promise.allSettled(Array.from({ length: 2 }, async () => {
      try { while (!stopped) {
        const file = queue.shift(); if (!file) return;
        const local = path.join(dataDir, 'media', file);
        let info;
        try { info = await stat(local); }
        catch (error) {
          if (error.code === 'ENOENT' && state.files[file] && archivedSignature(dataDir, file) === state.files[file]) continue;
          throw error;
        }
        if (info.size > 50 * 1024 * 1024) throw new Error(`Media exceeds project file limit: ${file}`);
        const signature = `${info.size}:${info.mtimeMs}`;
        if (state.files[file] === signature) continue;
        await request(`/storage/v1/object/songify-media/${encodeURIComponent(file)}`, { method: 'POST', timeoutMs: 600000, headers: { 'Content-Type': mime[path.extname(file)], 'x-upsert': 'true' }, body: await readFile(local) });
        uploaded.push(file); state.files[file] = signature;
        // Checkpoint each successful file, even if a later upload fails. Await
        // both workers before retrying a batch so abandoned workers cannot pile up.
        await persist();
      } } catch (error) { stopped = true; throw error; }
    }));
    const failed = workers.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
    try { await rpc('import', profile.username, profile); }
    catch (error) {
      // Deletion can race a running import. Remove only this run's uploads that
      // no surviving creator references; never restore an opted-out creator.
      if (await optedOut()) {
        const others = await rpc('catalog', null, {});
        const shared = new Set(others.flatMap(p => [p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner, ...(p.tracks || []).flatMap(t => [t.audio, t.video, t.artwork])]));
        const orphaned = uploaded.filter(f => !shared.has(f));
        for (let i = 0; i < orphaned.length; i += 100) await request('/storage/v1/object/songify-media', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: orphaned.slice(i, i + 100) }) });
        for (const f of orphaned) delete state.files[f];
      }
      await persist(); throw error;
    }
    await persist();
    console.log(`${profile.username}: catalog synchronized, ${uploaded.length} media uploads; owner edits retained`);
  }
}
export function startCatalogPublisher(dataDir = '.data') {
  let running = false, last = '', stopped = false;
  const tick = async () => {
    if (running || stopped) return; running = true;
    try {
      const content = await readFile(path.join(dataDir, 'library.json')); const current = digest(content);
      if (current !== last) { await publishCatalog(dataDir); last = current; }
    } catch (error) { console.error('Hosted catalog synchronization:', error.message); }
    finally { running = false; }
  };
  const timer = setInterval(() => { void tick(); }, 60000); timer.unref(); void tick();
  return () => { stopped = true; clearInterval(timer); };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--watch')) { startCatalogPublisher(); setInterval(() => {}, 3600000); }
  else await publishCatalog();
}
