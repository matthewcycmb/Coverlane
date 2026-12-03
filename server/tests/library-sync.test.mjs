import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { isImporting } from '../../src/lib/types.ts';

const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/librarySync.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports, require: () => ({ isImporting }), Date, Promise, Error, Math, setTimeout, clearTimeout });
function harness(load) {
  let now = 0, id = 0;
  const timers = new Map(), data = [], errors = [];
  const sync = new exports.LibrarySync({ load, onData: d => data.push(d), onError: e => errors.push(e), now: () => now,
    later: (fn, delay) => { const key = ++id; timers.set(key, { fn, delay }); return key; }, cancel: key => timers.delete(key) });
  return { sync, timers, data, errors, time: n => { now = n; } };
}
const library = { playlists: [{ username: 'retained', tracks: [] }], jobs: [] };

test('launch, foreground and manual refresh share one in-flight read', async () => {
  let finish, calls = 0;
  const h = harness(() => { calls++; return new Promise(resolve => { finish = resolve; }); });
  h.sync.setActive(true);
  const first = h.sync.refresh();
  assert.equal(h.sync.refresh(), first);
  assert.equal(calls, 1);
  finish(library); await first;
  assert.equal(h.data[0], library);
  assert.equal([...h.timers.values()][0].delay, 30000);
  h.sync.stop();
});

test('an offline refresh retains data, backs off, and reconnecting clears the failure', async () => {
  let online = true, calls = 0;
  const h = harness(async () => { calls++; if (!online) throw new Error('offline'); return library; });
  await h.sync.refresh();
  online = false;
  await h.sync.refresh();
  assert.equal(h.data.length, 1, 'an outage must not replace the library with an empty array');
  assert.equal(h.errors.length, 1);
  assert.equal([...h.timers.values()][0].delay, 5000);
  await h.sync.refresh();
  assert.equal([...h.timers.values()][0].delay, 10000);
  h.sync.setActive(false); assert.equal(h.timers.size, 0);
  online = true; h.sync.setActive(true); await h.sync.refresh();
  assert.equal(h.data.length, 2); assert.equal(calls, 4);
  assert.equal([...h.timers.values()][0].delay, 30000);
  h.sync.stop();
});

test('backgrounding stops polling and a recent foreground does not redownload the catalog', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return library; });
  await h.sync.refresh(); h.sync.setActive(false); h.time(1000); h.sync.setActive(true);
  assert.equal(calls, 1); assert.equal([...h.timers.values()][0].delay, 29000);
  h.sync.setActive(false); h.time(60000); h.sync.setActive(true); await h.sync.refresh();
  assert.equal(calls, 2); h.sync.stop();
});

test('a response arriving after provider unmount cannot update state or schedule polling', async () => {
  let finish;
  const h = harness(() => new Promise(resolve => { finish = resolve; }));
  const pending = h.sync.refresh(); h.sync.stop(); finish(library); await pending;
  assert.equal(h.data.length, 0); assert.equal(h.timers.size, 0);
});
