import { gzipSync, gunzipSync, strFromU8, strToU8 } from 'fflate';

// Keep short-lived Storage URLs on the live page for fast artwork loading, but
// record the public media route. A replay can't run React's expired-URL fallback.
// That route rechecks publication before issuing a fresh image URL.
export function replayArtwork(snapshots: unknown[], apiOrigin: string): unknown[] {
  let api: URL;
  try { api = new URL(apiOrigin); } catch { return snapshots; }
  const imageUrl = (value: unknown): unknown => {
    if (typeof value !== 'string') return value;
    try {
      const url = new URL(value);
      if (url.origin !== api.origin || url.username || url.password) return value;
      const prefix = '/storage/v1/object/sign/songify-media/';
      if (!url.pathname.startsWith(prefix)) return value;
      const file = decodeURIComponent(url.pathname.slice(prefix.length));
      if (!/^[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(file)) return value;
      return `${apiOrigin.replace(/\/$/, '')}/media/${encodeURIComponent(file)}`;
    } catch { return value; }
  };
  const visit = (value: unknown): unknown => {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      const next = value.map(visit);
      return next.some((v, i) => v !== value[i]) ? next : value;
    }
    const node = value as Record<string, unknown>;
    let next = node;
    for (const [key, item] of Object.entries(node)) {
      let updated = visit(item);
      if (key === 'attributes' && updated && typeof updated === 'object' && !Array.isArray(updated)) {
        const attrs = updated as Record<string, unknown>, src = imageUrl(attrs.src);
        if (src !== attrs.src) updated = { ...attrs, src };
      }
      if (updated !== item) { if (next === node) next = { ...node }; next[key] = updated; }
    }
    return next;
  };
  return snapshots.map(snapshot => {
    if (!snapshot || typeof snapshot !== 'object') return snapshot;
    const event = snapshot as Record<string, unknown>;
    if (event.type !== 2 && event.type !== 3) return snapshot;
    try {
      // The recorder currently compresses full DOM snapshots and mutations
      // before before_send. Also support plain snapshots without SDK internals.
      const compressed = typeof event.data === 'string' && event.data.startsWith('\x1f\x8b');
      const data = compressed ? JSON.parse(strFromU8(gunzipSync(strToU8(event.data as string, true)))) : event.data;
      const updated = visit(data);
      if (updated === data) return snapshot;
      return { ...event, data: compressed ? strFromU8(gzipSync(strToU8(JSON.stringify(updated))), true) : updated };
    } catch { return snapshot; } // An unknown recorder encoding must never break capture.
  });
}
