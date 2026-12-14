// Small sequential reads bound database/API memory. Share only work already in
// flight in this isolate; settled results are never cached, including failures.
export function createCatalogRpc(call) {
  const pending = new Map();
  async function catalog(actor) {
    if (pending.has(actor)) return pending.get(actor);
    const request = (async () => {
      const profiles = [], cursors = new Set();
      const signal = AbortSignal.timeout(10000);
      let after_name = null;
      do {
        const page = await call('/rest/v1/rpc/sf_catalog_page', {
          method: 'POST', body: JSON.stringify({ actor, after_name }), signal,
        });
        if (!Array.isArray(page) || page.length > 20) throw new Error('Invalid catalog page');
        for (const row of page) {
          if (typeof row.cursor !== 'string' || cursors.has(row.cursor) || !row.profile) throw new Error('Invalid catalog cursor');
          cursors.add(row.cursor);
          profiles.push(row.profile);
        }
        if (page.length < 20) return profiles;
        after_name = page.at(-1).cursor;
      } while (!signal.aborted);
      throw new Error('Catalog read timed out');
    })();
    pending.set(actor, request);
    try { return await request; }
    finally { pending.delete(actor); }
  }
  return async (action, actor = null, payload = {}) => {
    if (action === 'health') return call('/rest/v1/sf_creators?select=username&limit=1');
    if (action === 'catalog') return catalog(actor);
    if (action === 'revoke') await call('/rest/v1/rpc/cl_creator_access', {
      method: 'POST', body: JSON.stringify({ action: 'revoke', payload: { username: actor } }),
    });
    return action === 'media-candidates'
      ? call('/rest/v1/rpc/sf_media_candidates', { method: 'POST', body: JSON.stringify({ asset: payload.file, owner_name: actor }) })
      : call('/rest/v1/rpc/sf_api', { method: 'POST', body: JSON.stringify({ action, actor, payload }) });
  };
}
