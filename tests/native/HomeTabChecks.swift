import XCTest
import ObjectiveC.runtime

// Uses the real Router/screens with an isolated local catalog and test account.
final class HomeTabChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.hometab.qa")

  // Playing meters animate continuously. Keep navigation animations enabled,
  // but wait for individual controls rather than global animation idleness.
  private static let configureAnimationWait: Void = {
    guard let process = NSClassFromString("XCUIApplicationProcess"),
      let method = class_getInstanceMethod(process, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) else { return }
    let selector = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
    let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { object, _, preEvent in original(object, selector, false, preEvent) }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
  }()

  override func setUp() {
    super.setUp(); Self.configureAnimationWait; continueAfterFailure = false
    app.launch()
    XCTAssertTrue(element("home-screen").waitForExistence(timeout: 25))
    XCTAssertTrue(element("Open personal playlist Evening guitar").waitForExistence(timeout: 15))
  }
  override func tearDown() {
    if (testRun?.failureCount ?? 0) > 0 {
      capture("failure")
      let tree = XCTAttachment(string: app.debugDescription); tree.lifetime = .keepAlways; add(tree)
    }
    app.terminate(); super.tearDown()
  }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func settled(_ control: XCUIElement) {
    XCTAssertTrue(control.waitForExistence(timeout: 10))
    var frame = control.frame
    var since = Date()
    let expectation = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
      let current = control.frame
      if current != frame || !control.isHittable { frame = current; since = Date(); return false }
      return Date().timeIntervalSince(since) >= 0.25
    }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [expectation], timeout: 5), .completed)
  }
  func tap(_ id: String) {
    let control = element(id); settled(control)
    print("Navigation check tap: \(id), frame: \(control.frame)")
    // Model a normal finger tap with 120 ms of contact under simulator load.
    control.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 0.12)
  }
  func capture(_ name: String) {
    let image = XCTAttachment(screenshot: app.screenshot()); image.name = name; image.lifetime = .keepAlways; add(image)
    let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    try? app.screenshot().pngRepresentation.write(to: directory.appendingPathComponent(name + ".png"))
    try? app.debugDescription.write(to: directory.appendingPathComponent(name + ".txt"), atomically: true, encoding: .utf8)
  }
  func expectHome() {
    let visible = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
      self.element("home-screen").exists && !self.element("artist-tracks").exists && !self.element("creator-playlist").exists && !self.element("collection-name").exists
    }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [visible], timeout: 4), .completed, "One Home tap must return to the Home root")
  }
  func openCreatorFromHome() {
    // Target Home's real stack directly so setup doesn't depend on the
    // recommendation shelf length or momentum scrolling to its artist card.
    app.open(URL(string: "coverlane:///(tabs)/(home)/artist/_aaibelll__")!)
    settled(element("Open playlist"))
  }

  func testHomeReselectFromCreatorAndNestedPlaylist() {
    openCreatorFromHome()
    capture("creator-before-home")
    tap("Home")
    capture("after-home-tap")
    expectHome()
    capture("home-after-creator")
    // Reopening verifies Router state agrees with the native pop.
    openCreatorFromHome()
    tap("Open playlist")
    XCTAssertTrue(element("creator-playlist").waitForExistence(timeout: 10))
    capture("playlist-before-home")
    tap("Home")
    expectHome()
    capture("home-after-nested-playlist")
    openCreatorFromHome()
    tap("Home")
    expectHome()
  }

  func testPersonalPlaylistHomeReturnPreservesPlayback() {
    tap("Open personal playlist Evening guitar")
    XCTAssertTrue(element("collection-name").waitForExistence(timeout: 10))
    let song = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play saved song ")).firstMatch
    settled(song); song.tap()
    settled(element("Pause"))
    tap("Home")
    expectHome()
    XCTAssertTrue(element("Pause").exists, "Returning Home must keep the song playing")
    tap("Open now playing")
    let elapsed = element("elapsed-time")
    XCTAssertTrue(elapsed.waitForExistence(timeout: 8))
    let before = elapsed.label
    let advancing = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label != before }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [advancing], timeout: 6), .completed, "Audio clock must advance after returning Home")
    tap("Close player")
    expectHome()
    tap("Open personal playlist Evening guitar")
    XCTAssertTrue(element("collection-name").waitForExistence(timeout: 8))
    tap("Home"); expectHome()
    capture("home-with-playback")
  }

  func testSwitchingTabsPreservesEachStack() {
    openCreatorFromHome()
    tap("Your Library")
    tap("View playlist Evening guitar")
    XCTAssertTrue(element("collection-name").waitForExistence(timeout: 8))
    tap("Home")
    XCTAssertTrue(element("Open playlist").waitForExistence(timeout: 8), "Switching to Home preserves its creator page until Home is tapped again")
    tap("Home"); expectHome()
    tap("Your Library")
    XCTAssertTrue(element("collection-name").waitForExistence(timeout: 8), "Home reselect must not reset Library")
    tap("Your Library")
    XCTAssertTrue(element("collection-name").exists, "Library retains its existing repeat-tap behavior")
    capture("library-still-on-playlist")
  }

  func testRepeatedHomeTapsAtRootStayUsable() {
    tap("Home"); tap("Home"); tap("Home")
    expectHome()
    tap("Open personal playlist Evening guitar")
    tap("Home"); expectHome()
    tap("Show Covers on Home")
    XCTAssertTrue(element("Show Covers on Home").isSelected)
  }
}
