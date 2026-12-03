import { PublicReelProvider } from '../../server/public-reel-provider.mjs';
import { checkSyncCredit, createSyncClient, safeSyncError, syncCreator } from '../../server/cloud-sync-worker.mjs';

const provider = new PublicReelProvider({ token: process.env.APIFY_TOKEN });
const input = await provider.api(`key-value-stores/${process.env.APIFY_DEFAULT_KEY_VALUE_STORE_ID || process.env.ACTOR_DEFAULT_KEY_VALUE_STORE_ID}/records/INPUT`);
const rpc = createSyncClient({ url: process.env.COVERLANE_SYNC_URL, token: process.env.COVERLANE_SYNC_WORKER_TOKEN });
const beforeProviderStart = async job => {
  const [health, { data: limits }] = await Promise.all([rpc('health'), provider.api('users/me/limits')]);
  checkSyncCredit(health, limits, job);
};
const started = Date.now(), results = [];
const maxCreators = Math.min(30, Math.max(1, Number(input.maxCreators) || 22));
const maxDurationMs = 45 * 60000;
for (let i = 0; i < maxCreators && Date.now() - started < maxDurationMs; i++) {
  const source = await rpc('claim', input.username ? { username: input.username } : {});
  if (!source) break;
  try {
    const result = await syncCreator(source, { rpc, providerToken: process.env.APIFY_TOKEN, beforeProviderStart });
    results.push(result); console.log(JSON.stringify(result));
    if (!result.complete || result.failed) process.exitCode = 1;
  } catch (error) {
    console.error(`${source.username}: ${safeSyncError(error)}`); process.exitCode = 1;
    if (/budget|credit|provider request failed \((401|403|429)\)/i.test(error.message)) break;
  }
  if (input.username) break;
}
await provider.api(`key-value-stores/${process.env.APIFY_DEFAULT_KEY_VALUE_STORE_ID || process.env.ACTOR_DEFAULT_KEY_VALUE_STORE_ID}/records/OUTPUT`, { method: 'PUT', body: JSON.stringify({ finishedAt: new Date().toISOString(), results }) });
