import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSyncCredit, syncCreator } from '../cloud-sync-worker.mjs';

const health = { enabled: true, maxRunCharge: .35, accountCreditCeiling: 9.5,
  monthlyProviderLimit: 9, reservedOrSpent: 3.47, pendingProviderReservations: 0 };
const limits = { current: { monthlyUsageUsd: 4.77 }, limits: { maxMonthlyUsageUsd: 10 } };

test('authorized shared credit permits catch-up; expired allowance restores original limits', () => {
  assert.doesNotThrow(() => checkSyncCredit(health, limits));
  assert.throws(() => checkSyncCredit({ ...health, accountCreditCeiling: 4.5, monthlyProviderLimit: 4 }, limits), /budget reached/);
});
test('account, shared ledger and pending reservations each independently prevent overspending', () => {
  assert.throws(() => checkSyncCredit(health, { ...limits, current: { monthlyUsageUsd: 9.2 } }), /budget reached/);
  assert.throws(() => checkSyncCredit({ ...health, reservedOrSpent: 8.9 }, limits), /budget reached/);
  assert.throws(() => checkSyncCredit({ ...health, pendingProviderReservations: .5 }, { ...limits, current: { monthlyUsageUsd: 8.8 } }), /budget reached/);
  assert.throws(() => checkSyncCredit(health, { ...limits, limits: { maxMonthlyUsageUsd: 5 } }), /budget reached/);
});
test('existing reservation is counted once; unknown usage or configuration fails closed', () => {
  const reserved = { ...health, pendingProviderReservations: .35, reservedOrSpent: 8.9 };
  assert.doesNotThrow(() => checkSyncCredit(reserved, { ...limits, current: { monthlyUsageUsd: 9 } }, { reservation: 'saved', maxCharge: .35 }));
  assert.throws(() => checkSyncCredit(reserved, limits), /budget reached/);
  for (const field of ['accountCreditCeiling', 'maxRunCharge', 'reservedOrSpent', 'pendingProviderReservations']) {
    assert.throws(() => checkSyncCredit({ ...health, [field]: undefined }, limits), /Cannot verify/);
  }
  assert.throws(() => checkSyncCredit(health, { ...limits, current: { monthlyUsageUsd: NaN } }), /Cannot verify/);
  assert.throws(() => checkSyncCredit({ ...health, enabled: false }, limits), /disabled/);
});

test('worker checks credit before each paid job and starts no request when blocked', async () => {
  const calls = [], attempts = [];
  const source = { username: 'alice', lease: 'fixture', discover: true, codes: ['Reel_1000'] };
  const deps = {
    rpc: async (action, payload) => {
      calls.push(action);
      if (action === 'reserve') return { ...payload, reservation: 'saved', maxCharge: .35 };
      if (action === 'ready') return [];
      return true;
    },
    providerFactory: () => ({ scrape: async () => ({ reels: [], complete: true, cost: 0 }) }),
    beforeProviderStart: async job => {
      attempts.push(job.kind);
      if (job.kind === 'recheck') throw new Error('Provider credit budget reached');
    },
  };
  await assert.rejects(syncCreator(source, deps), /budget reached/);
  assert.deepEqual(attempts, ['discover', 'recheck']);
  assert.equal(calls.filter(action => action === 'reserve').length, 1);
  assert.equal(calls.at(-1), 'failed');

  calls.length = 0; attempts.length = 0;
  await syncCreator({ ...source, job: { reservation: 'saved', runId: 'existingRun', kind: 'discover' } }, deps);
  assert.deepEqual(attempts, []);
  assert.equal(calls.includes('reserve'), false);
});

test('an empty-discovery probe also has to pass a fresh credit check', async () => {
  const attempts = [];
  let started = 0;
  await assert.rejects(syncCreator({ username: 'alice', lease: 'fixture', discover: true }, {
    beforeProviderStart: async job => {
      attempts.push(job.kind);
      if (job.kind === 'probe') throw new Error('Provider credit budget reached');
    },
    rpc: async (action, payload) => action === 'reserve' ? { ...payload, reservation: 'saved', maxCharge: .35 } : true,
    providerFactory: () => ({ scrape: async () => { started++; return { reels: [], complete: false, emptyOrPrivate: true, cost: .01 }; } }),
  }), /budget reached/);
  assert.deepEqual(attempts, ['discover', 'probe']);
  assert.equal(started, 1);
});
