import { coverUploadHandler, readyNotification } from './handler.mjs';
const base = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const workerSecret = Deno.env.get('COVERLANE_UPLOAD_WORKER_TOKEN') || '';
const actor = Deno.env.get('COVERLANE_UPLOAD_ACTOR') || '';
const apify = Deno.env.get('COVERLANE_UPLOAD_APIFY_TOKEN') || '';
const enabled = () => !!(actor && apify && workerSecret);
const pushEnabled = () => Deno.env.get('COVERLANE_UPLOAD_PUSH_ENABLED') === 'true';
async function call(path: string, options: RequestInit = {}) {
  const r = await fetch(`${base}${path}`, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...options.headers }, signal: AbortSignal.timeout(15000) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.message || 'Upload service error.'), { status: body.code === '42501' ? 403 : ['22023','23514','23502','22P02'].includes(body.code) ? 400 : 503 });
  return body;
}
const rpc = (name: string, body: object) => call(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(body) });
const worker = (operation: string, input: object = {}) => rpc('cl_cover_upload_worker', { operation, input });
async function dispatch() {
  if (!enabled() || !await rpc('cl_cover_dispatch', {})) return;
  const usageResponse = await fetch('https://api.apify.com/v2/users/me/usage/monthly', { headers: { Authorization: `Bearer ${apify}` }, signal: AbortSignal.timeout(10000) });
  const used = (await usageResponse.json()).data?.totalUsageCreditsUsdAfterVolumeDiscount;
  // Stay below the configured $10 usage limit (not included credit). Billing can lag, so
  // reserve headroom for concurrent runs and fail closed on unknown usage.
  if (!usageResponse.ok || typeof used !== 'number' || used >= 9.70) {
    await call('/rest/v1/cl_cover_uploads?status=eq.queued', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ error: 'Processing is temporarily paused. Your upload is saved.' }) });
    return;
  }
  // Separate private media worker: no Instagram scraping or full catalog scan.
  const r = await fetch(`https://api.apify.com/v2/acts/${actor}/runs?memory=1024&timeout=1200`, { method: 'POST', headers: { Authorization: `Bearer ${apify}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(12000) });
  if (!r.ok) console.error('Cover upload worker could not start', r.status); // queue retries via cron
}
async function expo(path: string, body: object) {
  const token = Deno.env.get('COVERLANE_EXPO_PUSH_ACCESS_TOKEN');
  const r = await fetch(`https://exp.host/--/api/v2/push/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`Push service ${r.status}`);
  return r.json();
}
async function maintenance() {
  const pending = pushEnabled() ? await worker('push-claim') : [];
  if (pending.length) {
    try {
      const response = await expo('send', pending.map(readyNotification));
      for (let i = 0; i < pending.length; i++) {
        const ticket = response.data?.[i]; const row = pending[i];
        await worker('push-result', { id: row.upload_id, token: row.token, ticket: ticket?.status === 'ok' ? ticket.id : null,
          error: ticket?.status === 'ok' ? null : ticket?.details?.error || 'Push delivery temporarily unavailable', permanent: ['DeviceNotRegistered','MessageTooBig','InvalidCredentials'].includes(ticket?.details?.error) });
      }
    } catch { console.error('Cover notification delivery will retry.'); }
  }
  const receipts = await worker('receipts');
  if (receipts.length) {
    try {
      const response = await expo('getReceipts', { ids: receipts.map((r: { ticket_id: string }) => r.ticket_id) });
      for (const row of receipts) {
        const receipt = response.data?.[row.ticket_id];
        if (receipt) await worker('receipt-result', { ticket: row.ticket_id, ok: receipt.status === 'ok', error: receipt.details?.error });
      }
    } catch { console.error('Cover notification receipt check will retry.'); }
  }
  const cleanup = await worker('cleanup');
  for (const row of cleanup) {
    try {
      await call('/storage/v1/object/coverlane-uploads', { method: 'DELETE', body: JSON.stringify({ prefixes: [`${row.user_id}/${row.id}/video`, `${row.user_id}/${row.id}/image`] }) });
      await worker('cleaned', { id: row.id });
    } catch { console.error('Cover source cleanup will retry.'); }
  }
  const garbage = await call(`/rest/v1/cl_cover_upload_garbage?due_at=lte.${encodeURIComponent(new Date().toISOString())}&limit=20`);
  for (const row of garbage) {
    try {
      await call(`/storage/v1/object/${row.bucket}`, { method: 'DELETE', body: JSON.stringify({ prefixes: [row.path] }) });
      await call(`/rest/v1/cl_cover_upload_garbage?bucket=eq.${row.bucket}&path=eq.${encodeURIComponent(row.path)}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
    } catch { console.error('Deleted upload cleanup will retry.'); }
  }
}
Deno.serve(coverUploadHandler({
  enabled, pushEnabled, dispatch, maintenance, worker,
  background: (p: Promise<unknown>) => EdgeRuntime.waitUntil(p.catch(() => console.error('Cover background work will retry.'))),
  isWorker: async (token: string) => {
    if (!workerSecret || !token) return false;
    const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
    const [a,b] = await Promise.all([hash(token),hash(workerSecret)]); let mismatch = 0;
    for (let i=0;i<a.length;i++) mismatch |= a[i]^b[i]; return mismatch === 0;
  },
  userForToken: async (token: string) => {
    const r = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    return r.ok ? r.json() : null;
  },
  limit: (id: string) => rpc('sf_api', { action: 'limit', payload: { key: `cover-upload:${id}`, seconds: 60, max: 60 } }),
  user: (caller: string, operation: string, input: object) => rpc('cl_cover_upload_api', { caller, operation, input }),
  assets: async (job: { user_id: string; id: string; username: string }) => {
    const downloads: Record<string,string> = {}, uploads: Record<string,string> = {};
    for (const name of ['video','image']) {
      const result = await call(`/storage/v1/object/sign/coverlane-uploads/${job.user_id}/${job.id}/${name}`, { method: 'POST', body: JSON.stringify({ expiresIn: 1200 }) });
      downloads[name] = `${base}/storage/v1${result.signedURL}`;
    }
    const stem = `${job.username}-upload-${job.id.replaceAll('-','')}`;
    for (const suffix of ['m4a','mp4','jpg']) {
      const result = await call(`/storage/v1/object/upload/sign/songify-media/${stem}.${suffix}`, { method: 'POST', headers: { 'x-upsert': 'true' }, body: '{}' });
      uploads[suffix] = `${base}/storage/v1${result.url}`;
    }
    return { downloads, uploads };
  },
}));
