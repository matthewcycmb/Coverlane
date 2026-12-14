import XCTest
import ObjectiveC.runtime

// Uses the isolated account plus real local audio/video in
// .data/dec5-playback-freeze. No production account is changed.
final class PlaybackFreezeChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  // Keep app animations enabled. Avoid XCTest waiting forever for the playing
  // meter's animation; still wait for the app event loop and visible results.
  private static let configureAnimationWait: Void = {
    guard let process = NSClassFromString("XCUIApplicationProcess"),
      let method = class_getInstanceMethod(process, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) else { return }
    let selector = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
    let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { object, _, preEvent in original(object, selector, false, preEvent) }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
  }()
  override func setUp() { super.setUp(); Self.configureAnimationWait; continueAfterFailure = false }
  override func tearDown() { app.terminate(); super.tearDown() }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func tap(_ id: String) {
    let target = element(id)
    XCTAssertTrue(target.waitForExistence(timeout: 15), "Missing \(id)")
    let hittable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hittable == true"), object: target)
    if XCTWaiter.wait(for: [hittable], timeout: 5) != .completed {
      capture("not-hittable-\(id)")
      let tree = XCTAttachment(string: app.debugDescription); tree.lifetime = .keepAlways; add(tree)
      XCTFail("Not hittable after animation: \(id)")
      return
    }
    target.tap()
  }
  func capture(_ name: String) {
    let image = XCTAttachment(screenshot: app.screenshot()); image.name = name; image.lifetime = .keepAlways; add(image)
  }
  func scrollHomeUp() {
    // Start inside the content, above the native mini-player/tab accessory.
    let scroll = element("home-scroll")
    scroll.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.55))
      .press(forDuration: 0.05, thenDragTo: scroll.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.15)))
  }
  func testColdStartSingleTap() {
    for cycle in 0..<5 {
      app.terminate(); app.launch()
      XCTAssertTrue(element("home-screen").waitForExistence(timeout: 20))
      let play = element("Play random song")
      XCTAssertTrue(play.waitForExistence(timeout: 15))
      if !play.isHittable { scrollHomeUp() }
      tap("Play random song")
      XCTAssertTrue(element("Pause random song").waitForExistence(timeout: 5), "First Play tap missed on cold start \(cycle)")
    }
  }
  func testColdLaunchPlaybackKeepsControlsAndTabsResponsive() {
    for cycle in 0..<3 {
      app.terminate(); app.launch()
      XCTAssertTrue(element("home-screen").waitForExistence(timeout: 20))
      let play = element("Play random song")
      XCTAssertTrue(play.waitForExistence(timeout: 15))
      if !play.isHittable { scrollHomeUp() }
      tap("Play random song")
      XCTAssertTrue(element("Pause random song").waitForExistence(timeout: 5))
      // Keep the first playback running through initial video preparation and
      // mini-player appearance, matching the uninterrupted user recording.
      let elapsed = element("discovery-elapsed-time")
      let advanced = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label >= "0:05" }, object: nil)
      XCTAssertEqual(XCTWaiter.wait(for: [advanced], timeout: 12), .completed, "Real audio clock must advance")
      let card = element("random-song-card")
      let before = card.frame.minY
      scrollHomeUp()
      XCTAssertLessThan(card.frame.minY, before - 30, "Home did not scroll after the first song started")
      tap("Pause")
      XCTAssertTrue(element("Play").waitForExistence(timeout: 5), "Mini-player pause did not respond after first Play")
      tap("Play")
      tap("Your Library")
      XCTAssertTrue(element("View playlist collection:00000000-0000-4000-8000-000000000099").waitForExistence(timeout: 5), "Library tab did not respond during playback")
      tap("Home")
      XCTAssertTrue(element("home-screen").waitForExistence(timeout: 5))
      tap("Open now playing")
      XCTAssertTrue(element("now-playing-screen").waitForExistence(timeout: 8))
      tap("Close player")
      XCTAssertTrue(element("home-screen").waitForExistence(timeout: 8))
      capture("responsive-playback-\(cycle)")
    }
  }
  func testArtistNameOpensProfileFromPlaylistPlayer() {
    app.launch()
    app.open(URL(string: "coverlane:///(tabs)/(library)/collection/00000000-0000-4000-8000-000000000099")!)
    XCTAssertTrue(element("collection-name").waitForExistence(timeout: 20))
    let song = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play saved song ")).firstMatch
    XCTAssertTrue(song.waitForExistence(timeout: 15)); song.tap()
    tap("Open now playing")
    XCTAssertTrue(element("now-playing-screen").waitForExistence(timeout: 10))
    let elapsed = app.staticTexts["elapsed-time"]
    let advanced = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label != "0:00" }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [advanced], timeout: 10), .completed)
    XCTAssertTrue(app.buttons["Pause track"].exists)
    tap("View artist ᴀ ɪ ʙ ᴇ ʟ ♱")
    XCTAssertTrue(element("Open playlist").waitForExistence(timeout: 8), "Artist name must open its profile")
    XCTAssertFalse(element("now-playing-screen").exists)
    XCTAssertTrue(element("mini-player").exists, "Opening the artist must retain playback")
    XCTAssertTrue(app.buttons["Pause"].exists, "Opening the artist must not pause the song")
    capture("player-artist-profile")
    tap("Back to library")
    XCTAssertTrue(element("collection-name").waitForExistence(timeout: 8), "Back must restore the originating playlist")
    tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 8))
    let previous = elapsed.label
    let continues = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label != previous }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [continues], timeout: 5), .completed, "Audio must keep advancing after artist navigation")
    tap("Close player")
  }

  func testPlayerOpenedDuringFirstPlaybackRemainsInteractive() {
    app.launch()
    let play = app.buttons["Play random song"]
    XCTAssertTrue(play.waitForExistence(timeout: 25))
    if !play.isHittable { scrollHomeUp() }
    play.tap()
    tap("Open now playing")
    tap("Close player")
    let dismissed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: element("now-playing-screen"))
    XCTAssertEqual(XCTWaiter.wait(for: [dismissed], timeout: 5), .completed)
    tap("Your Library")
    XCTAssertTrue(element("View playlist collection:00000000-0000-4000-8000-000000000099").waitForExistence(timeout: 8))
    capture("first-playback-player-dismissed")
  }
}
