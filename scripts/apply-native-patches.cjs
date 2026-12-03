const fs = require('node:fs');
const path = require('node:path');

// EAS may run npm ci again after prebuild. Apply on every install as well as
// through CNG, so that reinstall cannot discard the native playback fixes.
const root = path.resolve(__dirname, '..');
for (const name of ['withSilentVideoCovers', 'withMusicNowPlayingSession', 'withResponsiveAudioQueue']) {
  require(path.join(root, 'plugins', name)).applyPatch(root);
}

const required = {
  'expo-audio/ios/AudioPlaylist.swift': ['// Songify: bounded native audio queue.', 'func replaceSources(', 'func replaceUpcoming(', 'let prepared = AVPlayerItem(asset: item.asset)'],
  'expo-audio/ios/AudioModule.swift': ['Function("replaceSources")', 'Property("playWhenReady")', 'Property("songifyNativeQueueVersion")'],
  'expo-audio/ios/MediaController.swift': ['// Songify: the audio queue owns its Now Playing session.'],
  'expo-video/ios/AudioSessionPolicy.swift': ['// Songify: silent covers do not own the audio session.'],
  'expo-video/ios/NowPlayingManager.swift': ['// Songify: only unregister owned Now Playing players.'],
};
for (const [file, markers] of Object.entries(required)) {
  const source = fs.readFileSync(path.join(root, 'node_modules', file), 'utf8');
  if (!markers.every(marker => source.includes(marker))) throw new Error(`Required Songify native patch missing: ${file}`);
}
console.log('Verified native queue, silent video covers, and system media controls.');
