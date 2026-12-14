import XCTest
import ObjectiveC.runtime

// Isolated account and local media; the receiver cannot publish Instagram posts.
final class StoryLinkRefreshChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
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
  override func tearDown() { app.terminate(); super.tearDown() }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func capture(_ name: String) {
    let shot = XCTAttachment(screenshot: app.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot)
    let tree = XCTAttachment(string: app.debugDescription); tree.name = name + "-tree"; tree.lifetime = .keepAlways; add(tree)
  }
  func testRefreshLoadsChangesSurfacesErrorsAndRetries() {
    app.launch(); app.open(URL(string: "coverlane:///creator-studio")!)
    XCTAssertTrue(element("Refresh status").waitForExistence(timeout: 20))
    XCTAssertTrue(app.staticTexts["No songs in this section."].exists)
    element("Refresh status").tap()
    let loading = element("Refreshing…")
    XCTAssertTrue(loading.waitForExistence(timeout: 3)); XCTAssertFalse(loading.isEnabled)
    XCTAssertTrue(element("Preview Newly synced song").waitForExistence(timeout: 5))
    XCTAssertTrue(app.staticTexts["Song status is up to date."].exists)
    capture("refresh-loaded-new-status")
    element("Refresh status").tap()
    XCTAssertTrue(app.staticTexts["Network unavailable. Please try again."].waitForExistence(timeout: 5))
    XCTAssertTrue(element("Preview Newly synced song").exists)
    XCTAssertFalse(app.staticTexts["Song status is up to date."].exists)
    capture("refresh-visible-error")
    element("Refresh status").tap()
    XCTAssertTrue(app.staticTexts["Song status is up to date."].waitForExistence(timeout: 5))
    XCTAssertFalse(app.staticTexts["Network unavailable. Please try again."].exists)
    capture("refresh-retry-succeeded")
  }
  func testProfileBackdropAndLinkGuide() {
    app.launch(); app.open(URL(string: "coverlane:///share-profile?username=__.nove")!)
    XCTAssertTrue(element("story-profile-sticker").waitForExistence(timeout: 15))
    element("Expand story preview").tap(); capture("nove-profile-background")
    element("Collapse story preview").tap()
    checkGuideAndHandoff("profile", panel: "story-share-panel", cancelFirst: true)
  }
  func testSongLinkGuide() {
    app.launch(); app.open(URL(string: "coverlane:///share-song?username=__.nove&trackId=DdRHym0yydF")!)
    XCTAssertTrue(element("story-song-sticker").waitForExistence(timeout: 15))
    checkGuideAndHandoff("song", panel: "story-share-panel")
  }
  func testPlaylistLinkGuide() {
    app.launch(); app.open(URL(string: "coverlane:///share-playlist?username=__.nove")!)
    XCTAssertTrue(element("playlist-share-panel").waitForExistence(timeout: 15))
    checkGuideAndHandoff("playlist", panel: "playlist-share-panel")
  }
  func checkGuideAndHandoff(_ name: String, panel: String, cancelFirst: Bool = false) {
    element("Share to Instagram Stories").tap()
    XCTAssertTrue(app.alerts["Add a link to your Story"].waitForExistence(timeout: 15))
    if cancelFirst {
      app.alerts.buttons["Cancel"].tap()
      XCTAssertTrue(element(panel).exists)
      let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: element("Share to Instagram Stories"))
      XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 5), .completed)
      element("Share to Instagram Stories").tap()
      XCTAssertTrue(app.alerts["Add a link to your Story"].waitForExistence(timeout: 15))
    }
    capture(name + "-link-instructions")
    app.alerts.buttons["Open Instagram"].tap()
    let receiver = XCUIApplication(bundleIdentifier: "com.coverlane.stories-receiver")
    let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    if app.alerts.buttons["Open"].waitForExistence(timeout: 2) { app.alerts.buttons["Open"].tap() }
    if system.alerts.buttons["Open"].exists { system.alerts.buttons["Open"].tap() }
    XCTAssertTrue(receiver.wait(for: .runningForeground, timeout: 15))
    if receiver.buttons["Allow Paste"].waitForExistence(timeout: 2) { receiver.buttons["Allow Paste"].tap() }
    if system.buttons["Allow Paste"].exists { system.buttons["Allow Paste"].tap() }
    XCTAssertTrue(receiver.staticTexts["App destination valid"].waitForExistence(timeout: 10))
    XCTAssertTrue(receiver.staticTexts["Background 1080 × 1920"].exists)
    XCTAssertTrue(receiver.staticTexts["Sticker width 1080"].exists)
    app.activate(); XCTAssertTrue(element(panel).waitForExistence(timeout: 5))
  }
}
