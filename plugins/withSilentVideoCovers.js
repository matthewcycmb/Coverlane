const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// expo-video 58 changes the shared audio session to mixWithOthers even when all
// its players are silent. That hides expo-audio's lock-screen controls. Silent
// cover players must leave the existing audio session and its owner untouched.
// Keep this CNG patch scoped to the SDK file and fail explicitly if it changes.
function applyPatch(projectRoot) {
  const file = path.join(projectRoot, 'node_modules/expo-video/ios/AudioSessionPolicy.swift');
  let source = fs.readFileSync(file, 'utf8');
  const marker = '// Songify: silent covers do not own the audio session.';
  if (!source.includes(marker)) {
    const needle = '    let audioMixingMode = findAudioMixingMode(players: players)';
    if (!source.includes(needle)) throw new Error('Review the silent-cover audio-session patch for this expo-video version.');
    source = source.replace(needle, `    ${marker}
    guard players.contains(where: { $0.isPlaying && (!$0.isMuted || $0.showNowPlayingNotification) }) else {
      return AudioSessionPolicy(category: currentCategory, mode: currentMode, options: currentOptions, shouldActivate: false)
    }
${needle}`);
    fs.writeFileSync(file, source);
  }

  // Silent players never registered with NowPlayingManager. Its unconditional
  // unregister path calls removeTarget(nil), which removes expo-audio's handlers
  // as well as clearing its metadata. Only clean up players this manager owns.
  const nowPlayingFile = path.join(projectRoot, 'node_modules/expo-video/ios/NowPlayingManager.swift');
  let nowPlayingSource = fs.readFileSync(nowPlayingFile, 'utf8');
  const ownershipMarker = '// Songify: only unregister owned Now Playing players.';
  if (!nowPlayingSource.includes(ownershipMarker)) {
    const needle = '  func unregisterPlayer(_ player: VideoPlayer) {\n    players.remove(player)';
    if (!nowPlayingSource.includes(needle)) throw new Error('Review the silent-cover Now Playing ownership patch for this expo-video version.');
    nowPlayingSource = nowPlayingSource.replace(needle, `  func unregisterPlayer(_ player: VideoPlayer) {
    ${ownershipMarker}
    guard players.allObjects.contains(where: { $0 === player }) else { return }
    players.remove(player)`);
    fs.writeFileSync(nowPlayingFile, nowPlayingSource);
  }
}
module.exports = config => withDangerousMod(config, ['ios', async mod => {
  applyPatch(mod.modRequest.projectRoot);
  return mod;
}]);
module.exports.applyPatch = applyPatch;
