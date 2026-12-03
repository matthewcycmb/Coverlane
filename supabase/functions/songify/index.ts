import { createHandler } from './handler.mjs';

const base = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
async function call(path: string, options: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, { ...options, headers: { ...headers, 'Content-Type': 'application/json', ...options.headers }, signal: options.signal || AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Storage/database request failed (${response.status})`);
  return response.json();
}
const bucket = '/storage/v1/object';
const storage = {
  async signMany(files: string[], expiresIn: number) {
    const urls: Record<string, string> = {};
    for (let i = 0; i < files.length; i += 500) {
      const items = await call(`${bucket}/sign/songify-media`, { method: 'POST', body: JSON.stringify({ paths: files.slice(i, i + 500), expiresIn }), signal: AbortSignal.timeout(1500) });
      for (const item of items) if (item.path && item.signedURL && !item.error) urls[item.path] = `${base}/storage/v1${item.signedURL}`;
    }
    return urls;
  },
  async sign(file: string, expiresIn: number) { const result = await call(`${bucket}/sign/songify-media/${encodeURIComponent(file)}`, { method: 'POST', body: JSON.stringify({ expiresIn }) }); return `${base}/storage/v1${result.signedURL}`; },
  async put(file: string, bytes: Uint8Array, type: string) { await call(`${bucket}/songify-media/${encodeURIComponent(file)}`, { method: 'POST', headers: { 'Content-Type': type }, body: new Uint8Array(bytes).buffer }); },
  async remove(files: string[]) { for (let i = 0; i < files.length; i += 100) await call(`${bucket}/songify-media`, { method: 'DELETE', body: JSON.stringify({ prefixes: files.slice(i, i + 100) }) }); },
  async list(prefix: string) {
    const files: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const items = await call(`${bucket}/list/songify-media`, { method: 'POST', body: JSON.stringify({ prefix: '', search: prefix, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }) });
      files.push(...items.filter((item: { name: string }) => item.name.startsWith(prefix)).map((item: { name: string }) => item.name));
      if (items.length < 100) break;
    }
    return files;
  },
};
Deno.serve(createHandler({
  adminToken: Deno.env.get('SONGIFY_ADMIN_TOKEN'), storage,
  rpc: async (action: string, actor: string | null = null, payload: Record<string, unknown> = {}) => {
    if (action === 'revoke') await call('/rest/v1/rpc/cl_creator_access', { method: 'POST', body: JSON.stringify({ action: 'revoke', payload: { username: actor } }) });
    return action === 'media-candidates'
      ? call('/rest/v1/rpc/sf_media_candidates', { method: 'POST', body: JSON.stringify({ asset: payload.file, owner_name: actor }) })
      : call('/rest/v1/rpc/sf_api', { method: 'POST', body: JSON.stringify({ action, actor, payload }) });
  },
}));
