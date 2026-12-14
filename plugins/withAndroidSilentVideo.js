const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

function replaceOnce(source, before, after) {
  if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before)) throw new Error('Expo Android video source changed; review silent-cover media-session ownership.');
  return source.replace(before, after);
}
function patchPlayer(source) {
  if (source.includes('// Coverlane: silent foreground covers do not own media buttons.')) {
    return source.replaceAll('appContext.mainQueue.launch { updateBasicMediaSession() }', 'appContext?.mainQueue?.launch { updateBasicMediaSession() }');
  }
  source = replaceOnce(source, '  var mediaSession: MediaSession = buildBasicMediaSession(context, player)', '  var mediaSession: MediaSession? = buildBasicMediaSession(context, player)\n  @Volatile private var coverlaneClosed = false');
  source = replaceOnce(source, '      field = value\n      if (value) {\n        startPlaybackService()', '      field = value\n      appContext?.mainQueue?.launch { updateBasicMediaSession() }\n      if (value) {\n        startPlaybackService()');
  source = replaceOnce(source, '        serviceSetShowNotification(value)', '        updateBasicMediaSession()\n        serviceSetShowNotification(value)');
  source = replaceOnce(source, '    sendEvent(PlayerEvent.MutedChanged(new, old))', '    appContext?.mainQueue?.launch { updateBasicMediaSession() }\n    sendEvent(PlayerEvent.MutedChanged(new, old))');
  source = replaceOnce(source, '    mediaSession.release()', '    mediaSession?.release()\n    mediaSession = null');
  source = replaceOnce(source, '  override fun close() {', '  override fun close() {\n    coverlaneClosed = true');
  return replaceOnce(source, '  private fun serviceSetShowNotification(showNotification: Boolean) {', `  // Coverlane: silent foreground covers do not own media buttons.
  // Media3 registers even a muted basic session with Android. It can steal
  // headset commands from the audio playlist despite hidden notifications.
  // Keep service-owned sessions intact; restore basic controls on unmute.
  private fun updateBasicMediaSession() {
    if (coverlaneClosed) return
    val current = mediaSession
    if (current != null && !current.id.startsWith("ExpoVideoBasicMediaSession_")) return
    if (muted && !showNowPlayingNotification && !staysActiveInBackground) {
      current?.release()
      mediaSession = null
    } else if (current == null) {
      mediaSession = buildBasicMediaSession(context, player)
    }
  }

  private fun serviceSetShowNotification(showNotification: Boolean) {`);
}
function applyPatch(root) {
  const base = path.join(root, 'node_modules/expo-video/android/src/main/java/expo/modules/video');
  const player = path.join(base, 'player/VideoPlayer.kt');
  const original = fs.readFileSync(player, 'utf8');
  const updated = patchPlayer(original);
  if (updated !== original) fs.writeFileSync(player, updated);
  const service = path.join(base, 'playbackService/ExpoVideoPlaybackService.kt');
  const source = fs.readFileSync(service, 'utf8');
  if (!source.includes('videoPlayer.mediaSession?.release()')) fs.writeFileSync(service, replaceOnce(source, 'videoPlayer.mediaSession.release()', 'videoPlayer.mediaSession?.release()'));
}
module.exports = config => withDangerousMod(config, ['android', async mod => { applyPatch(mod.modRequest.projectRoot); return mod; }]);
module.exports.applyPatch = applyPatch;
module.exports.patchPlayer = patchPlayer;
