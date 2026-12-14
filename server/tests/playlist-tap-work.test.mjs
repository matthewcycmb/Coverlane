import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Run the actual screen hook at the listening-progress boundary. A row tap
// finishes the previous listening event; ranking must not rerun on that event.
function harness() {
  const slots = [], effects = [], timers = new Map(); let cursor = 0, timer = 0, dirty = false, rankings = 0, focus;
  const memo = (fn, deps) => { const n = cursor++; if (!slots[n] || deps.some((d, i) => d !== slots[n].deps[i])) slots[n] = { deps, value: fn() }; return slots[n].value; };
  const effect = (fn, deps) => { const n = cursor++; if (!slots[n] || deps.some((d, i) => d !== slots[n].deps[i])) { const old = slots[n]; slots[n] = { deps }; effects.push(() => { old?.cleanup?.(); slots[n].cleanup = fn(); }); } };
  const react = { useMemo: memo, useCallback: (fn, deps) => memo(() => fn, deps), useEffect: effect,
    useState(initial) { const n = cursor++; if (!(n in slots)) slots[n] = typeof initial === 'function' ? initial() : initial; return [slots[n], value => { const next = typeof value === 'function' ? value(slots[n]) : value; dirty ||= next !== slots[n]; slots[n] = next; }]; },
    useSyncExternalStore: (_subscribe, get) => get(),
  };
  const collection = { name: 'Playlist 1', tracks: [{ username: 'avel', trackId: 'timeless' }] };
  const collections = { playlists: [collection], follows: [] };
  const library = { playlists: [] }, catalog = { songs: [], byKey: new Map() };
  const index = { subscribe() {}, getSnapshot: () => catalog };
  let taste = { events: [], languages: [], scenes: [], hidden: [], learning: true };
  const modules = { react, 'expo-router': { useFocusEffect(fn) { effect(() => { focus = fn; return fn(); }, [fn]); } },
    './library': { useLibrary: () => ({ library }) }, './collections': { useCollections: () => collections },
    './recommendation-index': { recommendationIndex: () => index }, './taste': { useTasteInput: () => taste },
    './useRankedMusic': { useRemotePlaylistOrder: () => undefined },
    './playlist-recommendations': { recommendPlaylistTracks: () => { rankings++; return []; } },
  };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync('src/lib/usePlaylistRecommendations.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(code, { exports, require: id => { if (!(id in modules)) throw new Error(id); return modules[id]; },
    setTimeout(fn) { timers.set(++timer, fn); return timer; }, clearTimeout(id) { timers.delete(id); } });
  const render = () => { for (let pass = 0; pass < 10; pass++) { dirty = false; cursor = 0; exports.usePlaylistRecommendations(collection); effects.splice(0).forEach(fn => fn()); const ready = [...timers.values()]; timers.clear(); ready.forEach(fn => fn()); if (!dirty) return; } throw new Error('Hook render loop'); };
  return { render, get rankings() { return rankings; }, progress() { taste = { ...taste, events: [{ id: 'new-listening-event' }] }; render(); }, revisit() { focus?.(); render(); }, edit() { collection.tracks = [...collection.tracks, { username: 'mb', trackId: 'senorita' }]; render(); } };
}

test('song changes and listening progress do not rerank the visible playlist recommendations', () => {
  const h = harness(); h.render(); const initial = h.rankings;
  for (let i = 0; i < 20; i++) h.progress();
  assert.equal(h.rankings, initial, 'A song tap must not schedule a full catalog ranking');
  h.revisit(); assert.equal(h.rankings, initial + 1, 'Learned listening history applies on the next visit');
  h.edit(); assert.equal(h.rankings, initial + 2, 'Changing the saved playlist still updates recommendations');
});
