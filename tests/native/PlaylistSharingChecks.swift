import XCTest
import ObjectiveC.runtime

final class PlaylistSharingChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  // Keep the app's real animations enabled. XCTest's global animation-idle
  // notification stalls on the transparent RN modal, even though it is tappable.
  // Still wait for the event loop; each test explicitly waits for its UI state.
  private static let configureAnimationWait: Void = {
    guard let process = NSClassFromString("XCUIApplicationProcess") else { return }
    let current = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    if let method = class_getInstanceMethod(process, current) {
      typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
      let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
      let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { object, _, preEvent in original(object, current, false, preEvent) }
      method_setImplementation(method, imp_implementationWithBlock(replacement))
    } else {
      let legacy = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:")
      if let method = class_getInstanceMethod(process, legacy) {
        typealias Call = @convention(c) (AnyObject, Selector, Bool) -> Void
        let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
        let replacement: @convention(block) (AnyObject, Bool) -> Void = { object, _ in original(object, legacy, false) }
        method_setImplementation(method, imp_implementationWithBlock(replacement))
      }
    }
  }()
  override func setUp() { super.setUp(); Self.configureAnimationWait }
  func element(_ name: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: name).firstMatch }
  func tap(_ name: String) {
    let target = element(name)
    XCTAssertTrue(target.waitForExistence(timeout: 20), "Missing \(name)")
    XCTAssertTrue(target.isHittable, "Not hittable: \(name)")
    target.tap()
  }
  func capture(_ name: String) {
    let image = XCTAttachment(screenshot: app.screenshot()); image.name = name; image.lifetime = .keepAlways; add(image)
  }
  func openCreator() {
    app.launch()
    app.open(URL(string: "coverlane:///playlist/_aaibelll__")!)
    tap("Playlist options")
    tap("Share playlist")
    XCTAssertTrue(element("playlist-share-panel").waitForExistence(timeout: 15))
  }
  func testCreatorCardsAndMissingInstagram() {
    continueAfterFailure = false
    openCreator()
    capture("playlist-track-list")
    tap("Copy playlist link")
    XCTAssertTrue(app.buttons["Playlist link copied"].waitForExistence(timeout: 5))
    let carousel = element("playlist-card-carousel")
    carousel.swipeLeft(velocity: .slow)
    let cover = app.buttons["Preview cover card"]
    let selected = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in cover.isSelected }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [selected], timeout: 5), .completed)
    tap("Gradient playlist background")
    capture("playlist-cover-gradient")
    tap("Dark playlist background")
    tap("Expand playlist preview")
    capture("playlist-expanded")
    tap("Collapse playlist preview")
    tap("Share to Instagram Stories")
    let unavailable = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Install Instagram")).firstMatch
    XCTAssertTrue(unavailable.waitForExistence(timeout: 15))
    capture("instagram-not-installed")
    let handle = element("playlist-share-handle")
    let start = handle.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: 0, dy: 170)))
    XCTAssertTrue(app.buttons["Playlist options"].waitForExistence(timeout: 8))
    XCTAssertFalse(element("playlist-share-panel").exists)
  }
  func testPersonalPlaylistAndSystemSheet() {
    continueAfterFailure = false
    app.launch()
    app.open(URL(string: "coverlane:///collection/00000000-0000-4000-8000-000000000099")!)
    tap("Share playlist")
    XCTAssertTrue(element("playlist-share-panel").waitForExistence(timeout: 15))
    capture("personal-playlist-share")
    tap("Copy playlist link")
    XCTAssertTrue(app.buttons["Playlist link copied"].waitForExistence(timeout: 5))
    element("playlist-share-destinations").swipeLeft()
    tap("More sharing options")
    // iOS 26 exposes share actions as cells rather than buttons.
    let save = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Save Image")).firstMatch
    XCTAssertTrue(save.waitForExistence(timeout: 15), app.debugDescription)
    capture("native-image-share-sheet")
    let close = app.buttons["Close"]
    if close.exists { close.tap() }
    else {
      // Start on the native sheet header, not the app's preview behind it.
      let sheet = element("ActivityListView")
      let start = sheet.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12))
      start.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)))
    }
    let dismissed = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in !save.exists }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [dismissed], timeout: 8), .completed)
    XCTAssertTrue(element("playlist-share-panel").waitForExistence(timeout: 8))
    tap("Close playlist sharing")
    XCTAssertTrue(app.buttons["Personal playlist options"].waitForExistence(timeout: 8))
  }
  func testCuratedPlaylist() {
    continueAfterFailure = false
    app.launch()
    app.open(URL(string: "coverlane:///creator-playlist/_aaibelll__/qa-curated")!)
    tap("Playlist options"); tap("Share playlist")
    XCTAssertTrue(element("playlist-share-panel").waitForExistence(timeout: 15))
    tap("Copy playlist link")
    XCTAssertTrue(app.buttons["Playlist link copied"].waitForExistence(timeout: 5))
    capture("curated-playlist-card")
    tap("Close playlist sharing")
    XCTAssertTrue(app.buttons["Playlist options"].waitForExistence(timeout: 8))
  }
  // Run separately after installing the isolated Stories receiver. It handles
  // the real URL scheme/pasteboard contract, not Instagram's private UI.
  func testNativeStoriesHandoff() {
    continueAfterFailure = false
    openCreator()
    receiveStory("native-stories-track-list")
    tap("Close playlist sharing")
    XCTAssertTrue(app.buttons["Playlist options"].waitForExistence(timeout: 8))
  }
  func testNativeCoverStoriesHandoff() {
    continueAfterFailure = false
    openCreator()
    element("playlist-card-carousel").swipeLeft(velocity: .slow)
    tap("Gradient playlist background")
    receiveStory("native-stories-cover")
    tap("Close playlist sharing")
    XCTAssertTrue(app.buttons["Playlist options"].waitForExistence(timeout: 8))
  }
  private func receiveStory(_ name: String) {
    tap("Share to Instagram Stories")
    XCTAssertTrue(app.alerts["Add a link to your Story"].waitForExistence(timeout: 15))
    app.alerts.buttons["Open Instagram"].tap()
    let receiver = XCUIApplication(bundleIdentifier: "com.coverlane.stories-receiver")
    let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    // iOS asks before the first URL-scheme handoff to another application.
    let open = app.alerts.buttons["Open"]
    if open.waitForExistence(timeout: 5) { open.tap() }
    else if system.alerts.buttons["Open"].exists { system.alerts.buttons["Open"].tap() }
    XCTAssertTrue(receiver.wait(for: .runningForeground, timeout: 15))
    // iOS can ask for permission on the first cross-app pasteboard read.
    let paste = receiver.buttons["Allow Paste"]
    if paste.waitForExistence(timeout: 3) { paste.tap() }
    let systemPaste = system.buttons["Allow Paste"]
    if systemPaste.exists { systemPaste.tap() }
    XCTAssertTrue(receiver.staticTexts["Story received"].waitForExistence(timeout: 15))
    XCTAssertTrue(receiver.staticTexts["Background 1080 × 1920"].exists)
    XCTAssertTrue(receiver.staticTexts["Sticker width 1080"].exists)
    XCTAssertTrue(receiver.staticTexts["Playlist link valid"].exists)
    let screenshot = XCTAttachment(screenshot: receiver.screenshot()); screenshot.name = name; screenshot.lifetime = .keepAlways; add(screenshot)
    app.activate()
    XCTAssertTrue(element("playlist-share-panel").waitForExistence(timeout: 8))
  }
}
