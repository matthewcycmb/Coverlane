const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// AVPlayerViewController creates a Now Playing session for each video cover.
// Bind commands and metadata to the audio AVQueuePlayer's own system session,
// instead of publishing to the legacy default center that AVKit can displace.
function applyPatch(root) {
  const file = path.join(root, 'node_modules/expo-audio/ios/MediaController.swift');
  let source = fs.readFileSync(file, 'utf8');
  const marker = '// Songify: the audio queue owns its Now Playing session.';
  if (source.includes(marker)) return;
  const replace = (from, to) => {
    if (!source.includes(from)) throw new Error('Review the Songify Now Playing session patch for this expo-audio version.');
    source = source.replace(from, to);
  };
  replace('  private var activePlayable:', `  ${marker}
  private var musicSession: MPNowPlayingSession?
  private var activationPending = false
  private var activePlayable:`);
  replace('    if let playable {\n      enableRemoteCommands', `    if let playable {
      if musicSession?.players.first !== playable.lockScreenPlayer {
        disableRemoteCommands()
        let session = MPNowPlayingSession(players: [playable.lockScreenPlayer])
        session.automaticallyPublishesNowPlayingInfo = false
        musicSession = session
        nowPlayingInfoCenter = session.nowPlayingInfoCenter
        remoteCommandCenter = session.remoteCommandCenter
      }
      enableRemoteCommands`);
  replace('    nowPlayingInfoCenter.nowPlayingInfo = nowPlayingInfo\n', `    nowPlayingInfoCenter.nowPlayingInfo = nowPlayingInfo
    if playable.isPlaying, let session = musicSession, !session.isActive, session.canBecomeActive, !activationPending {
      activationPending = true
      session.becomeActiveIfPossible { [weak self] _ in
        DispatchQueue.main.async { self?.activationPending = false }
      }
    }
`);
  replace('    nowPlayingInfoCenter.nowPlayingInfo = nil\n', `    nowPlayingInfoCenter.nowPlayingInfo = nil
    musicSession = nil
    activationPending = false
`);
  fs.writeFileSync(file, source);
}
module.exports = config => withDangerousMod(config, ['ios', async mod => { applyPatch(mod.modRequest.projectRoot); return mod; }]);
module.exports.applyPatch = applyPatch;
