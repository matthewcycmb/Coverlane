import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { audioKey, orderFromSelection, upcomingOrder } from '../../src/lib/queue.ts';
import { ListeningTracker } from '../../src/lib/listening-tracker.ts';
import { nativePreparedAudio } from '../../src/lib/preparedPlayback.ts';

// Exercise the actual provider called by every play button, with the native
// boundary held in buffering state. No network or audio output is involved.
function harness() {
  const calls = [], state = [], effects = [], timers = new Map(); let cursor = 0, timerId = 0;
  const playlist = { username: 'large', name: 'Large catalog', tracks: Array.from({ length: 452 }, (_, i) => ({ id: String(i), audio: `${i}.m4a`, title: String(i) })) };
  const native = { currentIndex: 0, playing: false, playWhenReady: false,
    play() { calls.push(['play']); }, pause() { calls.push(['pause']); },
    clear() { calls.push(['clear']); }, add(source) { calls.push(['add', source]); },
    skipTo(index) { calls.push(['skip', index]); this.currentIndex = index; },
    next() { calls.push(['next']); if (this.currentIndex < 451) this.currentIndex++; else if (this.loop === 'all') this.currentIndex = 0; },
    previous() { calls.push(['previous']); this.currentIndex = Math.max(0, this.currentIndex - 1); },
    replaceSources(sources, index) { calls.push(['replaceSources', sources, index]); this.currentIndex = index; },
    replaceUpcoming(sources) { calls.push(['replaceUpcoming', sources]); },
    setActiveForLockScreen() {}, seekTo: async () => {},
  };
  const status = { currentIndex: 0, playing: false, playWhenReady: false, isLoaded: false, isBuffering: true, currentTime: 0, duration: 0, trackCount: 452, loop: 'none' };
  const react = {
    createContext: () => ({ Provider: 'provider' }), useContext: () => {}, useCallback: fn => fn,
    useEffect(fn, deps) { const n = cursor++; if (!(n in state) || deps.some((d, i) => d !== state[n].deps[i])) { effects.push(() => { state[n]?.cleanup?.(); state[n] = { deps, cleanup: fn() }; }); } },
    useMemo(fn, deps) { const n = cursor++; if (!(n in state) || deps.some((d, i) => d !== state[n].deps[i])) state[n] = { deps, value: fn() }; return state[n].value; },
    useState(initial) { const n = cursor++; if (!(n in state)) state[n] = typeof initial === 'function' ? initial() : initial; return [state[n], value => { state[n] = typeof value === 'function' ? value(state[n]) : value; }]; },
    useRef(initial) { const n = cursor++; if (!(n in state)) state[n] = { current: initial }; return state[n]; },
  };
  const modules = {
    'expo-crypto': { randomUUID: () => 'test-playback-0000000001' },
    './preparedPlayback': { nativePreparedAudio },
    './taste': { useTaste: () => ({ record() {} }) },
    './listening-tracker': { ListeningTracker },
    react, 'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
    'expo-audio': { useAudioPlaylist: () => native, useAudioPlaylistStatus: () => status, setAudioModeAsync: async () => {} },
    './api': { mediaUrl: file => 'https://example.test/' + file, api: { listen: async () => ({}) } },
    './preferences': { usePreferences: () => ({ recordPlay() {} }) },
    './library': { useLibrary: () => ({ library: { playlists: [playlist] } }) },
    './collections': { useCollections: () => ({ listenerId: 'test' }) },
    './queue': { audioKey, orderFromSelection, upcomingOrder },
    './catalog': { currentTrack: (_, track) => track },
  };
  const clock = { setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; }, clearTimeout: id => timers.delete(id) };
  const recovery = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/playbackRecovery.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: recovery, ...clock });
  modules['./playbackRecovery'] = recovery;
  const output = ts.transpileModule(fs.readFileSync('src/lib/player.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, ...clock, require: name => { if (!(name in modules)) throw new Error(`Unmocked ${name}`); return modules[name]; } });
  const render = () => { cursor = 0; const value = exports.PlayerProvider({ children: null }).props.value; while (effects.length) effects.shift()(); return value; };
  const fire = ms => { const entry = [...timers].find(([, timer]) => timer.ms === ms); assert.ok(entry, `No scheduled timer at ${ms} ms`); timers.delete(entry[0]); entry[1].fn(); };
  return { calls, render, playlist, native, status, timers, fire };
}

test('a 452-song selection reaches native playback in one queue operation', () => {
  const h = harness(); h.render().play(h.playlist, 320);
  const beforePlay = h.calls.slice(0, h.calls.findIndex(c => c[0] === 'play'));
  assert.equal(beforePlay.filter(c => c[0] === 'add').length, 0, 'Do not allocate hundreds of native players before Play');
  const batch = beforePlay.find(c => c[0] === 'replaceSources');
  assert.ok(batch); assert.equal(batch[1].length, 452); assert.equal(batch[2], 320);
});

test('play then pause while buffering acknowledges each tap immediately', () => {
  const h = harness(); h.render().play(h.playlist);
  assert.equal(h.render().playbackRequested, true);
  h.render().toggle();
  assert.equal(h.calls.at(-1)[0], 'pause', 'A second tap must cancel pending playback, not issue Play again');
  assert.equal(h.render().playbackRequested, false);
  h.render().toggle();
  assert.equal(h.calls.at(-1)[0], 'play');
  assert.equal(h.render().playbackRequested, true);
});

test('a failed selected item retries the same song without rebuilding its full queue', () => {
  const h = harness(); h.render().play(h.playlist, 320);
  h.status.currentIndex = 320; h.status.playbackError = 'Network connection lost';
  h.render(); h.fire(600);
  assert.equal(h.calls.filter(c => c[0] === 'replaceSources').length, 1);
  assert.equal(h.calls.findLast(c => c[0] === 'skip')[1], 320);
  assert.equal(h.calls.at(-1)[0], 'play');
  h.status.playbackError = ''; h.status.playing = true; h.status.playWhenReady = true; h.status.isLoaded = true; h.status.isBuffering = false;
  h.render();
  h.status.currentTime = 0.5; h.render();
  assert.equal([...h.timers.values()].filter(t => t.ms === 8000).length, 1, 'actual progress renews the watchdog instead of retrying healthy playback');
});

test('Pause during a retry delay cancels recovery and cannot restart music later', () => {
  const h = harness(); h.render().play(h.playlist);
  h.status.playbackError = 'Network connection lost'; h.render();
  assert.equal(h.render().playbackRequested, true);
  h.render().toggle();
  assert.equal(h.calls.at(-1)[0], 'pause'); assert.equal(h.timers.size, 0);
  h.render(); assert.equal(h.timers.size, 0);
});

test('unchanged catalog renders do not indefinitely postpone a stalled playback deadline', () => {
  const h = harness(); h.render().play(h.playlist); h.render();
  const timer = [...h.timers.keys()][0];
  h.render(); h.render();
  assert.equal([...h.timers.keys()][0], timer);
  h.fire(15000); h.fire(15000); h.fire(15000);
  assert.equal(h.calls.filter(c => c[0] === 'skip').length, 2);
  assert.equal(h.render().playbackRequested, false);
  assert.match(h.render().error, /could not reconnect/);
  assert.equal(h.timers.size, 0);
});

test('loaded player reporting Playing at a frozen timestamp still has a recovery deadline', () => {
  const h = harness(); h.render().play(h.playlist); h.render();
  Object.assign(h.status, {isLoaded:true,isBuffering:false,playing:true,playWhenReady:true,currentTime:0});
  h.render(); h.render();
  assert.ok([...h.timers.values()].some(t=>t.ms===8000), 'Play state alone is not evidence that audio advanced');
  h.fire(8000);
  assert.equal(h.calls.findLast(c=>c[0]==='skip')[1],0);
  h.status.currentTime=0.5; h.render();
  assert.equal([...h.timers.values()].filter(t=>t.ms===8000).length,1, 'Monitor forward progress even when native says Playing');
});

test('a completed queue can retry the same selected row even when native rate still says playing', () => {
 const h=harness();h.render().play(h.playlist);h.render();
 Object.assign(h.native,{playing:true,currentIndex:0});
 Object.assign(h.status,{isLoaded:false,isBuffering:true,didJustFinish:true});
 h.render().play(h.playlist,0);
 assert.equal(h.calls.filter(c=>c[0]==='play').length,2, 'Row taps must reach the native start/recovery method');
});

test('late native status from another song cannot mark a new selection healthy',()=>{
 const h=harness();h.render().play(h.playlist,0);h.render();
 Object.assign(h.status,{sourceUri:'https://example.test/0.m4a',isLoaded:true,isBuffering:false,playing:true,playWhenReady:true,currentTime:12});h.render();
 h.render().play(h.playlist,2);h.render();
 assert.ok([...h.timers.values()].some(t=>t.ms===15000),'new song must retain its startup deadline until its own status arrives');
 h.fire(15000);
 assert.equal(h.calls.findLast(c=>c[0]==='skip')[1],2);
});

test('native end-of-queue notification stops recovery instead of replaying the last song',()=>{
 const h=harness();h.render().play(h.playlist);h.render();
 Object.assign(h.status,{didJustFinish:true,isLoaded:false,isBuffering:true,playing:false,playWhenReady:false});h.render();
 assert.equal(h.timers.size,0);
});

test('Pause cancels a frozen-clock recovery without retrying behind the user',()=>{
 const h=harness();h.render().play(h.playlist);h.render();
 Object.assign(h.status,{isLoaded:true,isBuffering:false,playing:true,playWhenReady:true,currentTime:0});h.render();h.render();
 h.native.playWhenReady=true;h.render().toggle();
 assert.equal([...h.timers.values()].filter(t=>t.ms===8000).length,0);
 assert.equal(h.calls.at(-1)[0],'pause');
});

test('native recovery uses the fresh-engine retry binding when available',()=>{
 const h=harness();h.native.retry=index=>h.calls.push(['retry',index]);
 h.render().play(h.playlist,3);h.status.currentIndex=3;h.status.playbackError='Rejected media';
 h.render();h.fire(600);
 assert.deepEqual(h.calls.slice(-2),[['retry',3],['play']]);
 assert.equal(h.calls.filter(c=>c[0]==='replaceSources').length,1,'Recovery retains the existing logical queue');
});

test('Next during an unconfirmed selection changes the displayed song and video with audio', () => {
  const h = harness(); h.playlist.tracks[0].video = 'zero.mp4'; h.playlist.tracks[1].video = 'one.mp4';
  h.render().play(h.playlist, 0); h.render().next();
  Object.assign(h.status, { currentIndex: 1, sourceUri: 'https://example.test/1.m4a', isLoaded: true, isBuffering: false, playing: true, currentTime: 0.5 });
  h.render(); const shown = h.render();
  assert.equal(shown.track.id, '1', 'Optimistic selection must not pin the old title/cover after native Next');
  assert.equal(shown.track.video, 'one.mp4');
  assert.equal(shown.status.currentIndex, 1);
});

test('automatic advancement while the first item is unconfirmed releases the old cover', () => {
  const h = harness(); h.render().play(h.playlist, 0); h.render();
  // A short/failed item can advance between JS status updates. No isLoaded=true
  // event for the pending first item has arrived, but native is now playing one.
  h.native.currentIndex = 1;
  Object.assign(h.status, { currentIndex: 1, sourceUri: 'https://example.test/1.m4a', isLoaded: true, isBuffering: false, playing: true, currentTime: 0.5 });
  h.render();
  assert.equal(h.render().track.id, '1');
});

test('fast Next taps update the cover immediately and ignore the previous song clock', () => {
  const h = harness(); h.render().play(h.playlist, 0);
  Object.assign(h.status, { sourceUri: 'https://example.test/0.m4a', isLoaded: true, isBuffering: false, playing: true, currentTime: 18 });
  h.render(); h.render().next(); h.render().next(); h.render().next();
  const pending = h.render();
  assert.equal(pending.track.id, '3');
  assert.equal(pending.status.currentIndex, 3);
  assert.equal(pending.status.currentTime, 0, 'Do not seek the new cover to the old audio position');
  assert.equal(pending.status.playing, false);
  Object.assign(h.status, { currentIndex: 3, sourceUri: 'https://example.test/3.m4a', currentTime: 0.7 });
  assert.equal(h.render().track.id, '3');
  assert.equal(h.render().status.currentTime, 0.7);
});

test('selection acknowledges native ownership while buffering, then follows automatic Next', () => {
  const h = harness(); h.render().play(h.playlist, 0);
  Object.assign(h.status, { sourceUri: 'https://example.test/0.m4a', isLoaded: false });
  h.render(); h.render();
  h.native.currentIndex = 1;
  Object.assign(h.status, { currentIndex: 1, sourceUri: 'https://example.test/1.m4a' });
  assert.equal(h.render().track.id, '1');
});

test('Previous while a new song is pending does not use the old song timestamp', () => {
  const h = harness(); h.render().play(h.playlist, 0);
  Object.assign(h.status, { sourceUri: 'https://example.test/0.m4a', currentTime: 18, isLoaded: true });
  h.render(); h.render().next(); h.render().previous();
  assert.equal(h.render().track.id, '0');
  assert.equal(h.calls.at(-1)[0], 'previous');
});

for (const finished of [false, true]) {
  test(`Next wraps the last non-shuffled track to the first${finished ? ' after completion' : ' while playing'}`, () => {
    const h = harness(); h.render().play(h.playlist, 451, false);
    Object.assign(h.status, { currentIndex: 451, sourceUri: 'https://example.test/451.m4a', isLoaded: !finished, isBuffering: false, playing: !finished, playWhenReady: !finished, didJustFinish: finished, currentTime: 44, duration: 44 });
    Object.assign(h.native, { currentIndex: 451, playing: !finished, playWhenReady: !finished });
    h.render(); h.render();
    h.render().next();
    assert.equal(h.native.currentIndex, 0);
    assert.equal(h.render().track.id, '0');
    assert.equal(h.render().status.currentTime, 0);
    assert.equal(h.render().playbackRequested, true, 'An explicit Next after completion starts the first song');
    assert.equal(h.native.loop, 'none', 'Manual wrap must not silently enable automatic repeat');
  });
}

test('Next from a paused final track wraps while preserving Pause', () => {
  const h = harness(); h.render().play(h.playlist, 451, false);
  Object.assign(h.status, { currentIndex: 451, sourceUri: 'https://example.test/451.m4a', isLoaded: true, isBuffering: false, playing: true, playWhenReady: true });
  Object.assign(h.native, { currentIndex: 451, playing: true, playWhenReady: true });
  h.render(); h.render(); h.render().toggle();
  h.native.playing = false; h.native.playWhenReady = false;
  const playCount = h.calls.filter(call => call[0] === 'play').length;
  h.render().next();
  assert.equal(h.native.currentIndex, 0);
  assert.equal(h.calls.filter(call => call[0] === 'play').length, playCount);
  assert.equal(h.render().playbackRequested, false);
});

test('after turning shuffle off, the next cycle starts at the actual playlist top', () => {
  const h = harness(); h.render().play(h.playlist, 2, true);
  Object.assign(h.status, { currentIndex: 0, sourceUri: 'https://example.test/2.m4a', isLoaded: true, isBuffering: false, playing: true, playWhenReady: true });
  Object.assign(h.native, { currentIndex: 0, playing: true, playWhenReady: true });
  h.render(); h.render(); h.render().toggleShuffle();
  assert.equal(h.render().queue[0].id, '2', 'Turning shuffle off keeps the playing item in place');
  h.render().select(451);
  Object.assign(h.status, { currentIndex: 451, sourceUri: 'https://example.test/451.m4a' });
  h.render(); h.render(); h.render().next();
  assert.equal(h.render().track.id, '0', 'The next unshuffled cycle starts at the first playlist row');
  assert.deepEqual(h.render().queue.map(t => t.id), h.playlist.tracks.map(t => t.id));
});

test('a late status from a different queue cannot release a pending selection', () => {
  const h = harness(); h.render().play(h.playlist, 0); h.render();
  Object.assign(h.status, { sourceUri: 'https://example.test/old-queue.m4a', currentIndex: 0, isLoaded: true, playing: true });
  const selected = h.render();
  assert.equal(selected.track.id, '0');
  assert.equal(selected.status.isLoaded, false);
  assert.equal(selected.status.playing, false);
});
