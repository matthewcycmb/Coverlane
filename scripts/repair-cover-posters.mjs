// Run with the local import worker stopped. Existing media is retained; the
// catalog backup makes this migration reversible and new URLs bypass image caches.
import { existsSync } from 'node:fs';
import { mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { Store } from '../server/store.mjs';
import { saveVideoPoster } from '../server/media.mjs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
try {
  await fetch(`http://127.0.0.1:${process.env.SONGIFY_PORT || 8787}/health`, { signal: AbortSignal.timeout(1500) });
  throw new Error('Stop the local import worker before repairing the catalog.');
} catch (error) { if (error.message.startsWith('Stop the local')) throw error; }
const directory = path.resolve(process.env.SONGIFY_DATA_DIR || '.data');
await mkdir(path.join(directory, 'backups'), { recursive: true });
await copyFile(path.join(directory, 'library.json'), path.join(directory, 'backups', `before-video-posters-${Date.now()}.json`));
const store = new Store(directory);
let repaired = 0;
const failures = [];
for (const profile of Object.values(store.data.playlists)) {
  for (const track of profile.tracks) {
    if (!track.video || track.artworkSource === 'video-frame-v1' && track.artwork && existsSync(path.join(store.mediaDirectory, track.artwork))) continue;
    try {
      track.artwork = await saveVideoPoster(path.join(store.mediaDirectory, track.video), `${profile.username}-${track.id}`, store.mediaDirectory, track.duration);
      track.artworkSource = 'video-frame-v1';
      repaired++;
    } catch (error) { failures.push({ username: profile.username, id: track.id, reason: error.message }); }
  }
  store.save();
}
console.log(JSON.stringify({ repaired, failures }));
if (failures.length) process.exitCode = 1;
