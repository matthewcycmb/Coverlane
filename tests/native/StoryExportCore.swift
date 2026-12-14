import AVFoundation
import Foundation

@main struct StoryExportCheck {
  static func main() async throws {
    let output = try await StoryVideoExporter.compose(videoURL: URL(fileURLWithPath: CommandLine.arguments[1]), audioURL: URL(fileURLWithPath: CommandLine.arguments[2]))
    defer { StoryVideoExporter.release(uri: output.absoluteString) }
    let asset = AVURLAsset(url: output)
    let track = try await asset.loadTracks(withMediaType: .video).first!
    let size = try await track.load(.naturalSize)
    let transform = try await track.load(.preferredTransform)
    let duration = try await asset.load(.duration).seconds
    let audio = try await asset.loadTracks(withMediaType: .audio)
    precondition(size == CGSize(width: 1080, height: 1920), "Story video must be Full HD")
    precondition(transform == .identity, "Output must be upright without a second rotation")
    precondition(duration > 14.9 && duration <= 15.05, "Story must retain its 15-second bound")
    precondition(audio.count == 1, "Story must retain the selected song audio")
    if CommandLine.arguments.count > 3 { try FileManager.default.copyItem(at: output, to: URL(fileURLWithPath: CommandLine.arguments[3])) }
    print("PASS native Story export: 1080×1920, upright, 15 seconds, one audio track")
  }
}
