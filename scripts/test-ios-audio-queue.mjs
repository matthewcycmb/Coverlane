import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
if (process.platform !== 'darwin') throw new Error('This test needs macOS AVFoundation and Swift.');
const work = mkdtempSync(join(tmpdir(), 'songify-audio-queue-'));
try {
  // Compile the exact patched SDK class. Only the Expo bridge and metadata
  // dependencies are stubbed; AVQueuePlayer, KVO, timing and audio are real.
  const { patchPlaylist } = require('../plugins/withResponsiveAudioQueue.js');
  const swift = patchPlaylist(readFileSync('node_modules/expo-audio/ios/AudioPlaylist.swift', 'utf8')).replace('import ExpoModulesCore\n', '');
  writeFileSync(join(work, 'AudioPlaylist.swift'), swift);
  copyFileSync('tests/native/AudioQueueCore.swift', join(work, 'main.swift'));
  copyFileSync('tests/native/AudioQueueStubs.swift', join(work, 'Stubs.swift'));
  writeFileSync(join(work, 'AudioSource.swift'), readFileSync('node_modules/expo-audio/ios/AudioSource.swift', 'utf8').replace('import ExpoModulesCore', 'import Foundation'));
  // Silence only, and the tested AVQueuePlayer is additionally muted at volume 0.
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '1', '-c:a', 'aac', join(work, 'silent.m4a')]);
  execFileSync('swiftc', ['-O', join(work, 'Stubs.swift'), join(work, 'AudioSource.swift'), join(work, 'AudioPlaylist.swift'), join(work, 'main.swift'), '-o', join(work, 'checks')], { stdio: 'inherit' });
  execFileSync(join(work, 'checks'), [resolve(work, 'silent.m4a')], { stdio: 'inherit', timeout: 30000 });
} finally { rmSync(work, { recursive: true, force: true }); }
