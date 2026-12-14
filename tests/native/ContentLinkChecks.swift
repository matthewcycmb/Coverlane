import XCTest
import UIKit
import ObjectiveC.runtime

// Uses an isolated simulator account/backend; never changes a real account.
final class ContentLinkChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  let token = "b8427b3c-1e52-4a30-af3c-01b97a1c6806"
  private static let configureAnimationWait: Void = {
    guard let process = NSClassFromString("XCUIApplicationProcess"), let method = class_getInstanceMethod(process, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) else { return }
    let selector = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
    let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { object, _, preEvent in original(object, selector, false, preEvent) }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
  }()
  override func setUp() { super.setUp(); Self.configureAnimationWait; continueAfterFailure = false; app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"] }
  override func tearDown() { app.terminate(); mode("complete", reset: UUID().uuidString); super.tearDown() }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func mode(_ value: String, reset: String) {
    app.terminate()
    let done = expectation(description: "Configure isolated fixture")
    URLSession.shared.dataTask(with: URL(string: "http://127.0.0.1:8796/qa/mode?mode=\(value)&reset=\(reset)")!) { _, response, error in
      XCTAssertNil(error); XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200); done.fulfill()
    }.resume()
    wait(for: [done], timeout: 5)
  }
  func open(_ path: String) {
    // Exercise the same legacy-compatible URL used by the website and Stories.
    app.open(URL(string: "coverlane://" + path)!)
  }
  func capture(_ name: String) {
    let shot = XCTAttachment(screenshot: app.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot)
    let tree = XCTAttachment(string: app.debugDescription); tree.name = name + "-tree"; tree.lifetime = .keepAlways; add(tree)
  }
  func paste() {
    let control = element("paste-shared-music")
    let ready = control.waitForExistence(timeout: 20)
    capture(ready ? "first-launch-paste-confirmation" : "missing-paste-confirmation")
    XCTAssertTrue(ready)
    control.tap()
  }
  func testInstalledColdAndWarmContentDestinations() {
    mode("complete", reset: UUID().uuidString)
    open("/artist/lemon__min/")
    XCTAssertTrue(element("creator-playlist").waitForExistence(timeout: 25))
    XCTAssertTrue(app.staticTexts["Lemon’s playlist"].firstMatch.exists)
    open("/artist/lemon__min/?playlist=highlights")
    XCTAssertTrue(app.staticTexts["Lemon highlights"].firstMatch.waitForExistence(timeout: 8))
    open("/playlist/artist/lemon__min")
    XCTAssertTrue(app.staticTexts["Best of 레몬민"].firstMatch.waitForExistence(timeout: 8))
    open("/artist/lemon__min/?track=DQ_hR1PkUFX")
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 10))
    XCTAssertTrue(app.staticTexts["사랑 이야기💛📔"].firstMatch.exists)
    capture("exact-shared-song")
    element("Close player").tap()
    open("/artist/lemon__min/?track=removed-song")
    XCTAssertTrue(app.staticTexts["This shared song is no longer available. You can still explore this creator’s playlist."].waitForExistence(timeout: 8))
    XCTAssertFalse(element("Close player").exists)
    open("/artist/lemon__min/?track=DQ_hR1PkUFX")
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 8), "A second tap on the same song must open it again")
  }
  func testSharedListenerPlaylistAndRevokedLink() {
    mode("complete", reset: UUID().uuidString); app.launch()
    open("/shared/" + token)
    XCTAssertTrue(app.staticTexts["Shared favorites"].waitForExistence(timeout: 15))
    XCTAssertTrue(element("shared-playlist").exists)
    element("Play").tap()
    XCTAssertTrue(element("Pause").waitForExistence(timeout: 5))
    open("/shared/00000000-0000-4000-8000-000000000000")
    XCTAssertTrue(app.staticTexts["This playlist is no longer shared."].waitForExistence(timeout: 8))
    capture("revoked-playlist")
  }
  func testExplicitPasteOpensTheExactSongAndDismissesTheSheet() {
    mode("paste", reset: UUID().uuidString)
    UIPasteboard.general.string = "https://coverlane.app/artist/lemon__min/?track=DQ_hR1PkUFX"
    app.launch(); paste()
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 12))
    XCTAssertTrue(app.staticTexts["사랑 이야기💛📔"].firstMatch.exists)
    XCTAssertFalse(element("paste-shared-music").exists)
    element("Close player").tap()
    XCTAssertTrue(element("creator-playlist").waitForExistence(timeout: 5))
    element("Open now playing").tap()
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 3), "The dismissed paste sheet must not block touches")
  }
  func testSharedSongSurvivesFirstLaunchSignInAndProcessRestart() {
    let reset = UUID().uuidString
    mode("fresh", reset: reset)
    UIPasteboard.general.string = "https://coverlane.app/artist/lemon__min/?track=DQ_hR1PkUFX"
    app.launch(); paste()
    let saved = app.staticTexts["Your shared music is saved. Finish setting up your account to open it."]
    XCTAssertTrue(saved.waitForExistence(timeout: 12))
    XCTAssertFalse(element("Close player").exists)
    app.terminate(); app.launch()
    XCTAssertTrue(saved.waitForExistence(timeout: 12), "Restart must preserve the pending song without bypassing sign-in")
    capture("saved-before-sign-in")
    // The same persisted intent resumes when the isolated auth fixture reports
    // a completed account on the next launch. No real sign-up is performed.
    mode("complete", reset: reset); app.launch()
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 15))
    XCTAssertTrue(app.staticTexts["사랑 이야기💛📔"].firstMatch.exists)
    capture("resumed-after-sign-in")
  }
}
