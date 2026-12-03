import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePublicReel, PublicReelProvider, nextCandidateCheck } from '../public-reel-provider.mjs';
import { safeSyncError, syncCreator } from '../cloud-sync-worker.mjs';
import { createSyncHandler } from '../../supabase/functions/creator-sync/handler.mjs';
import { CreatorSync } from '../sync.mjs';

const raw = (extra = {}) => ({ shortCode: 'Reel_1000', ownerUsername: 'alice', type: 'Video', caption: 'New cover', timestamp: '2026-12-01T10:00:00Z', likesCount: 1000, videoUrl: 'https://scontent.cdninstagram.com/video.mp4', ...extra });
const media = normalizePublicReel(raw(), 'alice');
test('public discovery accepts exact like counts and rejects mismatched/private/unsafe sources', () => {
  assert.equal(media.likeCount, 1000);
  for (const value of [-1, null, '1.2K', 1000.2]) assert.equal(normalizePublicReel(raw({ likesCount: value }), 'alice').likeCount, null);
  assert.equal(normalizePublicReel(raw({ likesCount: 999 }), 'alice').likeCount, 999);
  for (const value of [{ ownerUsername: 'bob' }, { ownerIsPrivate: true }, { shortCode: '../file' }, { type: 'Image' }, { timestamp: 'yesterday' }, { videoUrl: 'http://127.0.0.1/file' }, { videoUrl: 'https://cdninstagram.com.evil.example/file' }, { error: 'login_required' }]) assert.throws(() => normalizePublicReel(raw(value), 'alice'));
  assert.equal(normalizePublicReel(raw({ videoUrl: null }), 'alice').videoUrl, null);
  const muted = normalizePublicReel(raw({ audioUrl: 'https://scontent.cdninstagram.com/audio.mp4', musicInfo: { should_mute_audio: true } }), 'alice');
  assert.equal(muted.videoUrl, null); assert.equal(muted.audioUrl, null);
});

test('below-threshold candidates are rechecked quickly, then weekly without expiring', () => {
  const now = Date.parse('2026-12-01');
  assert.equal(Date.parse(nextCandidateCheck('2026-11-30', 0, now)) - now, 6 * 3600000);
  assert.equal(Date.parse(nextCandidateCheck('2026-01-01', 0, now)) - now, 7 * 86400000);
  assert.equal(Date.parse(nextCandidateCheck('2026-11-30', 100, now)) - now, 7 * 86400000);
});

test('public provider persists run IDs, disables optional charges, and does not mark capped/failed discovery complete', async () => {
  let message = 'Crawled 1/1 pages, 0 failed requests', count = 1, cost = .0036;
  const seen = [], started = [];
  const provider = new PublicReelProvider({ token: 'test', sleep: async () => {}, onStarted: id => started.push(id), fetcher: async (url, options) => {
    seen.push({ url, body: options.body && JSON.parse(options.body) });
    if (url.includes('/logs/')) return new Response('Scraper finished');
    return Response.json(url.includes('/datasets/') ? Array.from({ length: count }, (_, i) => raw({ shortCode: `Reel_${1000+i}` })) : { data: { id: 'run01234567890', status: 'SUCCEEDED', defaultDatasetId: 'dataset', statusMessage: message, usageTotalUsd: cost } });
  } });
  const options = { username: 'alice', since: '2026-11-30', limit: 2, maxCharge: .1 };
  assert.equal((await provider.scrape(options)).complete, true);
  assert.deepEqual(started, ['run01234567890']);
  assert.equal(seen[0].body.includeDownloadedVideo, false);
  assert.equal(seen[0].body.includeTranscript, false);
  assert.ok(seen[0].url.includes('maxTotalChargeUsd=0.1'));
  count = 2; assert.equal((await provider.scrape(options)).complete, false);
  count = 1; message = 'Crawled 1/2 pages, 1 failed requests'; assert.equal((await provider.scrape(options)).complete, false);
  message = 'Finished! 1 succeeded, 1 failed'; assert.equal((await provider.scrape(options)).complete, false);
  message = 'Done'; cost = .099; assert.equal((await provider.scrape(options)).complete, false);
  seen.length = 0; cost = .0036;
  await provider.scrape({ ...options, runId: 'run01234567890' });
  assert.ok(seen[0].url.includes('/actor-runs/run01234567890')); assert.equal(seen[0].body, undefined);
});

test('recheck batches reject missing and unexpected results; provider errors cannot become empty success', async () => {
  let items = [raw()];
  const provider = new PublicReelProvider({ token: 'test', fetcher: async url => url.includes('/logs/') ? new Response('Scraper finished') : Response.json(url.includes('/datasets/') ? items : { data: { id: 'run01234567890', status: 'SUCCEEDED', defaultDatasetId: 'data', usageTotalUsd: .0036 } }) });
  assert.equal((await provider.scrape({ username: 'alice', codes: ['Reel_1000','Reel_2000'] })).complete, false);
  await assert.rejects(provider.scrape({ username: 'alice', codes: ['Reel_2000'] }), /unrequested/);
  items = [{ error: 'restricted' }]; await assert.rejects(provider.scrape({ username: 'alice' }), error => {
    assert.match(error.message, /returned an error/); assert.equal(error.providerCost, .0036); assert.equal(error.providerRunTerminal, true); return true;
  });
});

test('empty dated discovery needs an independent public latest-Reel check', async () => {
  let items = [{ error: 'no_items', errorDescription: 'Empty or private data for provided input' }];
  const inputs = [];
  const provider = new PublicReelProvider({ token: 'test', fetcher: async (url, options) => {
    if (options.body) inputs.push(JSON.parse(options.body));
    if (url.includes('/logs/')) return new Response('Scraper finished');
    return Response.json(url.includes('/datasets/') ? items : { data: { id: 'run01234567890', status: 'SUCCEEDED', defaultDatasetId: 'data', usageTotalUsd: .0036 } });
  } });
  const scan = await provider.scrape({ username: 'alice', since: '2026-12-02' });
  assert.equal(scan.complete, false); assert.equal(scan.emptyOrPrivate, true);
  await assert.rejects(provider.scrape({ username: 'alice', since: '2026-12-02', probe: true }), /returned an error/);
  items = [];
  assert.equal((await provider.scrape({ username: 'alice', since: '2026-12-02' })).emptyOrPrivate, true);
  assert.equal((await provider.scrape({ username: 'alice', since: '2026-12-02', probe: true })).complete, false);
  items = [raw()];
  assert.equal((await provider.scrape({ username: 'alice', since: '2026-12-02', probe: true })).complete, true);
  assert.equal((await provider.scrape({ username: 'alice', since: '2026-11-30', probe: true })).complete, false);
  assert.equal(inputs.at(-1).onlyPostsNewerThan, undefined);
  assert.equal(inputs.at(-1).skipPinnedPosts, true); assert.equal(inputs.at(-1).resultsLimit, 1);
});

test('budget-stop logs reject optimistic completion before provider billing settles', async () => {
  const provider = new PublicReelProvider({ token: 'test', fetcher: async url => {
    if (url.includes('/logs/')) return new Response('INFO Reached max data limit, aborting the run\nINFO Scraper finished');
    return Response.json(url.includes('/datasets/') ? [raw()] : { data: {
      id:'run01234567890',status:'SUCCEEDED',defaultDatasetId:'data',statusMessage:'Scraper finished',usageTotalUsd:.001,
    } });
  } });
  const result=await provider.scrape({username:'alice',limit:500,maxCharge:.60,runId:'run01234567890'});
  assert.equal(result.reels.length,1);
  assert.equal(result.complete,false);
});

test('resumed runs keep old evidence but inspect only the explicitly resumed attempt',async()=>{
  const before=new Date(Date.now()-10000).toISOString(),after=new Date(Date.now()-5000).toISOString();
  const provider=new PublicReelProvider({token:'test',fetcher:async url=>{
    if(url.includes('/logs/'))return new Response(`${before} INFO Reached max data limit, aborting the run\n${after} INFO Scraper finished`);
    return Response.json(url.includes('/datasets/')?[raw()]:{data:{id:'run01234567890',status:'SUCCEEDED',defaultDatasetId:'data',usageTotalUsd:.01}});
  }});
  const options={username:'alice',limit:500,maxCharge:.1,runId:'run01234567890'};
  assert.equal((await provider.scrape(options)).complete,false);
  assert.equal((await provider.scrape({...options,attemptStartedAt:after})).complete,true);
  await assert.rejects(()=>provider.scrape({...options,attemptStartedAt:new Date(Date.now()-1000).toISOString()}),/logs are not yet available/);
});

function workerFixture({ uploadFails = false, complete = true } = {}) {
  const actions = [];
  return { actions, deps: {
    log: () => {},
    rpc: async (action, payload) => {
      actions.push({ action, payload });
      if (action === 'reserve') return { reservation: 'reservation', kind: 'discover', since: '2026-11-30', limit: 100, maxCharge: .1 };
      if (action === 'ready') return [media];
      if (action === 'upload') return {};
      return true;
    },
    providerFactory: options => ({ scrape: async () => { await options.onStarted('run01234567890'); return { reels: [media], complete, cost: .0036 }; } }),
    extract: async () => ({ id: media.code, audio: 'audio', video: 'video', artwork: 'artwork', bytes: 10, duration: 30 }),
    upload: async () => { actions.push({ action: 'uploaded' }); if (uploadFails) throw new Error('Upload failed'); },
  } };
}
const source = { username: 'alice', lease: '00000000-0000-0000-0000-000000000001', discover: true, codes: [] };
test('worker publishes only after all media uploads and persists progress before processing', async () => {
  const { deps, actions } = workerFixture();
  const result = await syncCreator(source, deps);
  assert.equal(result.published, 1);
  const order = actions.map(a => a.action);
  assert.ok(order.indexOf('provider-started') < order.indexOf('observe'));
  assert.ok(order.indexOf('observe') < order.indexOf('job-complete'));
  assert.ok(order.indexOf('uploaded') < order.indexOf('publish'));
  assert.equal(order.at(-1), 'finish');
  assert.ok(actions.filter(a => a.payload).every(a => a.payload.lease === source.lease));
});
test('worker does not publish failed uploads or incomplete media and retains partial-scan status', async () => {
  const { deps, actions } = workerFixture({ uploadFails: true, complete: false });
  const result = await syncCreator(source, deps);
  assert.equal(result.failed, 1); assert.equal(result.complete, false);
  assert.equal(actions.some(a => a.action === 'publish'), false);
  assert.equal(actions.find(a => a.action === 'job-complete').payload.complete, false);
  assert.ok(actions.some(a => a.action === 'candidate-failed'));
  const second = workerFixture(); second.deps.extract = async () => ({ audio: 'audio' });
  await syncCreator(source, second.deps);
  assert.equal(second.actions.some(a => a.action === 'publish' || a.action === 'uploaded'), false);
});
test('worker resumes saved provider jobs and strips private URLs from failure status', async () => {
  const { deps, actions } = workerFixture();
  deps.providerFactory = () => ({ scrape: async input => { assert.equal(input.runId, 'run01234567890'); throw new Error('Network https://example.com/?token=secret'); } });
  await assert.rejects(syncCreator({ ...source, job: { reservation: 'saved', runId: 'run01234567890', kind: 'discover' } }, deps), /\[URL\]/);
  assert.equal(actions.some(a => a.action === 'reserve'), false);
  const failure = actions.find(a => a.action === 'failed'); assert.equal(failure.payload.terminal, false);
  assert.equal(safeSyncError(new Error('Bearer abc123 https://example.com/token')), '[credential] [URL]');
});

test('terminal provider errors settle actual spend and clear the failed run; network errors stay resumable', async () => {
  const { deps, actions } = workerFixture();
  deps.providerFactory = () => ({ scrape: async () => { throw Object.assign(new Error('Public Instagram discovery returned an error.'), { providerRunTerminal: true, providerCost: .0036 }); } });
  await assert.rejects(syncCreator(source, deps), /returned an error/);
  const failure = actions.find(a => a.action === 'failed');
  assert.equal(failure.payload.terminal, true); assert.equal(failure.payload.cost, .0036);
  assert.equal(actions.some(a => a.action === 'publish' || a.action === 'job-complete'), false);
});

test('sync endpoint rejects public requests and restricts uploads/publication to validated operations', async () => {
  const token = 'a'.repeat(64), calls = [];
  const handler = createSyncHandler({ token, rpc: async (action, payload) => { calls.push({ action, payload }); return true; }, signUpload: async () => { throw new Error('should not sign'); } });
  const request = (body, secret = token) => handler(new Request('https://sync.test', { method: 'POST', headers: { Authorization: `Bearer ${secret}` }, body: JSON.stringify(body) }));
  assert.equal((await request({ action: 'claim' }, 'anon')).status, 401);
  assert.equal((await request({ action: 'delete-finish' })).status, 400);
  assert.equal((await request({ action: 'publish', ...source, code: 'Reel_1000', track: { duration: -1, bytes: 1 } })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await request({ action: 'publish', ...source, code: 'Reel_1000', track: { duration: 30, bytes: 1024, likeCount: 999999, audio: 'other-user.m4a', publication: { status: 'published' } } })).status, 200);
  assert.equal(calls[0].payload.track.audio, undefined);
  assert.equal(calls[0].payload.track.likeCount, undefined);
});

test('legacy partial browser sync preserves last success and enters backoff', async () => {
  const playlist = { username: 'alice', sync: { enabled: true, lastCheckedAt: '2026-01-01' } };
  const store = { data: { playlists: { alice: playlist } }, save: () => {} };
  const importer = { start: () => ({ status: 'partial', message: 'Sign-in required' }), completion: Promise.resolve() };
  await new CreatorSync(store, importer, { now: () => Date.parse('2026-12-01') }).tick();
  assert.equal(playlist.sync.state, 'needs_attention'); assert.equal(playlist.sync.failures, 1); assert.equal(playlist.sync.lastCheckedAt, '2026-01-01');
});

test('the legacy Mac scheduler skips profiles managed by the cloud', async () => {
  const store = { data: { playlists: { alice: { username: 'alice', source: 'instagram', sync: { enabled: true } } } }, save: () => {} };
  const importer = { start: () => { assert.fail('Cloud profiles must not require a browser login'); } };
  await new CreatorSync(store, importer, { externallyManaged: p => p.source === 'instagram' }).tick();
});
