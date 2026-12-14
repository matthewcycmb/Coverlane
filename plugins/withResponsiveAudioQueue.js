const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// SDK 58's playlist eagerly builds every AVPlayerItem, then builds them all
// again on skipTo. Keep the complete logical queue, but only prepare two items.
// Refill in native KVO so automatic advancement also works with JS suspended.
function patchPlaylist(source) {
  const marker = '// Songify: bounded native audio queue.';
  if (source.includes(marker)) {
    // Upgrade already-patched installations as well as fresh npm installs.
    return patchPlaybackReliability(patchPreparedPlayback(source.replace(`      cached.replaceCurrentItem(with: nil)
      return item`, `      // AVPlayerItem ownership can outlive replaceCurrentItem(nil). Share the
      // prepared asset, never transfer an item between different AVPlayers.
      let prepared = AVPlayerItem(asset: item.asset)
      prepared.preferredForwardBufferDuration = 3
      cached.replaceCurrentItem(with: nil)
      return prepared`)));
  }
  const replace = (from, to) => {
    if (!source.includes(from)) throw new Error('Review the Songify audio queue patch for this expo-audio version: ' + from.slice(0, 65));
    source = source.replace(from, to);
  };
  replace('  private var previousTrackIndex = 0', `  private var previousTrackIndex = 0
  ${marker}
  private var updatingQueue = false
  var playWhenReady: Bool { ref.rate != 0 }`);
  replace('    registerTimeObserver()\n    ref.playImmediately(atRate: rate)', `    if ref.currentItem?.status == .failed { rebuildPlaylist(startingAt: currentTrackIndex) }
    registerTimeObserver()
    ref.playImmediately(atRate: rate)
    updateStatus(with: [:])`);
  // Preserve play intent while waiting for bytes, not just when sound is flowing.
  source = source.replaceAll('let wasPlaying = isPlaying', 'let wasPlaying = playWhenReady');
  replace(`    sources.append(source)
    let item = AudioUtils.createAVPlayerItem(from: source)
    if let item {
      ref.insert(item, after: nil)
    }
    playerItems.append(item)`, `    sources.append(source)
    playerItems.append(nil)
    if sources.count == 1 { rebuildPlaylist(startingAt: 0) }
    else { fillUpcomingItems() }`);
  replace('    updateStatus(with: ["trackCount": trackCount])\n  }\n\n  func clear()', '    fillUpcomingItems()\n    updateStatus(with: ["trackCount": trackCount])\n  }\n\n  func clear()');
  replace('  func clear() {\n    ref.pause()', '  func clear() {\n    updatingQueue = true\n    ref.pause()');
  replace('    previousTrackIndex = 0\n\n    updateStatus', '    previousTrackIndex = 0\n    updatingQueue = false\n\n    updateStatus');
  replace('      "playing": isPlaying,', '      "playing": isPlaying,\n      "playWhenReady": playWhenReady,\n      "playbackError": ref.currentItem?.error?.localizedDescription ?? "",');
  replace(`  private func rebuildPlaylist(startingAt index: Int) {
    var items = [AVPlayerItem?](repeating: nil, count: sources.count)
    for i in index..<sources.count {
      items[i] = AudioUtils.createAVPlayerItem(from: sources[i])
    }
    playerItems = items

    ref.removeAllItems()
    for i in index..<sources.count {
      if let item = items[i] {
        ref.insert(item, after: nil)
      }
    }
  }`, `  // One bridge call replaces URL metadata; it does not instantiate the catalog.
  func replaceSources(_ newSources: [AudioSource], startingAt index: Int) {
    ref.pause()
    sources = newSources
    playerItems = [AVPlayerItem?](repeating: nil, count: sources.count)
    rebuildPlaylist(startingAt: index)
  }

  // Shuffle changes future items without replacing or seeking the current item.
  func replaceUpcoming(_ upcoming: [AudioSource]) {
    guard ref.currentItem != nil else { return }
    let current = currentTrackIndex
    updatingQueue = true
    for item in ref.items().dropFirst() { ref.remove(item) }
    sources = Array(sources.prefix(current + 1)) + upcoming
    playerItems = Array(playerItems.prefix(current + 1)) + [AVPlayerItem?](repeating: nil, count: upcoming.count)
    updatingQueue = false
    fillUpcomingItems()
    updateStatus(with: [:])
  }

  private func preparedItem(_ source: AudioSource) -> AVPlayerItem? {
    if let key = source.uri?.absoluteString,
       let cached = owningRegistry?.removePreloadedPlayer(forKey: key),
       let item = cached.currentItem, item.status != .failed {
      // AVPlayerItem ownership can outlive replaceCurrentItem(nil). Share the
      // prepared asset, never transfer an item between different AVPlayers.
      let prepared = AVPlayerItem(asset: item.asset)
      prepared.preferredForwardBufferDuration = 3
      cached.replaceCurrentItem(with: nil)
      return prepared
    }
    let item = AudioUtils.createAVPlayerItem(from: source)
    item?.preferredForwardBufferDuration = 3
    return item
  }

  private func fillUpcomingItems() {
    guard !updatingQueue, ref.currentItem != nil else { return }
    updatingQueue = true
    defer { updatingQueue = false }
    let index = currentTrackIndex
    for i in 0..<index { playerItems[i] = nil }
    for i in index..<min(sources.count, index + 2) where playerItems[i] == nil {
      let item = preparedItem(sources[i])
      playerItems[i] = item
      if let item { ref.insert(item, after: nil) }
    }
  }

  private func rebuildPlaylist(startingAt index: Int) {
    guard validIndex(index) else { clear(); return }
    updatingQueue = true
    let previous = previousTrackIndex
    var items = [AVPlayerItem?](repeating: nil, count: sources.count)
    for i in index..<min(sources.count, index + 2) {
      // A prepared next item retains its downloaded bytes when selected.
      if let ready = playerItems[i], ready !== ref.currentItem, ready.status != .failed { items[i] = ready }
      else { items[i] = preparedItem(sources[i]) }
    }
    ref.removeAllItems()
    playerItems = items
    previousTrackIndex = index
    for item in items.compactMap({ $0 }) { ref.insert(item, after: nil) }
    updatingQueue = false
    emitTrackChanged(previousIndex: previous, currentIndex: index)
  }`);
  replace('      .sink { [weak self] status in\n        guard let self, let status else {', '      .sink { [weak self] status in\n        guard let self, !self.updatingQueue, let status else {');
  replace('        if status == .readyToPlay {\n          self.updateStatus', '        if status == .failed { self.ref.pause(); self.updateStatus(with: [:]) }\n        if status == .readyToPlay {\n          self.updateStatus');
  replace('      .sink { [weak self] _ in\n        guard let self else {', '      .sink { [weak self] _ in\n        guard let self, !self.updatingQueue else {');
  replace('        let index = self.currentTrackIndex\n        if index', '        let index = self.currentTrackIndex\n        self.fillUpcomingItems()\n        if index');
  replace('  private func setupPublisher() {', `  private func setupPublisher() {
    // Transport changes must reach controls immediately, including system pause.
    ref.publisher(for: \\.rate).sink { [weak self] _ in
      guard let self, !self.updatingQueue else { return }
      self.updateStatus(with: [:])
    }.store(in: &cancellables)
    ref.publisher(for: \\.timeControlStatus).sink { [weak self] _ in
      guard let self, !self.updatingQueue else { return }
      self.updateStatus(with: [:])
    }.store(in: &cancellables)`);
  replace(`    if let timeToken {
      ref.removeTimeObserver(timeToken)
    }

    let updateInterval`, `    guard timeToken == nil else { return }

    let updateInterval`);
  return patchPlaybackReliability(patchPreparedPlayback(source));
}

function patchPreparedPlayback(source) {
  if (source.includes('// Coverlane: expiring prepared media.')) return patchPlaybackBuffering(source);
  source = source.replace('  private var updatingQueue = false', `  private var updatingQueue = false
  // Coverlane: expiring prepared media. Canonical URLs remain in the logical
  // queue, so a long session never attempts an expired signed URL on Next.
  private var preparedURLs: [String: String] = [:]
  private var preparedExpiry: Double = 0
  func setPreparedSources(_ json: String) {
    guard let data = json.data(using: .utf8),
          let value = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
    preparedURLs = value["urls"] as? [String: String] ?? [:]
    preparedExpiry = value["expiresAt"] as? Double ?? 0
  }
  private func resolvedSource(_ source: AudioSource) -> AudioSource {
    guard preparedExpiry > Date().timeIntervalSince1970 * 1000 + 10000,
          let key = source.uri?.absoluteString, let value = preparedURLs[key],
          let url = URL(string: value), url.scheme == "https" else { return source }
    var resolved = source
    resolved.uri = url
    return resolved
  }`);
  source = source.replace('  private func preparedItem(_ source: AudioSource) -> AVPlayerItem? {', `  private func preparedItem(_ canonical: AudioSource) -> AVPlayerItem? {
    let source = resolvedSource(canonical)`);
  // playImmediately still starts as soon as usable bytes arrive; the larger
  // forward buffer protects subsequent playback against short Wi-Fi outages.
  return patchPlaybackBuffering(source.replaceAll('preferredForwardBufferDuration = 3', 'preferredForwardBufferDuration = 10'));
}

function patchPlaybackBuffering(source) {
  if (source.includes('// Coverlane: per-source expiry.')) return source;
  const start = source.indexOf('  private var preparedURLs:');
  const end = source.indexOf('  var playWhenReady:', start);
  if (start < 0 || end < 0) throw new Error('Review prepared audio patch before upgrading.');
  source = source.slice(0, start) + `  // Coverlane: per-source expiry. Focused playlists extend the top-track
  // manifest without extending the lifetime of any earlier authorization.
  private var preparedURLs: [String: (url: String, expiry: Double)] = [:]
  func setPreparedSources(_ json: String) {
    guard let data = json.data(using: .utf8),
          let value = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
    let now = Date().timeIntervalSince1970 * 1000
    preparedURLs = preparedURLs.filter { $0.value.expiry > now + 10000 }
    let expiry = value["expiresAt"] as? Double ?? 0
    for (key, url) in value["urls"] as? [String: String] ?? [:] {
      if expiry > now + 10000 { preparedURLs[key] = (url, expiry) }
      else { preparedURLs.removeValue(forKey: key) }
    }
    if preparedURLs.count > 4096 {
      for entry in preparedURLs.sorted(by: { $0.value.expiry < $1.value.expiry }).prefix(preparedURLs.count - 4096) { preparedURLs.removeValue(forKey: entry.key) }
    }
  }
  private func resolvedSource(_ source: AudioSource) -> AudioSource {
    guard let key = source.uri?.absoluteString, let prepared = preparedURLs[key],
          prepared.expiry > Date().timeIntervalSince1970 * 1000 + 10000,
          let url = URL(string: prepared.url), url.scheme == "https" else { return source }
    var resolved = source
    resolved.uri = url
    return resolved
  }
` + source.slice(end);
  source = source.replaceAll('preferredForwardBufferDuration = 10', 'preferredForwardBufferDuration = 1');
  const anchor = `    ref.publisher(for: \\.timeControlStatus).sink { [weak self] _ in
      guard let self, !self.updatingQueue else { return }
      self.updateStatus(with: [:])`;
  if (!source.includes(anchor)) throw new Error('Review buffering publisher before upgrading.');
  return source.replace(anchor, `    ref.publisher(for: \\.timeControlStatus).sink { [weak self] _ in
      guard let self, !self.updatingQueue else { return }
      // Start with a small buffer, then cushion brief network interruptions.
      // Raising this before readyToPlay makes AVFoundation wait on slow Wi-Fi.
      if self.ref.timeControlStatus == .playing { self.ref.currentItem?.preferredForwardBufferDuration = 10 }
      self.updateStatus(with: [:])`);
}

function patchPlaybackReliability(source) {
  if (source.includes('// Coverlane: restart drained queues.')) return patchFailedEngine(source);
  source = source.replace('  private var updatingQueue = false', '  private var updatingQueue = false\n  private var completed = false');
  source = source.replace('    if ref.currentItem?.status == .failed { rebuildPlaylist(startingAt: currentTrackIndex) }', `    // Coverlane: restart drained queues. A positive rate on an empty player
    // does not restart the finished AVPlayerItem.
    if ref.currentItem == nil && !sources.isEmpty { rebuildPlaylist(startingAt: currentTrackIndex) }
    else if ref.currentItem?.status == .failed { retry(index: currentTrackIndex) }`);
  source = source.replace('  func seekTo(seconds: Double) async {', `  func retry(index: Int) {
    guard validIndex(index) else { return }
    // A failed authorization or hung signed request must obtain a fresh URL,
    // not keep retrying the same prepared URL until the user quits the app.
    if let key = sources[index].uri?.absoluteString { preparedURLs.removeValue(forKey: key) }
    rebuildPlaylist(startingAt: index)
  }

  func seekTo(seconds: Double) async {`);
  source = source.replace('    guard validIndex(index) else { clear(); return }\n    updatingQueue = true', '    guard validIndex(index) else { clear(); return }\n    completed = false\n    updatingQueue = true');
  source = source.replace('  func clear() {\n    updatingQueue = true', '  func clear() {\n    completed = false\n    updatingQueue = true');
  source = source.replace('      "currentIndex": currentTrackIndex,', '      "currentIndex": currentTrackIndex,\n      "sourceUri": validIndex(currentTrackIndex) ? sources[currentTrackIndex].uri?.absoluteString ?? "" : "",');
  source = source.replace('      "didJustFinish": false', '      "didJustFinish": completed');
  source = source.replace('      case .none:\n        if isLastTrack {\n          self.updateStatus', '      case .none:\n        if isLastTrack {\n          self.completed = true\n          self.ref.pause()\n          self.updateStatus');
  return patchFailedEngine(source);
}

function patchFailedEngine(source) {
  if (source.includes('// Coverlane: reset the stalled timebase.')) return patchCanonicalIdentity(source);
  source = source.replace('    rebuildPlaylist(startingAt: index)\n  }\n\n  func seekTo', '    resetEngine()\n    rebuildPlaylist(startingAt: index)\n  }\n\n  func seekTo');
  source = source.replace('  private func rebuildPlaylist(startingAt index: Int) {', `  private func resetEngine() {
    // Coverlane: reset the stalled timebase. After a rejected request an
    // AVQueuePlayer can report ready/playing with time stuck at zero even when
    // its replacement item downloaded successfully. A fresh engine recovers.
    let muted = ref.isMuted, volume = ref.volume
    updatingQueue = true
    cancellables.removeAll()
    if let token = timeToken { ref.removeTimeObserver(token); timeToken = nil }
    ref.pause()
    ref.removeAllItems()
    ref = AVQueuePlayer()
    ref.isMuted = muted
    ref.volume = volume
    ref.actionAtItemEnd = loopMode == .single ? .pause : .advance
    playerItems = [AVPlayerItem?](repeating: nil, count: sources.count)
    setupPublisher()
    updatingQueue = false
  }

  private func rebuildPlaylist(startingAt index: Int) {`);
  // A user may choose another row before recovery runs. Discard a failed engine
  // on that path too, including failed items already removed by AVQueuePlayer.
  source = source.replace('    completed = false\n    updatingQueue = true\n    let previous', '    if ref.status == .failed || playerItems.contains(where: { $0?.status == .failed }) { resetEngine() }\n    completed = false\n    updatingQueue = true\n    let previous');
  source = source.replace('  func replaceSources(_ newSources: [AudioSource], startingAt index: Int) {\n    ref.pause()', '  func replaceSources(_ newSources: [AudioSource], startingAt index: Int) {\n    if ref.status == .failed || playerItems.contains(where: { $0?.status == .failed }) { resetEngine() }\n    ref.pause()');
  source = source.replace('"playbackError": ref.currentItem?.error?.localizedDescription ?? "",', '"playbackError": ref.currentItem?.error?.localizedDescription ?? (validIndex(currentTrackIndex) ? playerItems[currentTrackIndex]?.error?.localizedDescription : nil) ?? ref.error?.localizedDescription ?? "",');
  return patchCanonicalIdentity(source);
}

function patchCanonicalIdentity(source) {
  if (source.includes('// Coverlane: isolate prepared source fields.')) return patchQueueCompletion(source);
  const from = '    var resolved = source\n    resolved.uri = url\n    return resolved';
  if (!source.includes(from)) throw new Error('Review prepared source identity before upgrading expo-audio.');
  return patchQueueCompletion(source.replace(from, `    // Coverlane: isolate prepared source fields. Expo Record's @Field is a
    // class: copying AudioSource shares its URI wrapper and mutates the queue.
    // Keep canonical identity stable for UI/video selection and URL recovery.
    var resolved = AudioSource()
    resolved.uri = url
    resolved.headers = source.headers
    resolved.name = source.name
    return resolved`));
}

function patchQueueCompletion(source) {
  if (source.includes('// Coverlane: never reuse an exhausted item.')) return source;
  const replace = (from, to) => {
    if (!source.includes(from)) throw new Error('Review completed queue handling before upgrading expo-audio: ' + from.slice(0, 65));
    source = source.replace(from, to);
  };
  replace('      if let ready = playerItems[i], ready !== ref.currentItem, ready.status != .failed { items[i] = ready }', `      // Coverlane: never reuse an exhausted item. AVFoundation keeps a drained
      // item readyToPlay at its end time; reinserting it immediately ends again.
      if let ready = playerItems[i], ready !== ref.currentItem, ready.status != .failed,
         ready.currentTime().seconds == 0 { items[i] = ready }`);
  replace('    let d = ref.currentItem?.duration.seconds ?? 0.0', `    let item = ref.currentItem ?? (completed && validIndex(currentTrackIndex) ? playerItems[currentTrackIndex] : nil)
    let d = item?.duration.seconds ?? 0.0`);
  replace('    ref.currentItem?.currentTime().seconds ?? 0.0', '    completed ? duration : (ref.currentItem?.currentTime().seconds ?? 0.0)');
  replace('    ref.isBuffering(isPlaying: isPlaying)', '    !completed && ref.isBuffering(isPlaying: isPlaying)');
  replace(`    } else if loopMode == .all && !sources.isEmpty {
      skipTo(index: 0)
    }`, `    } else if !sources.isEmpty {
      let restartCompletedQueue = completed
      skipTo(index: 0)
      if restartCompletedQueue { play(at: currentRate) }
    }`);
  replace('      self.updateStatus(with: ["currentTime": time.seconds])', '      self.updateStatus(with: ["currentTime": self.currentTime])');
  return source;
}

function patchModule(source) {
  if (!source.includes('Function("retry") { (playlist')) {
    source = source.replace('      Function("skipTo") { (playlist, index: Int) in', `      Function("retry") { (playlist, index: Int) in
        playlist.retry(index: index)
      }

      Function("skipTo") { (playlist, index: Int) in`);
  }

  if (!source.includes('Function("setPreparedSources")')) {
    source = source.replace('      Function("skipTo") { (playlist, index: Int) in', `      Function("setPreparedSources") { (playlist, manifest: String) in
        playlist.setPreparedSources(manifest)
      }

      Function("skipTo") { (playlist, index: Int) in`);
  }
  if (source.includes('Function("replaceSources")')) {
    if (!source.includes('Property("songifyNativeQueueVersion")')) {
      return source.replace('      Property("playWhenReady")', '      Property("songifyNativeQueueVersion") { _ in 1 }\n      Property("playWhenReady")');
    }
    return source;
  }
  const from = '        let items = sources.map { AudioUtils.createAVPlayerItem(from: $0) }';
  if (!source.includes(from)) throw new Error('Review the Songify audio constructor patch.');
  source = source.replace(from, '        let items = sources.enumerated().map { $0.offset < 2 ? AudioUtils.createAVPlayerItem(from: $0.element) : nil }');
  const anchor = '      Function("skipTo") { (playlist, index: Int) in';
  if (!source.includes(anchor)) throw new Error('Review the Songify bulk queue binding.');
  return source.replace(anchor, `      Property("songifyNativeQueueVersion") { _ in 1 }
      Property("playWhenReady") { playlist in playlist.playWhenReady }

      Function("replaceSources") { (playlist, sources: [AudioSource], index: Int) in
        playlist.replaceSources(sources, startingAt: index)
      }

      Function("replaceUpcoming") { (playlist, sources: [AudioSource]) in
        playlist.replaceUpcoming(sources)
      }

${anchor}`);
}

function patchWebPlaylist(source) {
  if (source.includes('// Coverlane: acknowledge already-preloaded audio.')) return source;
  const anchor = '    if (media.readyState >= 1) {';
  if (!source.includes(anchor)) throw new Error('Review web audio readiness before upgrading expo-audio.');
  return source.replace(anchor, `    // Coverlane: acknowledge already-preloaded audio. loadeddata/canplaythrough
    // may have fired before these handlers attach to the next song.
    this._isLoaded = media.readyState >= 2;
    this._isBuffering = media.readyState < 3;

${anchor}`);
}

function applyPatch(root) {
  const dir = path.join(root, 'node_modules/expo-audio/ios');
  for (const [file, patch] of [['AudioPlaylist.swift', patchPlaylist], ['AudioModule.swift', patchModule]]) {
    const target = path.join(dir, file);
    fs.writeFileSync(target, patch(fs.readFileSync(target, 'utf8')));
  }
  // Expo's package entry resolves build/, while its source is also used by
  // source-based toolchains. Keep both entry paths aligned.
  for (const file of ['src/AudioPlaylist.web.ts', 'build/AudioPlaylist.web.js']) {
    const web = path.join(root, 'node_modules/expo-audio', file);
    fs.writeFileSync(web, patchWebPlaylist(fs.readFileSync(web, 'utf8')));
  }
}
module.exports = config => withDangerousMod(config, ['ios', async mod => { applyPatch(mod.modRequest.projectRoot); return mod; }]);
module.exports.applyPatch = applyPatch;
module.exports.patchPlaylist = patchPlaylist;
module.exports.patchModule = patchModule;
module.exports.patchWebPlaylist = patchWebPlaylist;
