import { createSyncHandler } from './handler.mjs';

const base = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
async function call(path: string, body: unknown, extra: Record<string,string> = {}) {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Sync backend request failed');
  return result;
}
Deno.serve(createSyncHandler({
  token: Deno.env.get('COVERLANE_SYNC_WORKER_TOKEN'),
  rpc: (action: string, payload: unknown) => call('/rest/v1/rpc/cl_sync_api', { action, payload }),
  signUpload: async (file: string) => {
    const result = await call(`/storage/v1/object/upload/sign/songify-media/${encodeURIComponent(file)}`, {}, { 'x-upsert': 'true' });
    return `${base}/storage/v1${result.url}`;
  },
}));
