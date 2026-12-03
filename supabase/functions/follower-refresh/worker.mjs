// No creator login, media downloads, or public-client credentials. Each tick
// either starts one bounded batch or resumes that exact provider run.
export const PROFILE_ACTOR = 'apify~instagram-profile-scraper';
const terminal = new Set(['SUCCEEDED', 'FAILED', 'TIMED-OUT', 'ABORTED']);
const validHandle = name => typeof name === 'string' && /^[a-z0-9_][a-z0-9_.]{0,29}$/.test(name);
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9]{10,30}$/.test(id);

export function normalizeFollowerResults(items, usernames) {
  if (!Array.isArray(items) || items.length > 100) throw new Error('Invalid profile dataset');
  const wanted = new Set(usernames);
  const grouped = new Map();
  for (const row of items) {
    const name = typeof row?.username === 'string' ? row.username.toLowerCase() : null;
    // An error row may contain just inputUrl. Leave that requested creator
    // missing rather than guessing ownership from an arbitrary URL.
    if (!name && (row?.error || row?.errorDescription)) continue;
    if (!wanted.has(name)) throw new Error('Unrequested profile in dataset');
    grouped.set(name, [...(grouped.get(name) || []), row]);
  }
  return usernames.map(username => {
    const rows = grouped.get(username) || [];
    const row = rows[0];
    if (rows.length !== 1) return { username, error: rows.length ? 'Duplicate profile result' : 'Profile unavailable in this check' };
    if (row.error || row.errorDescription) return { username, error: 'Public profile could not be checked' };
    if (row.isPrivate === true || row.private === true) return { username, error: 'Profile is no longer public' };
    if (!Number.isSafeInteger(row.followersCount) || row.followersCount < 0 || row.followersCount > 10_000_000_000) {
      return { username, error: 'Follower count was missing or invalid' };
    }
    return { username, followersCount: row.followersCount };
  });
}

export function createProfileProvider({ token, fetcher = fetch }) {
  async function api(route, body) {
    if (!token) throw new Error('Profile provider is not configured');
    const response = await fetcher(`https://api.apify.com/v2/${route}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`Profile provider request failed (${response.status})`);
    return response.json();
  }
  return {
    async usage() {
      const used = (await api('users/me/usage/monthly'))?.data?.totalUsageCreditsUsdAfterVolumeDiscount;
      if (!Number.isFinite(used) || used < 0) throw new Error('Cannot verify provider usage');
      return used;
    },
    async start(job) {
      if (!Array.isArray(job.usernames) || !job.usernames.length || job.usernames.length > 100
        || !job.usernames.every(validHandle) || new Set(job.usernames).size !== job.usernames.length
        || !Number.isFinite(job.maxCharge) || job.maxCharge <= 0 || job.maxCharge > 0.30) throw new Error('Invalid profile batch');
      const { data } = await api(`acts/${PROFILE_ACTOR}/runs?timeout=300&memory=512&maxTotalChargeUsd=${job.maxCharge}&forcePermissionLevel=LIMITED_PERMISSIONS`,
        { usernames: job.usernames, includeAboutSection: false });
      if (!validId(data?.id)) throw new Error('Invalid provider run response');
      return data;
    },
    async run(runId) {
      if (!validId(runId)) throw new Error('Invalid provider run ID');
      const run = (await api(`actor-runs/${runId}`))?.data;
      if (run?.id !== runId) throw new Error('Provider run ID mismatch');
      return run;
    },
    async results(datasetId, count) {
      if (!validId(datasetId)) throw new Error('Invalid profile dataset ID');
      return api(`datasets/${datasetId}/items?clean=true&limit=${count + 1}`);
    },
  };
}

export async function refreshFollowerCounts({ rpc, provider }) {
  const state = await rpc('peek');
  if (!state.enabled || state.busy || !state.due) return { status: !state.enabled ? 'disabled' : state.busy ? 'busy' : state.status };
  let accountUsageUsd;
  if (!state.pending) {
    try { accountUsageUsd = await provider.usage(); }
    catch { return rpc('unavailable'); }
  }
  const claim = await rpc('claim', { accountUsageUsd });
  if (claim.status !== 'claimed') return claim;
  const { lease, job } = claim;
  const call = (action, payload = {}) => rpc(action, { lease, ...payload });
  try {
    let run;
    if (job.runId) run = await provider.run(job.runId);
    else {
      // Durable intent precedes the paid POST. A crash/timeout here pauses for
      // reconciliation, never silently starts and bills a duplicate job.
      await call('starting');
      run = await provider.start(job);
      await call('started', { runId: run.id });
    }
    if (!terminal.has(run.status)) {
      await call('defer');
      return { status: 'waiting', runId: run.id };
    }
    let results;
    if (run.status === 'SUCCEEDED') {
      const items = await provider.results(run.defaultDatasetId, job.usernames.length);
      try { results = normalizeFollowerResults(items, job.usernames); }
      catch { results = job.usernames.map(username => ({ username, error: 'Provider returned an invalid profile dataset' })); }
    } else results = job.usernames.map(username => ({ username, error: `Profile check ${run.status.toLowerCase()}` }));
    // Billing can lag a completed run. Keep the reservation if it still reads
    // zero/unknown; under-accounting must not open more of the spending limit.
    const cost = Number.isFinite(run.usageTotalUsd) && run.usageTotalUsd > 0 ? run.usageTotalUsd : null;
    return { status: 'finished', ...await call('finish', { runId: run.id, cost, results }) };
  } catch {
    await call('defer', { error: 'Profile provider or catalog update failed; saved work will be resumed.' }).catch(() => {});
    throw new Error('Follower refresh paused safely; inspect refresh status');
  }
}

async function sameSecret(actual, expected) {
  if (typeof expected !== 'string' || expected.length < 32 || !actual || actual.length > 256) return false;
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(actual), digest(expected)]);
  let difference = 0; for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export function createFollowerHandler({ token, rpc, provider }) {
  const reply = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    if (!await sameSecret(request.headers.get('Authorization')?.replace(/^Bearer /, ''), token)) return reply({ error: 'Unauthorized' }, 401);
    try {
      const body = await request.text();
      if (body.length > 1024) return reply({ error: 'Request too large' }, 413);
      const { action = 'tick' } = body ? JSON.parse(body) : {};
      if (action === 'health') return reply(await rpc('health'));
      if (action !== 'tick') return reply({ error: 'Invalid action' }, 400);
      return reply(await refreshFollowerCounts({ rpc, provider }));
    } catch { return reply({ error: 'Follower refresh could not finish; saved counts were retained.' }, 503); }
  };
}
