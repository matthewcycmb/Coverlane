import type { MediaManifest } from './types';

export function preparedAudioUrl(file: string, manifest: MediaManifest | undefined, now = Date.now()): string | undefined {
  const url = manifest?.urls[file];
  return manifest && manifest.expiresAt > now + 10000 && typeof url === 'string' && url.startsWith('https://') ? url : undefined;
}
export function nativePreparedAudio(manifest: MediaManifest | undefined, canonical: (file: string) => string | undefined) {
  return JSON.stringify({ expiresAt: manifest?.expiresAt || 0, urls: Object.fromEntries(Object.entries(manifest?.urls || {}).map(([file, url]) => [canonical(file), url])) });
}
