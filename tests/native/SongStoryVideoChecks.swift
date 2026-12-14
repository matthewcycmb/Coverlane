import XCTest
import ObjectiveC.runtime

// The isolated account cannot write to the live service. A receiver app owns
// instagram-stories:// during these tests, so no Instagram post can be created.
final class SongStoryVideoChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.songstory.qa")
  let receiver = XCUIApplication(bundleIdentifier: "com.coverlane.stories-receiver")
  private static let animations: Void = {
    guard let cls = NSClassFromString("XCUIApplicationProcess"),
      let method = class_getInstanceMethod(cls, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) else { return }
    let selector = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
    let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { obj, _, preEvent in original(obj, selector, false, preEvent) }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
  }()
  override func setUp() {
    super.setUp(); Self.animations; continueAfterFailure = false
    app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
  }
  override func tearDown() { app.terminate(); receiver.terminate(); super.tearDown() }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func capture(_ name: String) {
    let shot = XCTAttachment(screenshot: app.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot)
    let tree = XCTAttachment(string: app.debugDescription); tree.name = name + "-tree"; tree.lifetime = .keepAlways; add(tree)
  }
  func open(_ track: String = "DdRHym0yydF") {
    app.launch(); app.open(URL(string: "coverlane:///share-song?username=__.nove&trackId=\(track)")!)
    XCTAssertTrue(element("Cover + music").waitForExistence(timeout: 25))
    // Animation quiescence is disabled for the looping Reel. Let the finite
    // panel entrance settle before XCTest computes a swatch's touch position.
    RunLoop.current.run(until: Date().addingTimeInterval(0.6))
  }
  func selectTransparent() {
    element("Transparent story background").press(forDuration: 0.12)
    XCTAssertTrue(app.staticTexts["Transparent video with music. Instagram may add a background."].waitForExistence(timeout: 5))
  }
  func waitForExport(_ target: XCUIElement) -> Bool {
    // HEVC alpha uses a software encoder on Simulator. Frequent accessibility
    // snapshots compete with that encoder on memory-constrained test Macs.
    let deadline = Date().addingTimeInterval(900)
    while Date() < deadline {
      if target.exists { return true }
      if app.staticTexts["Unable to render the story."].exists {
        XCTFail("Native export reported a render failure")
        return false
      }
      RunLoop.current.run(until: Date().addingTimeInterval(5))
    }
    return target.exists
  }
  func testBothMediaModesAcrossAllThreeBackgrounds() {
    open()
    for theme in ["Reel story background", "Coverlane blue story background", "Midnight story background"] {
      element(theme).tap()
      for mode in ["Cover + music", "Video + music"] {
        element(mode).tap()
        capture(theme + "-" + mode)
        handoff()
        app.activate()
        XCTAssertTrue(element("story-share-panel").waitForExistence(timeout: 8))
        XCTAssertTrue(element("Cover + music").isEnabled)
        receiver.terminate()
      }
    }
  }
  func testTrackWithoutVideoStillSharesMusic() {
    open("qa-cover-only")
    XCTAssertFalse(element("Video + music").exists)
    handoff()
  }
  func testTransparentCoverKeepsMusicWhenSharedToStories() {
    open()
    selectTransparent()
    element("Cover + music").press(forDuration: 0.12)
    capture("transparent-cover-preview")
    handoff(transparent: true)
    app.activate()
    XCTAssertTrue(element("story-share-panel").waitForExistence(timeout: 8))
    receiver.terminate()
    element("Coverlane blue story background").press(forDuration: 0.12)
    XCTAssertFalse(app.staticTexts["Transparent video with music. Instagram may add a background."].exists)
  }
  func testTransparentVideoCanBeSwipedToExpandedAndSharedAsMovie() {
    open()
    element("Midnight story background").press(forDuration: 0.12)
    element("story-background-carousel").swipeLeft()
    XCTAssertTrue(app.staticTexts["Transparent video with music. Instagram may add a background."].waitForExistence(timeout: 5))
    element("Video + music").press(forDuration: 0.12)
    element("Expand story preview").press(forDuration: 0.12)
    capture("transparent-video-expanded-preview")
    element("More sharing options").press(forDuration: 0.12)
    XCTAssertTrue(waitForExport(app.cells["Save Video"]))
    capture("transparent-video-system-share")
  }
  func testCancelAndSystemShareMovie() {
    open()
    element("Cover + music").tap()
    element("Share to Instagram Stories").tap()
    XCTAssertTrue(app.alerts["Add a link to your Story"].waitForExistence(timeout: 50))
    // Animation quiescence is disabled for the looping video preview. Allow
    // UIKit's alert presentation to settle before synthesizing the Cancel tap.
    RunLoop.current.run(until: Date().addingTimeInterval(0.5))
    app.alerts.buttons["Cancel"].tap()
    let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: element("More sharing options"))
    XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 5), .completed)
    element("More sharing options").tap()
    // iOS 26 exposes share actions as collection cells, not buttons. Checking
    // Save Video also proves that More received a movie rather than a PNG.
    XCTAssertTrue(app.cells["Save Video"].waitForExistence(timeout: 50))
    capture("system-share-movie")
    // Dismiss UIKit's sheet without dismissing Coverlane's sharing panel.
    let sheet = app.otherElements["ActivityListView"].firstMatch
    sheet.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).press(forDuration: 0.05,
      thenDragTo: sheet.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.95)))
    let dismissed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: app.cells["Save Video"])
    XCTAssertEqual(XCTWaiter.wait(for: [dismissed], timeout: 5), .completed)
    XCTAssertTrue(element("story-share-panel").exists)
    let recovered = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: element("More sharing options"))
    XCTAssertEqual(XCTWaiter.wait(for: [recovered], timeout: 5), .completed)
  }
  func testFailedAudioDoesNotSendSilentStoryAndCanClose() {
    open("qa-broken-audio")
    element("Share to Instagram Stories").tap()
    let error = app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "could not be downloaded")).firstMatch
    XCTAssertTrue(error.waitForExistence(timeout: 50))
    let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: element("Share to Instagram Stories"))
    XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 5), .completed)
    XCTAssertFalse(app.alerts["Add a link to your Story"].exists)
    capture("failed-audio-retry")
    element("Close song sharing").tap()
    let closed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: element("story-share-panel"))
    XCTAssertEqual(XCTWaiter.wait(for: [closed], timeout: 5), .completed)
  }
  func handoff(transparent: Bool = false) {
    element("Share to Instagram Stories").press(forDuration: 0.12)
    let guide = app.alerts["Add a link to your Story"]
    XCTAssertTrue(transparent ? waitForExport(guide) : guide.waitForExistence(timeout: 90))
    app.alerts.buttons["Open Instagram"].press(forDuration: 0.12)
    let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    if app.alerts.buttons["Open"].waitForExistence(timeout: 2) { app.alerts.buttons["Open"].tap() }
    if system.alerts.buttons["Open"].exists { system.alerts.buttons["Open"].tap() }
    XCTAssertTrue(receiver.wait(for: .runningForeground, timeout: 15))
    if receiver.buttons["Allow Paste"].waitForExistence(timeout: 2) { receiver.buttons["Allow Paste"].tap() }
    if system.buttons["Allow Paste"].exists { system.buttons["Allow Paste"].tap() }
    XCTAssertTrue(receiver.staticTexts["Video received"].waitForExistence(timeout: 10))
    XCTAssertTrue(receiver.staticTexts["Video 1080 × 1920, audio 1"].waitForExistence(timeout: 10))
    XCTAssertTrue(receiver.staticTexts["App destination valid"].exists)
    XCTAssertFalse(receiver.staticTexts["Sticker width 1080"].exists, "A static overlay would hide the video")
    if transparent { XCTAssertTrue(receiver.staticTexts["Transparent background preserved"].waitForExistence(timeout: 15)) }
  }
}
