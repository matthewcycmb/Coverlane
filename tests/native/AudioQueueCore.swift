import Foundation
import AVFoundation
func check(_ ok: Bool, _ message: String) { if !ok { print("FAIL", message); exit(1) } }
let url = URL(fileURLWithPath: CommandLine.arguments[1])
let sources = (0..<452).map { _ in AudioSource(uri: url) }
let initial = AVQueuePlayer(); initial.isMuted = true; initial.volume = 0
let p = AudioPlaylist(initial, sources: [], items: [], interval: 50, loopMode: .none)
var native: AVQueuePlayer { p.ref }
let start = CFAbsoluteTimeGetCurrent()
p.replaceSources(sources, startingAt: 0)

print("REAL QUEUE", "constructed", AudioUtils.made, "queued", native.items().count, "ms", (CFAbsoluteTimeGetCurrent() - start) * 1000)
check(AudioUtils.made <= 2 && native.items().count <= 2, "large queue blocks start with unnecessary item construction")
check(p.trackCount == 452 && p.currentTrackIndex == 0, "logical queue must remain intact")
for index in 1...8 { p.next(); check(p.currentTrackIndex == index && native.items().count == 2, "advance/refill at \(index)") }
p.skipTo(index: 420); check(p.currentTrackIndex == 420 && native.items().count == 2, "random selection")
p.previous(); check(p.currentTrackIndex == 419, "previous")
let retained = native.currentItem
p.replaceUpcoming(Array(sources.prefix(6)))
check(native.currentItem === retained && p.trackCount == 426, "shuffle must retain active item")
p.skipTo(index: 425); check(native.items().count == 1, "last item")
p.setLoopMode(.all); p.next(); check(p.currentTrackIndex == 0 && native.items().count == 2, "queue wrap")
p.clear(); check(native.items().isEmpty && p.trackCount == 0, "clear")
let registry = AudioComponentRegistry()
let warmedItem = AVPlayerItem(url: url)
let warmer = AVPlayer(playerItem: warmedItem)
warmer.isMuted = true; warmer.volume = 0
registry.preloaded[url.absoluteString] = warmer
p.owningRegistry = registry
p.setLoopMode(.none)
p.replaceSources(Array(sources.prefix(4)), startingAt: 0)
check(native.currentItem !== warmedItem && native.currentItem?.asset === warmedItem.asset && warmer.currentItem == nil, "reuse warmed asset without transferring an item owned by another player")
p.play(at: 1)
let until = Date().addingTimeInterval(20)
while Date() < until && p.currentTrackIndex < 3 { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
check(p.currentTrackIndex == 3, "automatic native advance while JS is absent")
// Reproduce tapping Play after the final song has drained AVQueuePlayer.
let endDeadline = Date().addingTimeInterval(3)
while Date() < endDeadline && (native.currentItem != nil || p.currentStatus()["didJustFinish"] as? Bool != true) { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
check(native.currentItem == nil, "final item must have completed before replay test")
check(p.currentTime > 0.9 && p.duration > 0.9 && !p.isBuffering && !p.playWhenReady, "completed queue must retain its end position without buffering or restarting")
p.play(at: 1)
let replayDeadline = Date().addingTimeInterval(2)
while Date() < replayDeadline && p.currentTime < 0.05 { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
print("REPLAY", "time", p.currentTime, "duration", p.duration, "completed", p.currentStatus()["didJustFinish"] ?? "missing")
check(native.currentItem != nil && p.currentTime > 0.05 && p.currentTime < 0.5, "Replay must start near zero, not reuse the exhausted item's end position")
let replayPosition = p.currentTime
RunLoop.main.run(until: Date().addingTimeInterval(0.15))
check(native.currentItem != nil && p.currentTime > replayPosition + 0.05 && p.isPlaying, "Replay must continue advancing instead of immediately ending again")
p.pause(); check(!p.playWhenReady, "pause cancels playback intent")
print("PASS bounded queue, skips, previous, shuffle, wrap, automatic advancement and pause")

p.skipTo(index: 3); p.next()
check(p.currentTrackIndex == 0 && !p.playWhenReady && p.loopMode == .none, "manual Next wraps a paused queue without enabling repeat or playback")
p.skipTo(index: 3); p.play(at: 1); p.next()
check(p.currentTrackIndex == 0 && p.playWhenReady, "manual Next wraps a playing queue with repeat off")
p.skipTo(index: 3)
let nextEnd = Date().addingTimeInterval(2)
while Date() < nextEnd && p.currentStatus()["didJustFinish"] as? Bool != true { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
check(p.currentStatus()["didJustFinish"] as? Bool == true, "last song must finish before completed Next check")
p.next()
check(p.currentTrackIndex == 0 && p.playWhenReady && p.currentStatus()["didJustFinish"] as? Bool == false, "lock-screen Next after completion starts the first song")
p.pause()
print("PASS manual and lock-screen Next wrap playing, paused and completed queues with repeat off")

for mode in [LoopMode.all, LoopMode.single] {
  p.replaceSources(Array(sources.prefix(2)), startingAt: 1)
  p.setLoopMode(mode); p.play(at: 1)
  let loopDeadline = Date().addingTimeInterval(2)
  var reachedEnd = false, looped = false
  while Date() < loopDeadline && !looped {
    RunLoop.main.run(until: Date().addingTimeInterval(0.02))
    if p.currentTime > 0.7 { reachedEnd = true }
    if reachedEnd && p.currentTime < 0.5 && p.isPlaying { looped = true }
  }
  check(looped && p.currentTrackIndex == (mode == .all ? 0 : 1) && p.currentStatus()["didJustFinish"] as? Bool == false, "automatic \(mode) repeat must still play normally")
  p.pause()
}
p.setLoopMode(.none)
print("PASS automatic Repeat All and Repeat One after queue-completion fixes")

let canonical = URL(string: "https://api.example/media/first.m4a")!
let direct = URL(string: "https://cdn.example/first.m4a?signed=yes")!
let expiry = Date().timeIntervalSince1970 * 1000 + 300000
let manifest = try! JSONSerialization.data(withJSONObject: ["urls": [canonical.absoluteString: direct.absoluteString], "expiresAt": expiry])
p.setPreparedSources(String(data: manifest, encoding: .utf8)!)
p.replaceSources([AudioSource(uri: canonical)], startingAt: 0)
check((native.currentItem?.asset as? AVURLAsset)?.url == direct, "first play must use prepared CDN URL without a redirect")
check(p.getSourceInfo()[0].uri == canonical, "prepared URL must not mutate the canonical queue identity")
check(p.currentStatus()["sourceUri"] as? String == canonical.absoluteString, "UI must receive the selected song's canonical identity, not its signed transport URL")
p.retry(index: 0)
check((native.currentItem?.asset as? AVURLAsset)?.url == canonical, "retry must bypass a failed prepared URL")
p.setPreparedSources(String(data: manifest, encoding: .utf8)!)
p.setPreparedSources("{\"expiresAt\":0,\"urls\":{\"https://api.example/media/first.m4a\":\"https://cdn.example/expired.m4a\"}}")
p.replaceSources([AudioSource(uri: canonical)], startingAt: 0)
check((native.currentItem?.asset as? AVURLAsset)?.url == canonical, "expired signed URLs must fall back to authorization instead of breaking Next")
p.setPreparedSources("{\"expiresAt\":0,\"urls\":{}}")
p.clear()
print("PASS prepared CDN source, expired manifest fallback and revocation")

let nextCanonical = URL(string: "https://api.example/media/second.m4a")!
let nextDirect = URL(string: "https://cdn.example/second.m4a?signed=yes")!
let pairManifest = try! JSONSerialization.data(withJSONObject: ["urls": [canonical.absoluteString: direct.absoluteString, nextCanonical.absoluteString: nextDirect.absoluteString], "expiresAt": expiry])
p.setPreparedSources(String(data: pairManifest, encoding: .utf8)!)
p.replaceSources([AudioSource(uri: canonical), AudioSource(uri: nextCanonical)], startingAt: 0)
p.next()
check(p.currentTrackIndex == 1 && p.currentStatus()["sourceUri"] as? String == nextCanonical.absoluteString, "Next must announce the next canonical song/video identity")
check((native.currentItem?.asset as? AVURLAsset)?.url == nextDirect, "Next must still use its prepared audio transport")
p.previous()
check(p.currentTrackIndex == 0 && p.currentStatus()["sourceUri"] as? String == canonical.absoluteString, "Previous must restore the canonical song/video identity")
print("PASS canonical song identity through prepared Next and Previous")

p.sharedObjectWillRelease()
