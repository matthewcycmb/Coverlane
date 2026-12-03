import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

test('preloaded next audio reports ready without waiting for an already-fired loadeddata event', () => {
  class Audio {
    readyState = 4; duration = 30; currentTime = 0;
    constructor(src) { this.src = src; }
    play() { this.onplay?.(); return Promise.resolve(); }
    pause() { this.onpause?.(); }
    removeAttribute() {} load() {}
  }
  const noop = () => {};
  const modules = {
    './AudioEventKeys': { PLAYLIST_STATUS_UPDATE: 'status', TRACK_CHANGED: 'track' },
    './AudioUtils.web': { getSourceUri: s => s.uri, isPlayInterrupted: () => false, nextId: () => 'test' },
    './MediaSessionController.web': { mediaSessionController: { updatePlaybackState: noop, updatePositionState: noop } },
    './utils/resolveSource': { resolveSource: s => s },
  };
  const exports = {};
  // Exercise the published package entry consumed by Metro, not only src/.
  const source = readFileSync('node_modules/expo-audio/build/AudioPlaylist.web.js', 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, Audio, expo: { SharedObject: class { emit() {} } }, require: name => { assert.ok(name in modules, name); return modules[name]; } });
  const player = new exports.AudioPlaylistWeb([{ uri: 'first.m4a' }, { uri: 'second.m4a' }]);
  player.play(); player.next();
  assert.equal(player.currentIndex, 1);
  assert.equal(player.currentStatus.isLoaded, true, 'Ready audio must allow its matching video to mount');
  assert.equal(player.currentStatus.isBuffering, false);
  assert.equal(player.currentStatus.duration, 30);
  assert.equal(player.currentStatus.playing, true);
});
