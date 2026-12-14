// Start a song with its moving cover visible before running. This checks the
// actual Android session chosen for headset/media keys, not only notification UI.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const serial = process.env.COVERLANE_ANDROID_SERIAL || 'emulator-5580';
assert(serial.startsWith('emulator-'), 'This QA script only controls an emulator.');
const adb = resolve(process.env.ANDROID_HOME || `${process.env.HOME}/Library/Android/sdk`, 'platform-tools/adb');
const out = resolve(process.env.COVERLANE_ANDROID_EVIDENCE || '.data/android-dec9/native');
mkdirSync(out, { recursive: true });
const shell = (...args) => execFileSync(adb, ['-s', serial, 'shell', ...args], { encoding: 'utf8', timeout: 15000 });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const snapshot = process.argv[2] === '--snapshot' ? process.argv[3] : null;
function inspect(name) {
  const dump = snapshot ? readFileSync(snapshot, 'utf8') : shell('dumpsys', 'media_session');
  writeFileSync(resolve(out, `${name}.txt`), dump);
  const audio = dump.split(/\n(?=    androidx\.media3\.session\.id\.)/).find(block => /^    androidx\.media3\.session\.id\.ExpoAudioLockScreenSession_/m.test(block) && block.includes('package=com.songify.prototype'));
  return { target: dump.match(/Media button session is (.+)/)?.[1], state: audio?.match(/state=PlaybackState \{state=(\w+)/)?.[1] };
}
let before = inspect('hardware-controls-before');
for (let attempt = 0; !snapshot && before.state !== 'PLAYING' && attempt < 10; attempt++) {
  await delay(500); before = inspect('hardware-controls-before');
}
assert.equal(before.state, 'PLAYING', 'Start Coverlane playback before this check.');
assert.match(before.target || '', /com\.songify\.prototype\/.*ExpoAudioLockScreenSession_/, 'Muted cover video must not own Android media buttons.');
if (snapshot) { console.log('PASS captured Android media-button ownership'); process.exit(0); }
shell('cmd', 'media_session', 'dispatch', 'pause');
await delay(1500);
const paused = inspect('hardware-controls-paused');
assert.equal(paused.state, 'PAUSED', 'Hardware pause must pause the audio playlist.');
shell('cmd', 'media_session', 'dispatch', 'play');
await delay(1500);
const resumed = inspect('hardware-controls-resumed');
assert.equal(resumed.state, 'PLAYING', 'Hardware play must resume the audio playlist.');
writeFileSync(resolve(out, 'hardware-controls.json'), JSON.stringify({ serial, before, paused, resumed }, null, 2));
console.log('PASS Android media-button ownership, hardware pause, and hardware resume');
