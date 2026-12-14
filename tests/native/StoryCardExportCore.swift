import AVFoundation
import Foundation
import CoreImage

@main struct StoryCardExportCheck {
  static func main() async throws {
    let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    let canvas = directory.appendingPathComponent("canvas.png")
    let audio = directory.appendingPathComponent("audio.m4a")
    let frame: [Double] = [140, 450, 800, 800, 16]
    let transparentCanvas = directory.appendingPathComponent("transparent-canvas.png")
    let source = CIImage(contentsOf: canvas)!
    let mask = CIFilter(name: "CIRoundedRectangleGenerator", parameters: ["inputExtent": CIVector(x: 120, y: 440, z: 840, w: 1050), "inputRadius": 18, "inputColor": CIColor.white])!.outputImage!
    let clear = CIImage(color: .clear).cropped(to: source.extent)
    let cutout = source.applyingFilter("CIBlendWithAlphaMask", parameters: [kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: mask]).cropped(to: source.extent)
    try CIContext().writePNGRepresentation(of: cutout, to: transparentCanvas, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
    for (name, movie, sound, expected, transparent) in [
      ("cover", nil, "audio.m4a", 15.0, false),
      ("video", "video.mp4", "audio.m4a", 15.0, false),
      ("rotated", "rotated.mp4", "audio.m4a", 3.0, false),
      ("short-audio", "video.mp4", "short.m4a", 2.2, false),
      ("transparent-cover", nil, "audio.m4a", 15.0, true),
      ("transparent-video", "video.mp4", "audio.m4a", 15.0, true),
    ] as [(String, String?, String, Double, Bool)] {
      let start = Date()
      let result = try await StoryVideoExporter.composeCard(canvasURL: transparent ? transparentCanvas : canvas, audioURL: directory.appendingPathComponent(sound), videoURL: movie.map { directory.appendingPathComponent($0) }, frame: frame, transparent: transparent)
      let asset = AVURLAsset(url: result)
      let track = try await asset.loadTracks(withMediaType: .video).first!
      let size = try await track.load(.naturalSize)
      let orientation = try await track.load(.preferredTransform)
      let duration = try await asset.load(.duration).seconds
      let tracks = try await asset.loadTracks(withMediaType: .audio)
      precondition(size == CGSize(width: 1080, height: 1920))
      precondition(orientation == .identity)
      precondition(abs(duration - expected) < 0.08, "Invalid duration \(duration) for \(name)")
      precondition(tracks.count == 1)
      if transparent {
        let alphaTracks = try await asset.loadTracks(withMediaCharacteristic: .containsAlphaChannel)
        precondition(alphaTracks.count == 1, "The delivered movie must retain alpha after audio muxing")
        let generator = AVAssetImageGenerator(asset: asset)
        for seconds in [0.5, 7.0, 14.5] {
          let cg = try await generator.image(at: CMTime(seconds: seconds, preferredTimescale: 600)).image
          var rgba = [UInt8](repeating: 0, count: 1080 * 1920 * 4)
          rgba.withUnsafeMutableBytes { bytes in
            let context = CGContext(data: bytes.baseAddress, width: 1080, height: 1920, bitsPerComponent: 8, bytesPerRow: 1080 * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.draw(cg, in: CGRect(x: 0, y: 0, width: 1080, height: 1920))
          }
          for (x, y) in [(20, 20), (1060, 20), (20, 1900), (1060, 1900), (80, 960)] {
            precondition(rgba[(y * 1080 + x) * 4 + 3] < 3, "Outer background became opaque at \(seconds)s")
          }
          for (x, y) in [(540, 800), (540, 1400)] {
            precondition(rgba[(y * 1080 + x) * 4 + 3] > 252, "Black frame or cover was made transparent")
          }
        }
        print("PASS \(name): decoded alpha stays clear outside the opaque card at start/middle/end")
      }
      try FileManager.default.copyItem(at: result, to: directory.appendingPathComponent(name + "-result." + (transparent ? "mov" : "mp4")))
      StoryVideoExporter.release(uri: result.absoluteString)
      precondition(!FileManager.default.fileExists(atPath: result.path), "Export cleanup failed")
      print("PASS \(name): full-HD upright movie + audio, \(duration)s; exported in \(Date().timeIntervalSince(start))s")
    }
    let before = Set(try FileManager.default.contentsOfDirectory(atPath: StoryVideoExporter.folder.path))
    do {
      _ = try await StoryVideoExporter.composeCard(canvasURL: canvas, audioURL: directory.appendingPathComponent("video.mp4"), videoURL: nil, frame: frame)
      fatalError("A missing soundtrack must not silently produce a silent Story")
    } catch { print("PASS missing audio: visible export failure") }
    do {
      _ = try await StoryVideoExporter.composeCard(canvasURL: canvas, audioURL: audio, videoURL: nil, frame: [0, 1500, 800, 800, 16])
      fatalError("Invalid measured card bounds must not produce a misplaced video")
    } catch { print("PASS invalid card bounds: rejected") }
    let after = Set(try FileManager.default.contentsOfDirectory(atPath: StoryVideoExporter.folder.path))
    precondition(before == after, "Failure leaked a partial movie")
    // Caller-owned screenshots must survive exporter cleanup.
    precondition(FileManager.default.fileExists(atPath: canvas.path))
  }
}
