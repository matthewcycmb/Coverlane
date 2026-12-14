import XCTest
import ObjectiveC.runtime

// Uses the real Expo Router app with isolated local account/catalog fixtures.
// AppleLanguages is supplied to iOS; the JavaScript locale hook is not mocked.
final class KoreanLocalizationChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  var korean = false
  lazy var messages: [String: String] = {
    let url = Bundle(for: Self.self).url(forResource: "expected-labels", withExtension: "json")!
    return try! JSONDecoder().decode([String: String].self, from: Data(contentsOf: url))
  }()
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
  override func tearDown() {
    if (testRun?.failureCount ?? 0) > 0 {
      capture("failure")
      let tree = XCTAttachment(string: app.debugDescription); tree.lifetime = .keepAlways; add(tree)
    }
    app.terminate(); super.tearDown()
  }
  func text(_ source: String) -> String { korean ? messages[source] ?? source : source }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func ready(_ e: XCUIElement) {
    XCTAssertTrue(e.waitForExistence(timeout: 15))
    var frame = e.frame, since = Date()
    let settled = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
      let current = e.frame
      if current != frame || !e.isHittable { frame = current; since = Date(); return false }
      return Date().timeIntervalSince(since) >= 0.3
    }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [settled], timeout: 6), .completed)
  }
  func tap(_ source: String) { let button = app.buttons[text(source)]; ready(button); button.tap() }
  func open(_ path: String) { app.open(URL(string: "coverlane:///\(path)")!) }
  func capture(_ name: String) {
    let shot = XCTAttachment(screenshot: app.screenshot()); shot.name = "\(korean ? "ko" : "en")-\(name)"; shot.lifetime = .keepAlways; add(shot)
  }
  func launch(korean: Bool) {
    self.korean = korean
    // English with a Korean region must stay English.
    app.launchArguments = ["-AppleLanguages", korean ? "(ko, en)" : "(en, ko)", "-AppleLocale", korean ? "ko_KR" : "en_KR"]
    app.launch()
    XCTAssertTrue(element("home-screen").waitForExistence(timeout: 60))
    XCTAssertTrue(app.buttons[text("Home")].exists)
    XCTAssertTrue(app.buttons[text("Your Library")].exists)
  }
  func signOut() {
    open("settings")
    XCTAssertTrue(app.staticTexts[text("Settings and privacy")].waitForExistence(timeout: 15))
    let button = app.buttons[text("Sign out")]
    for _ in 0..<6 { if button.isHittable { break }; app.scrollViews.firstMatch.swipeUp() }
    ready(button); button.tap()
    XCTAssertTrue(app.buttons[text("Sign up free")].waitForExistence(timeout: 15))
  }
  func testKoreanDeviceAcrossListeningSettingsAndOnboarding() {
    launch(korean: true)
    XCTAssertFalse(app.buttons["Your Library"].exists)
    capture("home")
    open("(tabs)/(library)/artist/_aaibelll__")
    XCTAssertTrue(app.buttons[text("Open playlist")].waitForExistence(timeout: 15))
    XCTAssertTrue(app.staticTexts[text("Monthly listeners")].exists)
    capture("creator")
    tap("Open playlist")
    XCTAssertTrue(app.buttons[text("Back to creator")].waitForExistence(timeout: 15))
    capture("playlist")
    open("settings")
    XCTAssertTrue(app.staticTexts[text("Settings and privacy")].waitForExistence(timeout: 15))
    capture("settings")
    tap("Choose app theme")
    XCTAssertTrue(element("theme-screen").waitForExistence(timeout: 15))
    XCTAssertTrue(app.staticTexts[text("Pick your look")].exists)
    capture("theme")
    tap("Back")
    signOut()
    capture("welcome")
    XCTAssertFalse(app.buttons["Sign up free"].exists)
    tap("Sign up free")
    XCTAssertTrue(app.staticTexts[text("What’s your email?")].waitForExistence(timeout: 15))
    XCTAssertTrue(app.textFields[text("What’s your email?")].exists)
    capture("email")
    open("onboarding/birthday")
    tap("Select your date of birth")
    XCTAssertTrue(app.staticTexts[text("Date of birth")].waitForExistence(timeout: 10))
    // React Native attaches a ScrollView label to its containing native view.
    let year = element(text("Year")), month = element(text("Month")), day = element(text("Day"))
    XCTAssertLessThan(year.frame.minX, month.frame.minX)
    XCTAssertLessThan(month.frame.minX, day.frame.minX)
    XCTAssertTrue(element("12월").exists)
    capture("birthday")
    tap("Done")
    open("onboarding/artists")
    XCTAssertTrue(element("onboarding-discovery-title").waitForExistence(timeout: 15))
    XCTAssertEqual(element("onboarding-discovery-title").label, text("Choose 3 or more\nartists you like."))
    capture("artists")
    open("onboarding/playlist-name")
    let name = app.textFields[text("Playlist name")]
    XCTAssertTrue(name.waitForExistence(timeout: 15))
    XCTAssertEqual(name.value as? String, text("Playlist 1"))
    capture("playlist-name")
    open("onboarding/app-icon")
    XCTAssertTrue(element("app-icon-screen").waitForExistence(timeout: 15))
    XCTAssertTrue(app.staticTexts[text("Make it yours")].exists)
    capture("app-icon")
  }
  func testEnglishLanguageRemainsEnglishInKoreanRegion() {
    launch(korean: false)
    XCTAssertFalse(app.buttons[messages["Your Library"]!].exists)
    capture("home")
    signOut()
    XCTAssertFalse(app.buttons[messages["Sign up free"]!].exists)
    capture("welcome")
    tap("Sign up free")
    XCTAssertTrue(app.staticTexts["What’s your email?"].waitForExistence(timeout: 15))
    capture("email")
  }
}
