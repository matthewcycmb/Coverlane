const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

function replaceOnce(source, before, after) {
  if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before)) throw new Error('Expo Android audio source changed; review the Coverlane queue patch.');
  return source.replace(before, after);
}

const replay = `  // Coverlane: replay an exhausted Android item, including system Play.
  override fun play() {
    if (trackCount == 0) return
    if (ref.playbackState == Player.STATE_ENDED) ref.seekToDefaultPosition(currentTrackIndex)
    if (ref.playbackState == Player.STATE_IDLE) ref.prepare()
    ref.play()
  }

`;
function patchPlaylist(source) {
  if (source.includes('// Coverlane: replay an exhausted Android item')) return source;
  if (source.includes('// Coverlane: atomic Android playlist edits.')) return replaceOnce(source, '  fun add(source: AudioSource) {', replay + '  fun add(source: AudioSource) {');
  source = replaceOnce(source, '  fun add(source: AudioSource) {', `  // Coverlane: atomic Android playlist edits. ExoPlayer already owns the queue;
  // replace it in one operation so intermediate clear/add events cannot select
  // an old song or prepare the wrong item during rapid taps.
  fun replaceSources(next: List<AudioSource>, index: Int) {
    require(next.isNotEmpty() && index in next.indices)
    val items = next.map { requireNotNull(createMediaItemForSource?.invoke(it)) }
    sources = next.toMutableList()
    ref.setMediaItems(items, index, 0L)
    ref.prepare()
    sendStatusUpdate()
  }

  fun replaceUpcoming(next: List<AudioSource>) {
    val start = currentTrackIndex + 1
    val items = next.map { requireNotNull(createMediaItemForSource?.invoke(it)) }
    sources = (sources.take(start) + next).toMutableList()
    ref.replaceMediaItems(start, ref.mediaItemCount, items)
    sendStatusUpdate()
  }

  fun retry(index: Int) {
    if (index !in sources.indices) return
    val item = requireNotNull(createMediaItemForSource?.invoke(sources[index]))
    ref.replaceMediaItem(index, item)
    ref.seekToDefaultPosition(index)
    ref.prepare()
    sendStatusUpdate()
  }

  fun add(source: AudioSource) {`);
  source = replaceOnce(source, '      "currentIndex" to currentTrackIndex,', `      "currentIndex" to currentTrackIndex,
      "sourceUri" to sources.getOrNull(currentTrackIndex)?.uri,
      "playWhenReady" to (ref.playWhenReady && ref.playbackState != Player.STATE_ENDED),
      "playbackError" to ref.playerError?.message,`);
  // SDK 58's base listener omits playWhenReady changes while buffering. Always
  // acknowledge pause/system controls even when isPlaying is already false.
  source = replaceOnce(source, '    installPlayerListeners()', `    installPlayerListeners()
    ref.addListener(object : Player.Listener {
      override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
        sendStatusUpdate()
      }
    })`);
  return replaceOnce(source, '  fun add(source: AudioSource) {', replay + '  fun add(source: AudioSource) {');
}

function patchModule(source) {
  if (source.includes('// Coverlane: Android queue bridge.')) return source;
  return replaceOnce(source, '      Function("play") { playlist: AudioPlaylist ->', `      // Coverlane: Android queue bridge.
      Property("playWhenReady") { playlist ->
        runOnMain { playlist.ref.playWhenReady && playlist.ref.playbackState != Player.STATE_ENDED }
      }

      Function("replaceSources") { playlist: AudioPlaylist, sources: List<AudioSource>, index: Int ->
        runOnMain { playlist.replaceSources(sources, index) }
      }

      Function("replaceUpcoming") { playlist: AudioPlaylist, sources: List<AudioSource> ->
        runOnMain { playlist.replaceUpcoming(sources) }
      }

      Function("retry") { playlist: AudioPlaylist, index: Int ->
        runOnMain { playlist.retry(index) }
      }

      Function("play") { playlist: AudioPlaylist ->`);
}

function applyPatch(root) {
  const base = path.join(root, 'node_modules/expo-audio/android/src/main/java/expo/modules/audio');
  for (const [name, patch] of [['AudioPlaylist.kt', patchPlaylist], ['AudioModule.kt', patchModule]]) {
    const file = path.join(base, name);
    const source = fs.readFileSync(file, 'utf8'), updated = patch(source);
    if (source !== updated) fs.writeFileSync(file, updated);
  }
}
module.exports = config => withDangerousMod(config, ['android', async mod => { applyPatch(mod.modRequest.projectRoot); return mod; }]);
module.exports.applyPatch = applyPatch;
module.exports.patchPlaylist = patchPlaylist;
module.exports.patchModule = patchModule;
