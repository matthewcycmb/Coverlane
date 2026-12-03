import { readFileSync, existsSync } from 'node:fs';
import { createSyncClient } from '../server/cloud-sync-worker.mjs';
const rpc = createSyncClient({ url: 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/creator-sync', token: readFileSync('.data/private/coverlane-sync-worker-token','utf8').trim() });
const health = await rpc('health');
console.log(`Automatic public Instagram sync: ${health.enabled ? 'enabled' : 'disabled'}`);
console.log(`Discovery: every ${health.discoveryMinutes / 60} hours. Provider reservations/spend: $${Number(health.reservedOrSpent).toFixed(3)} / $${health.monthlyProviderLimit} per calendar month.`);
if (health.additionalCreditUsd) console.log(`Shared one-time allowance: $${health.additionalCreditUsd}, expires ${health.additionalCreditExpiresAt}.`);
if (existsSync('.data/private/coverlane-apify-token')) {
  try {
    const token = readFileSync('.data/private/coverlane-apify-token', 'utf8').trim();
    const response = await fetch('https://api.apify.com/v2/users/me/limits', { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Provider usage unavailable');
    const { data } = await response.json();
    const used = data.current?.monthlyUsageUsd;
    const limit = data.limits?.maxMonthlyUsageUsd;
    if (!Number.isFinite(used)) throw new Error('Provider usage unavailable');
    const ceiling = Math.min(health.accountCreditCeiling ?? 4.50, limit - 0.50);
    const pending = health.pendingProviderReservations ?? 0;
    const charge = health.maxRunCharge ?? .35;
    const paused = used + pending + charge > ceiling || health.reservedOrSpent + charge > health.monthlyProviderLimit;
    console.log(`Provider account usage: $${used.toFixed(3)} / $${limit}; approved stop: $${ceiling.toFixed(2)}. ${paused ? 'Insufficient headroom for a new full reservation.' : 'Credit is available for Reel checks.'}`);
  } catch { console.log('Provider account usage could not be verified; check the Apify console.'); }
}
console.table(health.sources.map(source => ({
  creator: source.username, lastSuccess: source.last_success_at || 'Awaiting first complete check',
  nextCheck: source.next_scan_at, retryAfter: source.failures ? source.retry_after : '',
  status: !source.enabled ? 'Paused' : source.last_error || (Date.parse(source.next_scan_at) < Date.now() - 3600000 ? 'Overdue — check cloud worker' : 'Ready'),
})));
console.log('Candidates:', health.candidates);
if (process.argv.includes('--events')) console.table(health.recentEvents.map(event => ({ at: event.created_at, creator: event.username, event: event.kind, ...event.detail })));
