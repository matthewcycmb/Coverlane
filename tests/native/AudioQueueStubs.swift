import Foundation
import AVFoundation
public class SharedRef<T> {
  var ref: T
  init(_ ref: T) { self.ref = ref }
  func emit(event: String, payload: [String: Any]) {}
  public func sharedObjectWillRelease() {}
}
protocol Playable {}
protocol LockScreenPlayable {}
struct Metadata {}
struct LockScreenOptions {}
enum LoopMode: String { case none, all, single }
protocol Record {}
// Expo's @Field is a reference-type property wrapper. A plain Swift property
// hides aliasing bugs when a Record struct is copied before URL preparation.
@propertyWrapper final class Field<Value> {
  var wrappedValue: Value
  init(wrappedValue: Value) { self.wrappedValue = wrappedValue }
  init() where Value: ExpressibleByNilLiteral { wrappedValue = nil }
}
class AudioComponentRegistry {
  var preloaded: [String: AVPlayer] = [:]
  func remove(_ p: AudioPlaylist) {}
  func removePreloadedPlayer(forKey: String) -> AVPlayer? { preloaded.removeValue(forKey: forKey) }
}
class MediaController {
  static let shared = MediaController()
  func updateNowPlayingInfo(for p: AudioPlaylist) {}
  func setActivePlayable(_ p: AudioPlaylist?, options: LockScreenOptions? = nil) {}
}
struct AudioUtils {
  static var made = 0
  static func createAVPlayerItem(from source: AudioSource?) -> AVPlayerItem? {
    guard let url = source?.uri else { return nil }
    made += 1
    return AVPlayerItem(asset: AVURLAsset(url: url), automaticallyLoadedAssetKeys: ["tracks", "duration"])
  }
}
extension AVPlayer { func isBuffering(isPlaying: Bool) -> Bool { timeControlStatus == .waitingToPlayAtSpecifiedRate } }
