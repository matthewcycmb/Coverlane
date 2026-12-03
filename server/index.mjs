import { existsSync } from 'node:fs';
import path from 'node:path';
import { Store } from './store.mjs';
import { Importer } from './importer.mjs';
import { createApp } from './app.mjs';
import { populateArtworkColors } from './colors.mjs';
import { run } from './media.mjs';
import { classifyTrack } from './classification.mjs';
import { CreatorSync } from './sync.mjs';
import { startCatalogPublisher } from '../scripts/publish-catalog.mjs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const token = process.env.EXPO_PUBLIC_API_TOKEN;
if (!token) throw new Error('Run npm run setup first to pair the app with its local service.');
await Promise.all(['ffmpeg', 'ffprobe'].map(tool => run(tool, ['-version']))).catch(() => { throw new Error('Install FFmpeg (brew install ffmpeg), then restart Coverlane.'); });
const store = new Store(path.resolve(process.env.SONGIFY_DATA_DIR || '.data'));
for (const playlist of Object.values(store.data.playlists)) {
  playlist.sync ??= { enabled: true, mode: 'auto_songs', state: 'ready', nextCheckAt: new Date(Date.now() + 3600000).toISOString() };
  for (const track of playlist.tracks) track.publication = classifyTrack(track, playlist.sync.mode);
}
store.save();
await populateArtworkColors(store);
const importer = new Importer(store);
const cloudSyncFlag = path.join(store.directory, 'private/cloud-reel-sync.enabled');
const sync = new CreatorSync(store, importer, { externallyManaged: playlist =>
  (playlist.source || 'instagram') === 'instagram' && existsSync(cloudSyncFlag) });
const port = Number(process.env.SONGIFY_PORT || 8787);
const server = createApp(store, importer, token).listen(port, '0.0.0.0', () => console.log(`Coverlane import service ready on port ${port}`));
if (process.env.SONGIFY_PAUSE_AUTO_SYNC !== '1') sync.start();
const stopPublishing = existsSync(path.join(store.directory || path.resolve(process.env.SONGIFY_DATA_DIR || '.data'), 'private/songify-supabase-keys.json')) ? startCatalogPublisher(process.env.SONGIFY_DATA_DIR || '.data') : () => {};
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {
  sync.stop(); stopPublishing();
  if (importer.active) importer.cancel(importer.active.id);
  await importer.completion;
  server.close(() => process.exit(0));
});
