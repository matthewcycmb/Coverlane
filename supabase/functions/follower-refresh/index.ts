import { createFollowerHandler, createProfileProvider } from './worker.mjs';

const base = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
Deno.serve(createFollowerHandler({
  token: Deno.env.get('COVERLANE_SYNC_WORKER_TOKEN'),
  provider: createProfileProvider({ token: Deno.env.get('COVERLANE_FOLLOWER_APIFY_TOKEN') }),
  rpc: async (action: string, payload: unknown = {}) => {
    const response = await fetch(`${base}/rest/v1/rpc/cl_follower_api`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }), signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error('Follower catalog update failed');
    return response.json();
  },
}));
