import { archiveUploadedMedia } from '../server/cloud-media.mjs';
import { setTimeout as delay } from 'node:timers/promises';
const directory = process.env.SONGIFY_DATA_DIR || '.data';
let running = true;
process.on('SIGTERM', () => { running = false; });
process.on('SIGINT', () => { running = false; });
do {
  try {
    const result = await archiveUploadedMedia(directory);
    if (result.files) console.log(`Verified ${result.files} hosted media files; reclaimed ${(result.bytes / 1024 ** 3).toFixed(2)} GiB of local cache.`);
  } catch (error) { console.error('Cache retained:', error.message); if (!process.argv.includes('--watch')) process.exitCode = 1; }
  if (!running || !process.argv.includes('--watch')) break;
  await delay(30000);
} while (running);
