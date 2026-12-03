import test from 'node:test';
import assert from 'node:assert/strict';
import { createFollowerHandler, createProfileProvider, normalizeFollowerResults, refreshFollowerCounts } from '../../supabase/functions/follower-refresh/worker.mjs';
import { createHandler } from '../../supabase/functions/songify/handler.mjs';

const username = 'guitar.test';
const runId = 'followerRun1234567';
const datasetId = 'followerData123456';
const job = { usernames: [username], maxCharge: 0.02, phase: 'reserved' };
function fixture({ pending = false, provider = {}, rpc: custom } = {}) {
  const calls = [];
  const rpc = async (action, payload = {}) => {
    calls.push({ action, payload });
    if (custom) { const value = await custom(action, payload); if (value !== undefined) return value; }
    if (action === 'peek') return { enabled: true, due: true, busy: false, pending };
    if (action === 'claim') return { status: 'claimed', lease: 'lease1', job: pending ? { ...job, runId, phase: 'running' } : job };
    if (action === 'finish') return { updated: 1 };
    if (action === 'unavailable') return { status: 'provider_unavailable' };
    return true;
  };
  return { calls, rpc, provider: {
    usage: async () => 1,
    start: async () => ({ id: runId, status: 'READY' }),
    run: async () => ({ id: runId, status: 'SUCCEEDED', defaultDatasetId: datasetId, usageTotalUsd: 0.0026 }),
    results: async () => [{ username, followersCount: 12510, isPrivate: false }],
    ...provider,
  } };
}

test('normalizes exact counts including legitimate zero and decreases; missing counts are not zero', () => {
  assert.deepEqual(normalizeFollowerResults([{ username: 'GUITAR.TEST', followersCount: 0 }], [username]), [{ username, followersCount: 0 }]);
  for (const followersCount of [null, undefined, '', '10K', '1234', -1, 1.5, Infinity, NaN, 10_000_000_001]) {
    assert.ok(normalizeFollowerResults([{ username, followersCount }], [username])[0].error);
  }
  assert.equal(normalizeFollowerResults([{ username, followersCount: 35 }], [username])[0].followersCount, 35);
});
test('rejects private accounts, error rows, duplicates, foreign usernames and incomplete datasets safely', () => {
  for (const patch of [{ isPrivate: true }, { private: true }, { error: 'blocked' }]) {
    assert.ok(normalizeFollowerResults([{ username, followersCount: 45, ...patch }], [username])[0].error);
  }
  assert.ok(normalizeFollowerResults([], [username])[0].error);
  assert.ok(normalizeFollowerResults([{ error: 'not_found', inputUrl: 'https://instagram.com/elsewhere' }], [username])[0].error);
  assert.ok(normalizeFollowerResults([{ username, followersCount: 2 }, { username, followersCount: 3 }], [username])[0].error);
  assert.throws(() => normalizeFollowerResults([{ username: 'someone.else', followersCount: 40 }], [username]));
});
test('starts only after durable budget reservation and start intent, then yields while provider runs', async () => {
  const f = fixture();
  assert.equal((await refreshFollowerCounts(f)).status, 'waiting');
  assert.deepEqual(f.calls.map(c => c.action), ['peek', 'claim', 'starting', 'started', 'defer']);
  assert.equal(f.calls[1].payload.accountUsageUsd, 1);
  assert.equal(f.calls[3].payload.runId, runId);
});
test('resumes the paid run without another start or usage check, including when credit guard is reached', async () => {
  const f = fixture({ pending: true, provider: { usage: async () => assert.fail('usage queried on resume'), start: async () => assert.fail('duplicate charge') } });
  assert.equal((await refreshFollowerCounts(f)).updated, 1);
  const finished = f.calls.find(c => c.action === 'finish').payload;
  assert.equal(finished.cost, 0.0026);
  assert.deepEqual(finished.results, [{ username, followersCount: 12510 }]);
});
test('an ambiguous start is deferred without retrying the paid POST', async () => {
  let starts = 0;
  const f = fixture({ provider: { start: async () => { starts++; throw new Error('timeout'); } } });
  await assert.rejects(refreshFollowerCounts(f));
  assert.equal(starts, 1);
  assert.equal(f.calls.at(-1).action, 'defer');
  assert.ok(!f.calls.some(c => c.action === 'finish'));
});
test('budget pause, disabled, idle, busy and unavailable usage never start the provider', async () => {
  for (const state of [{ enabled: false }, { enabled: true, busy: true }, { enabled: true, due: false }]) {
    const f = fixture({ rpc: async a => a === 'peek' ? state : undefined, provider: { usage: async () => assert.fail('unnecessary usage'), start: async () => assert.fail('paid start') } });
    await refreshFollowerCounts(f);
    assert.deepEqual(f.calls.map(c => c.action), ['peek']);
  }
  const budget = fixture({ rpc: async a => a === 'claim' ? { status: 'budget_paused' } : undefined, provider: { start: async () => assert.fail('paid start') } });
  assert.equal((await refreshFollowerCounts(budget)).status, 'budget_paused');
  const unavailable = fixture({ provider: { usage: async () => { throw new Error('failed'); }, start: async () => assert.fail('paid start') } });
  assert.equal((await refreshFollowerCounts(unavailable)).status, 'provider_unavailable');
});
test('partial results preserve missing users, terminal failures do not publish counts, unknown costs retain reservation', async () => {
  const f = fixture({ pending: true, provider: { run: async () => ({ id: runId, status: 'FAILED', usageTotalUsd: 0 }), results: async () => assert.fail('failed result fetch') } });
  await refreshFollowerCounts(f);
  const payload = f.calls.find(c => c.action === 'finish').payload;
  assert.equal(payload.cost, null);
  assert.equal(payload.results[0].followersCount, undefined);
  assert.ok(payload.results[0].error);
  const mixed = normalizeFollowerResults([{ username, followersCount: 11 }], [username, 'another.creator']);
  assert.equal(mixed[0].followersCount, 11);
  assert.ok(mixed[1].error);
});
test('provider passes a hard charge cap and disables paid extras; malformed run IDs never reach the API', async () => {
  const requests = [];
  const provider = createProfileProvider({ token: 'private-token', fetcher: async (url, options) => {
    requests.push({ url, options }); return Response.json({ data: { id: runId, status: 'READY' } });
  } });
  await provider.start(job);
  assert.match(requests[0].url, /maxTotalChargeUsd=0.02&forcePermissionLevel=LIMITED_PERMISSIONS/);
  assert.deepEqual(JSON.parse(requests[0].options.body), { usernames: [username], includeAboutSection: false });
  assert.equal(requests[0].url.includes('private-token'), false);
  await assert.rejects(provider.start({ ...job, maxCharge: 50 }));
  await assert.rejects(provider.run('../users/me'));
  await assert.rejects(provider.results('bad', 1));
  assert.equal(requests.length, 1);
});
test('gateway authenticates every action and never exposes provider/database errors or permits write actions', async () => {
  const token = 'x'.repeat(64);
  const handler = createFollowerHandler({ token, rpc: async () => { throw new Error('secret-token database URL'); } });
  const request = (action, auth = token) => new Request('https://example.test', { method: 'POST', headers: { Authorization: `Bearer ${auth}` }, body: JSON.stringify({ action }) });
  assert.equal((await handler(request('tick', 'invalid'))).status, 401);
  assert.equal((await handler(request('finish'))).status, 400);
  const failure = await handler(request('health'));
  assert.equal(failure.status, 503);
  assert.equal((await failure.text()).includes('secret-token'), false);
});

test('follower-only catalog changes invalidate mobile ETags and appear in the website response', async () => {
  let profile = { username, name: 'Guitar', followers: '12.5K', followersCount: 12500, tracks: [] };
  const handler = createHandler({ rpc: async action => action === 'catalog' ? [profile] : null, storage: {}, adminToken: 'admin' });
  const url = 'https://example.test/functions/v1/songify/api/library';
  const initial = await handler(new Request(url));
  assert.equal(initial.status, 200);
  const headers = { 'If-None-Match': initial.headers.get('ETag') };
  assert.equal((await handler(new Request(url, { headers }))).status, 304);
  profile = { ...profile, followers: '12.6K', followersCount: 12600, followersUpdatedAt: new Date().toISOString() };
  const fresh = await handler(new Request(url, { headers }));
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).playlists[0].followers, '12.6K');
  const web = await handler(new Request('https://example.test/functions/v1/songify/api/web-library'));
  assert.equal((await web.json()).playlists[0].followers, '12.6K');
});
