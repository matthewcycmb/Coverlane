import Foundation
import AVFoundation
func check(_ ok: Bool, _ message: String) { if !ok { print("FAIL", message); exit(1) } }
func spin(_ seconds: Double) { let end=Date().addingTimeInterval(seconds); while Date()<end { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) } }
let base=CommandLine.arguments[1]
let initial=AVQueuePlayer(); initial.isMuted=true; initial.volume=0
let p=AudioPlaylist(initial,sources:[],items:[],interval:50,loopMode:.none)
var native: AVQueuePlayer { p.ref }
p.replaceSources([AudioSource(uri:URL(string:base+"/slow.m4a")!)],startingAt:0)
let start=Date();p.play(at:1)
var began:Double?;var furthest=0.0
while Date().timeIntervalSince(start)<24 {
 RunLoop.main.run(until:Date().addingTimeInterval(0.02))
 let seconds=native.currentTime().seconds
 if seconds.isFinite { furthest=max(furthest,seconds);if seconds>0.05 && began==nil { began=Date().timeIntervalSince(start) } }
 check(native.currentItem?.status != .failed,"throttled stream must not fail")
 if furthest>11.5 { break }
}
print("NETWORK measured start",began as Any,"furthest",furthest,"elapsed",Date().timeIntervalSince(start))
check(began != nil && began!<4,"slow network should begin from available bytes, not await entire track")
check(furthest>11.5,"audio must survive a temporary delivery stall and continue")
p.pause();p.replaceSources([AudioSource(uri:URL(string:base+"/pause.m4a")!)],startingAt:0);p.play(at:1);spin(0.1);p.pause();spin(3)
check(!p.isPlaying && !p.playWhenReady,"Pause while waiting for network must never resume when bytes arrive")
p.replaceSources([AudioSource(uri:URL(string:base+"/fault.m4a")!)],startingAt:0);p.play(at:1)
let rejectedItem=native.currentItem
let failureDeadline=Date().addingTimeInterval(5)
while Date()<failureDeadline && native.currentItem?.status != .failed { spin(0.02) }
check(rejectedItem?.status == .failed,"fault injection must fail the actual selected native item")
var recovered=false
URLSession.shared.dataTask(with:URL(string:base+"/recover")!){ _,_,_ in DispatchQueue.main.async { recovered=true } }.resume()
let recoverDeadline=Date().addingTimeInterval(3)
while !recovered && Date()<recoverDeadline { spin(0.02) }
check(recovered,"fault server must acknowledge restoration")
p.retry(index:0)
check(native.isMuted && native.volume == 0 && p.trackCount == 1,"recovery must retain mute, volume and the logical queue")
check(native.currentItem !== rejectedItem,"recovery must not reuse an item AVQueuePlayer removed after rejection")
p.play(at:1)
let retryDeadline=Date().addingTimeInterval(6)
while Date()<retryDeadline && p.currentTime<0.1 { spin(0.02) }
check(p.currentTime>0.1,"a transient failed request must play after replacing the failed native item")
p.pause()
p.sharedObjectWillRelease()
print("PASS throttled 34 KB/s, 500 ms latency, 2-second interruption; audio start",began!,"s; advanced",furthest,"s; pending-start pause respected; rejected-request recovery advances")
