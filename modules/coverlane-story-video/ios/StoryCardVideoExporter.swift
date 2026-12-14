@preconcurrency import AVFoundation
import CoreImage
import Foundation

extension StoryVideoExporter {
  /// Keep the card and its moving cover in one movie with the selected song.
  /// Transparent exports use HEVC with alpha; recipients control compositing.
  static func prepareCard(canvasURI: String, audioURI: String, videoURI: String?, frame: [Double], transparent: Bool = false) async throws -> URL {
    guard let canvas = URL(string: canvasURI), canvas.isFileURL else { throw failure("The sharing card is unavailable. Please try again.") }
    try prepareFolder()
    let sound = try await download(uri: audioURI, extension: "m4a", maximumBytes: 20_000_000)
    defer { try? FileManager.default.removeItem(at: sound) }
    var video: URL?
    defer { if let video { try? FileManager.default.removeItem(at: video) } }
    if let videoURI { video = try await download(uri: videoURI, extension: "mp4", maximumBytes: 80_000_000) }
    return try await composeCard(canvasURL: canvas, audioURL: sound, videoURL: video, frame: frame, transparent: transparent)
  }

  /// frame is [x, y, width, height, cornerRadius] in 1080×1920 pixels,
  /// measured from the top left of the SAME canvas captured by React Native.
  static func composeCard(canvasURL: URL, audioURL: URL, videoURL: URL?, frame: [Double], transparent: Bool = false) async throws -> URL {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let size = CGSize(width: 1080, height: 1920)
    guard let canvas = CIImage(contentsOf: canvasURL), canvas.extent.size == size else { throw failure("The sharing card is unavailable. Please try again.") }
    guard frame.count == 5, frame.allSatisfy({ $0.isFinite }),
      frame[0] >= 0, frame[1] >= 0, frame[2] > 0, frame[3] > 0,
      frame[0] + frame[2] <= size.width, frame[1] + frame[3] <= size.height,
      frame[4] >= 0, frame[4] <= min(frame[2], frame[3]) / 2 else { throw failure("The sharing card is still loading. Please try again.") }
    let audio = AVURLAsset(url: audioURL)
    guard let audioTrack = try await audio.loadTracks(withMediaType: .audio).first else { throw failure("The song audio could not be prepared.") }
    let audioSeconds = try await audio.load(.duration).seconds
    guard audioSeconds.isFinite, audioSeconds > 0 else { throw failure("The song duration is invalid.") }
    var seconds = min(audioSeconds, maximumSeconds)
    var reader: AVAssetReader?
    var frames: AVAssetReaderVideoCompositionOutput?
    // AVFoundation applies orientation and aspect-fill before Core Image sees
    // a frame. This avoids rotated iPhone Reels, stretching, or leaked borders.
    if let videoURL {
      let asset = AVURLAsset(url: videoURL)
      guard let source = try await asset.loadTracks(withMediaType: .video).first else { throw failure("This song has no story video.") }
      let duration = try await asset.load(.duration).seconds
      guard duration.isFinite, duration > 0 else { throw failure("The video duration is invalid.") }
      seconds = min(seconds, duration)
      let composition = AVMutableComposition()
      guard let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw failure("Unable to prepare the story.") }
      let range = CMTimeRange(start: .zero, duration: CMTime(seconds: seconds, preferredTimescale: 600))
      try track.insertTimeRange(range, of: source, at: .zero)
      let naturalSize = try await source.load(.naturalSize)
      let preferred = try await source.load(.preferredTransform)
      let bounds = CGRect(origin: .zero, size: naturalSize).applying(preferred)
      guard bounds.width > 0, bounds.height > 0 else { throw failure("The video size is invalid.") }
      let coverSize = CGSize(width: ceil(frame[2] / 2) * 2, height: ceil(frame[3] / 2) * 2)
      let scale = max(coverSize.width / bounds.width, coverSize.height / bounds.height)
      let transform = preferred
        .concatenating(CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY))
        .concatenating(CGAffineTransform(scaleX: scale, y: scale))
        .concatenating(CGAffineTransform(translationX: (coverSize.width - bounds.width * scale) / 2, y: (coverSize.height - bounds.height * scale) / 2))
      let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
      layer.setTransform(transform, at: .zero)
      let instruction = AVMutableVideoCompositionInstruction()
      instruction.timeRange = range; instruction.layerInstructions = [layer]
      let video = AVMutableVideoComposition()
      video.renderSize = coverSize; video.frameDuration = CMTime(value: 1, timescale: 30); video.instructions = [instruction]
      video.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
      video.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
      video.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
      let input = try AVAssetReader(asset: composition)
      let output = AVAssetReaderVideoCompositionOutput(videoTracks: [track], videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
      output.videoComposition = video; output.alwaysCopiesSampleData = false
      guard input.canAdd(output) else { throw failure("Unable to prepare the story video.") }
      input.add(output); input.timeRange = range
      guard input.startReading() else { throw input.error ?? failure("Unable to read the story video.") }
      reader = input; frames = output
    }
    defer { reader?.cancelReading() }
    let fileExtension = transparent ? "mov" : "mp4"
    let fileType: AVFileType = transparent ? .mov : .mp4
    let silent = folder.appendingPathComponent(UUID().uuidString + "-card." + fileExtension)
    defer { try? FileManager.default.removeItem(at: silent) }
    try await renderCard(canvas: canvas, frame: frame, seconds: seconds, reader: reader, frames: frames, output: silent, transparent: transparent)
    // Mux without re-encoding the rendered movie. Never attach the Reel's own
    // audio: the selected catalogue song is authoritative (and can be separate).
    let rendered = AVURLAsset(url: silent)
    let composition = AVMutableComposition()
    guard let source = try await rendered.loadTracks(withMediaType: .video).first,
      let picture = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
      let sound = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw failure("Unable to prepare the story.") }
    let range = CMTimeRange(start: .zero, duration: CMTime(seconds: seconds, preferredTimescale: 600))
    try picture.insertTimeRange(range, of: source, at: .zero)
    try sound.insertTimeRange(range, of: audioTrack, at: .zero)
    let output = folder.appendingPathComponent(UUID().uuidString + "." + fileExtension)
    guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetPassthrough) else { throw failure("Unable to export the story.") }
    exporter.shouldOptimizeForNetworkUse = true
    do {
      if #available(iOS 18, macOS 15, *) { try await exporter.export(to: output, as: fileType) }
      else {
        exporter.outputURL = output; exporter.outputFileType = fileType
        await exporter.export()
        guard exporter.status == .completed else { throw exporter.error ?? failure("The story export failed.") }
      }
      return output
    } catch { try? FileManager.default.removeItem(at: output); throw error }
  }

  private static func renderCard(canvas: CIImage, frame: [Double], seconds: Double, reader: AVAssetReader?, frames: AVAssetReaderVideoCompositionOutput?, output: URL, transparent: Bool) async throws {
    let writer = try AVAssetWriter(outputURL: output, fileType: transparent ? .mov : .mp4)
    var compression: [String: Any] = [AVVideoAverageBitRateKey: 6_000_000]
    if !transparent { compression[AVVideoProfileLevelKey] = AVVideoProfileLevelH264HighAutoLevel }
    let settings: [String: Any] = [
      AVVideoCodecKey: transparent ? AVVideoCodecType.hevcWithAlpha : AVVideoCodecType.h264, AVVideoWidthKey: 1080, AVVideoHeightKey: 1920,
      AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2],
      AVVideoCompressionPropertiesKey: compression,
    ]
    guard writer.canApply(outputSettings: settings, forMediaType: .video) else { throw failure("This device cannot export transparent video. Choose another background.") }
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    input.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: 1080, kCVPixelBufferHeightKey as String: 1920,
      kCVPixelBufferIOSurfacePropertiesKey as String: [:],
    ])
    guard writer.canAdd(input) else { throw failure("Unable to export the story.") }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? failure("Unable to export the story.") }
    writer.startSession(atSourceTime: .zero)
    let context = CIContext(options: [.cacheIntermediates: false])
    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    // Core Image uses a bottom-left origin, unlike the measured React layout.
    let rect = CGRect(x: frame[0], y: 1920 - frame[1] - frame[3], width: frame[2], height: frame[3])
    let mask = CIFilter(name: "CIRoundedRectangleGenerator", parameters: [
      "inputExtent": CIVector(cgRect: rect), "inputRadius": frame[4], "inputColor": CIColor.white,
    ])!.outputImage!
    let count = max(1, Int(ceil(seconds * 30)))
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
      var index = 0, finished = false
      var previous: CIImage?
      input.requestMediaDataWhenReady(on: DispatchQueue(label: "app.coverlane.story-render", qos: .userInitiated)) {
        guard !finished else { return }
        do {
          while input.isReadyForMoreMediaData && index < count {
            try autoreleasepool {
              var image = canvas
              if let frames {
                if let sample = frames.copyNextSampleBuffer(), let pixels = CMSampleBufferGetImageBuffer(sample) {
                  previous = CIImage(cvPixelBuffer: pixels)
                } else if reader?.status == .failed { throw reader?.error ?? failure("Unable to read the story video.") }
                // A fractional final frame may reuse the previous frame.
                guard let cover = previous else { throw failure("Unable to read the story video.") }
                let placed = cover.transformed(by: CGAffineTransform(scaleX: rect.width / cover.extent.width, y: rect.height / cover.extent.height))
                  .transformed(by: CGAffineTransform(translationX: rect.minX, y: rect.minY))
                image = placed.applyingFilter("CIBlendWithAlphaMask", parameters: [kCIInputBackgroundImageKey: canvas, kCIInputMaskImageKey: mask])
              }
              var buffer: CVPixelBuffer?
              guard let pool = adaptor.pixelBufferPool,
                CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer) == kCVReturnSuccess, let buffer else { throw failure("Unable to render the story.") }
              context.render(image, to: buffer, bounds: canvas.extent, colorSpace: colorSpace)
              guard adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(index), timescale: 30)) else { throw writer.error ?? failure("Unable to render the story.") }
              index += 1
            }
          }
          if index == count {
            finished = true; input.markAsFinished()
            writer.endSession(atSourceTime: CMTime(seconds: seconds, preferredTimescale: 600))
            writer.finishWriting {
              if writer.status == .completed { continuation.resume() }
              else { continuation.resume(throwing: writer.error ?? failure("The story export failed.")) }
            }
          } else if writer.status == .failed || writer.status == .cancelled {
            throw writer.error ?? failure("The story export failed.")
          }
        } catch {
          finished = true; writer.cancelWriting(); continuation.resume(throwing: error)
        }
      }
    }
  }
}
