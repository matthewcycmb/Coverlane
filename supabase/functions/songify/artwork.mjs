// Prepare first-screen artwork in one Storage call, instead of making every
// thumbnail perform its own database lookup + signing request + redirect.
// Only publicProfile() results may enter this manifest. The bucket stays private.
export function createArtworkManifest(storage, now = Date.now, limit = 15) {
  return createManifest(storage, profiles => profiles.flatMap(p => [p.avatar, p.banner, p.playlistCover,
    ...p.tracks.slice(0, limit).map(t => t.artwork),
    ...(p.creatorPlaylists || []).map(list => list.cover || p.tracks.find(t => t.id === list.trackIds[0])?.artwork),
  ]).filter(file => typeof file === 'string' && /^[\w.-]+\.(jpg|png|webp)$/.test(file)), now);
}

// Prepare likely first plays alongside artwork. The player keeps canonical
// media URLs in its queue and resolves these only when instantiating an item.
export function createPlaybackManifest(storage, now = Date.now, limit = 15) {
  return createManifest(storage, profiles => profiles.flatMap(p => p.tracks.slice(0, limit).map(t => t.audio))
    .filter(file => typeof file === 'string' && /^[\w.-]+\.m4a$/.test(file)), now);
}
function createManifest(storage, select, now) {
  const cache = new Map();
  let pending;
  return async profiles => {
    if (!storage.signMany) return undefined;
    const files = [...new Set(select(profiles))];
    if (pending) await pending;
    const time = now();
    for (const [file, item] of cache) if (item.expiresAt <= time + 30000) cache.delete(file);
    const missing = files.filter(file => !cache.has(file));
    if (missing.length) {
      pending = (async () => {
        try {
          const urls = await storage.signMany(missing, 300);
          for (const file of missing) if (urls[file]) cache.set(file, { url: urls[file], expiresAt: time + 300000 });
        } catch { /* Images can still load through the authorized media route. */ }
      })();
      await pending; pending = undefined;
    }
    const entries = files.flatMap(file => cache.has(file) ? [[file, cache.get(file)]] : []);
    // Never return cached entries that disappeared from the current public catalog.
    const result = { expiresAt: Math.min(time + 300000, ...entries.map(([, item]) => item.expiresAt)), urls: Object.fromEntries(entries.map(([file, item]) => [file, item.url])) };
    if (cache.size > 2048) cache.clear();
    return result;
  };
}
