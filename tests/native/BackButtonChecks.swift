import XCTest
import ObjectiveC.runtime

// Runs against the isolated simulator fixture in .data/dec6-back-buttons.
// Coordinate taps deliberately cover the margin around the visible back arrow.
final class BackButtonChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  private static let configureAnimationWait: Void = {
    guard let process = NSClassFromString("XCUIApplicationProcess"),
      let method = class_getInstanceMethod(process, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) else { return }
    let selector = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
    let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { object, _, preEvent in original(object, selector, false, preEvent) }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
  }()
  override func setUp() { super.setUp(); Self.configureAnimationWait; continueAfterFailure = false; app.launch() }
  override func tearDown() {
    if (testRun?.failureCount ?? 0) > 0 {
      let image = XCTAttachment(screenshot: app.screenshot()); image.lifetime = .keepAlways; add(image)
      let tree = XCTAttachment(string: app.debugDescription); tree.lifetime = .keepAlways; add(tree)
    }
    app.terminate(); super.tearDown()
  }
  func target(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func readyToTap(_ e: XCUIElement) {
    // Animation-idle waiting is disabled for continuous playback, so wait for
    // the specific control to settle instead of tapping a moving transition.
    var frame = e.frame
    var stableSince = Date()
    let stable = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
      let current = e.frame
      if current != frame || !e.isHittable { frame = current; stableSince = Date(); return false }
      return Date().timeIntervalSince(stableSince) >= 0.25
    }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [stable], timeout: 5), .completed)
  }
  func tap(_ id: String) {
    let e = target(id); XCTAssertTrue(e.waitForExistence(timeout: 15)); readyToTap(e); e.tap()
  }
  func open(_ route: String) {
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 60))
    app.open(URL(string: "coverlane:///\(route)")!)
  }
  func tapBackMargin(_ id: String, right: Bool = false) {
    let button = app.buttons[id]; XCTAssertTrue(button.waitForExistence(timeout: 10)); readyToTap(button)
    button.coordinate(withNormalizedOffset: .zero)
      .withOffset(CGVector(dx: right ? button.frame.width + 6 : -6, dy: button.frame.height / 2)).tap()
  }
  func testPlaylistBackAcceptsNearEdgeSingleTaps() {
    open("(tabs)/(library)/artist/_aaibelll__")
    for right in [false, true] {
      tap("Open playlist")
      tapBackMargin("Back to creator", right: right)
      XCTAssertTrue(app.buttons["Open playlist"].waitForExistence(timeout: 3), "A single near-edge Back tap must return to the creator")
    }
    tapBackMargin("Back to library")
    XCTAssertFalse(app.buttons["Open playlist"].exists, "Creator Back must also accept a near-edge tap")
  }
  func testSettingsAndCustomBackButtons() {
    open("settings")
    tap("Choose app theme")
    XCTAssertTrue(target("theme-screen").waitForExistence(timeout: 10))
    tapBackMargin("Back", right: true)
    XCTAssertTrue(app.staticTexts["Settings and privacy"].waitForExistence(timeout: 3))
    tap("Choose app icon")
    XCTAssertTrue(target("app-icon-screen").waitForExistence(timeout: 10))
    tapBackMargin("Back", right: true)
    XCTAssertTrue(app.staticTexts["Settings and privacy"].waitForExistence(timeout: 3))
    tapBackMargin("Back")
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 3))
  }
  func testCreatorManagementAndMixHeaders() {
    for (route, label) in [
      ("creator-accounts", "Back from creator accounts"),
      ("creator-studio", "Back from creator studio"),
      ("creator-playlists", "Back from creator playlists"),
      ("creator-permissions", "Back from creator permissions"),
      ("creator-access", "Back from creator access"),
      ("(tabs)/(home)/mix/unavailable", "Back from mix")
    ] {
      open(route)
      tapBackMargin(label)
      XCTAssertTrue(target("home-screen").waitForExistence(timeout: 3), "\(route) must accept a single Back tap near the left edge")
    }
  }
  func testBackWhilePlayingAndCancelledDrag() {
    open("(tabs)/(library)/collection/00000000-0000-4000-8000-000000000099")
    let song = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play saved song ")).firstMatch
    XCTAssertTrue(song.waitForExistence(timeout: 15)); readyToTap(song); song.tap()
    XCTAssertTrue(app.buttons["Pause"].waitForExistence(timeout: 10))
    let back = app.buttons["Back from playlist"]
    // A drag that starts on the button must not navigate away.
    let start = back.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: 130, dy: 80)))
    XCTAssertTrue(target("collection-name").exists)
    tapBackMargin("Back from playlist")
    XCTAssertFalse(target("collection-name").exists)
    XCTAssertTrue(app.buttons["Pause"].exists, "Back must preserve playback")
  }
}
