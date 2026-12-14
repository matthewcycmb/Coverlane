import AVFoundation
import Foundation

enum StoryVideoExporter {
  static let maximumSeconds = 15.0
  static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("CoverlaneStoryVideo", isDirectory: true)
  static func prepareFolder() throws {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // A killed app cannot run JS cleanup. Expire only this exporter's own files.
    for file in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [] {
      if let date = try? file.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
         Date().timeIntervalSince(date) > 3600 { try? FileManager.default.removeItem(at: file) }
    }
  }
  static func prepare(uri: String, audioURI: String) async throws -> URL {
    try prepareFolder()
    let input = try await download(uri: uri, extension: "mp4", maximumBytes: 80_000_000)
    defer { try? FileManager.default.removeItem(at: input) }
    let sound = try await download(uri: audioURI, extension: "m4a", maximumBytes: 20_000_000)
    defer { try? FileManager.default.removeItem(at: sound) }
    return try await compose(videoURL: input, audioURL: sound)
  }

  static func compose(videoURL: URL, audioURL: URL) async throws -> URL {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let asset = AVURLAsset(url: videoURL)
    guard let source = try await asset.loadTracks(withMediaType: .video).first else { throw failure("This song has no story video.") }
    let duration = try await asset.load(.duration).seconds
    guard duration.isFinite, duration > 0 else { throw failure("The video duration is invalid.") }
    let composition = AVMutableComposition()
    guard let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw failure("Unable to prepare the story.") }
    let range = CMTimeRange(start: .zero, duration: CMTime(seconds: min(duration, maximumSeconds), preferredTimescale: 600))
    try track.insertTimeRange(range, of: source, at: .zero)
    // Hosted Reel previews are silent. Mux the selected song into the export,
    // without creating a player or changing the app's AVAudioSession.
    let audioAsset = AVURLAsset(url: audioURL)
    guard let audioSource = try await audioAsset.loadTracks(withMediaType: .audio).first,
      let audioTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      throw failure("The song audio could not be prepared.")
    }
    let audioDuration = try await audioAsset.load(.duration).seconds
    guard audioDuration.isFinite, audioDuration > 0 else { throw failure("The song duration is invalid.") }
    let audioRange = CMTimeRange(start: .zero, duration: CMTime(seconds: min(audioDuration, range.duration.seconds), preferredTimescale: 600))
    try audioTrack.insertTimeRange(audioRange, of: audioSource, at: .zero)
    // Apply orientation metadata once, then crop the upright image to 9:16.
    let size = try await source.load(.naturalSize)
    let preferred = try await source.load(.preferredTransform)
    let bounds = CGRect(origin: .zero, size: size).applying(preferred)
    guard bounds.width > 0, bounds.height > 0 else { throw failure("The video size is invalid.") }
    let outputSize = CGSize(width: 1080, height: 1920)
    let scale = max(outputSize.width / bounds.width, outputSize.height / bounds.height)
    let transform = preferred
      .concatenating(CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY))
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(translationX: (outputSize.width - bounds.width * scale) / 2, y: (outputSize.height - bounds.height * scale) / 2))
    let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
    layer.setTransform(transform, at: .zero)
    let instruction = AVMutableVideoCompositionInstruction()
    instruction.timeRange = range; instruction.layerInstructions = [layer]
    let video = AVMutableVideoComposition()
    video.renderSize = outputSize; video.frameDuration = CMTime(value: 1, timescale: 30); video.instructions = [instruction]
    let output = folder.appendingPathComponent(UUID().uuidString + ".mp4")
    guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else { throw failure("Unable to export the story.") }
    exporter.videoComposition = video; exporter.shouldOptimizeForNetworkUse = true
    do {
      if #available(iOS 18, *) { try await exporter.export(to: output, as: .mp4) }
      else {
        exporter.outputURL = output; exporter.outputFileType = .mp4
        await exporter.export()
        if exporter.status != .completed { throw exporter.error ?? failure("The story export failed.") }
      }
      return output
    } catch { try? FileManager.default.removeItem(at: output); throw error }
  }
  static func download(uri: String, extension suffix: String, maximumBytes: Int) async throws -> URL {
    guard let remote = URL(string: uri), remote.scheme == "https" else { throw failure("A secure media URL is required.") }
    var request = URLRequest(url: remote, timeoutInterval: 30)
    request.cachePolicy = .returnCacheDataElseLoad
    let (download, response) = try await URLSession.shared.download(for: request)
    defer { try? FileManager.default.removeItem(at: download) }
    guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
      let bytes = try? download.resourceValues(forKeys: [.fileSizeKey]).fileSize, bytes > 0, bytes < maximumBytes else {
      throw failure("The song media could not be downloaded. Check your connection and try again.")
    }
    // URLSession's .tmp suffix can prevent AVFoundation from identifying media.
    let input = folder.appendingPathComponent(UUID().uuidString + "-source." + suffix)
    try FileManager.default.moveItem(at: download, to: input)
    return input
  }
  static func release(uri: String) {
    guard let url = URL(string: uri), url.isFileURL,
      url.deletingLastPathComponent().standardizedFileURL == folder.standardizedFileURL else { return }
    try? FileManager.default.removeItem(at: url)
  }
  static func failure(_ text: String) -> NSError { NSError(domain: "CoverlaneStoryVideo", code: 1, userInfo: [NSLocalizedDescriptionKey: text]) }
}
