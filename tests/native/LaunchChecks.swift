import XCTest
import ObjectiveC.runtime

// Install the production bundle under an isolated development identity first.
// Never replace or seed the user's real TestFlight data for this check.
final class LaunchChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.launchcheck")
  private static let animations: Void = {
    guard let cls = NSClassFromString("XCUIApplicationProcess"),
      let method = class_getInstanceMethod(cls, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) else { return }
    let selector = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    typealias Call = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(method), to: Call.self)
    let replacement: @convention(block) (AnyObject, Bool, Bool) -> Void = { object, _, preEvent in original(object, selector, false, preEvent) }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
  }()
  override func setUp() {
    super.setUp()
    Self.animations
    continueAfterFailure = false
    app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
  }
  override func tearDown() { app.terminate(); super.tearDown() }

  func testColdLaunchesReachInteractiveApp() {
    for cycle in 1...3 {
      app.terminate()
      app.launch()
      let home = app.descendants(matching: .any).matching(identifier: "home-screen").firstMatch
      XCTAssertTrue(home.waitForExistence(timeout: 25), "Cold launch \(cycle) did not reach the signed-in home")
      XCTAssertEqual(app.state, .runningForeground)
      let screenshot = XCTAttachment(screenshot: app.screenshot())
      screenshot.name = "cold-launch-\(cycle)"; screenshot.lifetime = .keepAlways; add(screenshot)
      app.buttons["Show Covers on Home"].tap()
      XCTAssertTrue(app.buttons["Show Covers on Home"].isSelected)
      app.buttons["Show All on Home"].tap()
    }
  }

  func testFreshWelcomeLayoutAndNavigation() {
    let fresh = XCUIApplication(bundleIdentifier: "com.coverlane.launchfresh")
    fresh.launchArguments = app.launchArguments; fresh.launch(); defer { fresh.terminate() }
    XCTAssertTrue(fresh.buttons["Sign up free"].waitForExistence(timeout: 25))
    XCTAssertFalse(fresh.staticTexts["Open shared music"].exists)
    let google = fresh.buttons["Continue with Google"], apple = fresh.buttons["Continue with Apple"]
    XCTAssertTrue(google.exists && apple.exists)
    XCTAssertEqual(google.frame.width, apple.frame.width, accuracy: 1)
    XCTAssertEqual(google.frame.height, apple.frame.height, accuracy: 1)
    let logo = fresh.descendants(matching: .any).matching(identifier: "app-logo").firstMatch
    XCTAssertEqual(logo.frame.width, 120, accuracy: 1)
    let shot = XCTAttachment(screenshot: fresh.screenshot()); shot.name = "new-welcome"; shot.lifetime = .keepAlways; add(shot)
    fresh.buttons["Sign up free"].tap()
    XCTAssertTrue(fresh.textFields.firstMatch.waitForExistence(timeout: 5))
    fresh.buttons["Back"].tap()
    XCTAssertTrue(fresh.buttons["Log in"].waitForExistence(timeout: 5))
  }

  func testPreparedStoriesShareWithoutReencoding() {
    app.launch()
    XCTAssertTrue(app.buttons["Show All on Home"].waitForExistence(timeout: 25))
    app.open(URL(string: "coverlane-launchcheck:///share-song?username=j3ss_1c4a&trackId=C-6EnXXyyPP")!)
    let stories = app.buttons["Share to Instagram Stories"]
    XCTAssertTrue(stories.waitForExistence(timeout: 15))
    // Capture the actual 15-second video in the supplied recording. The user
    // can still copy links while preparation runs behind the preview.
    app.buttons["Copy song link"].tap()
    XCTAssertTrue(app.buttons["Song link copied"].waitForExistence(timeout: 2))
    RunLoop.current.run(until: Date().addingTimeInterval(15))
    for cycle in 1...2 {
      let start = Date(); stories.tap()
      let prompt = app.alerts["Add a link to your Story"]
      XCTAssertTrue(prompt.waitForExistence(timeout: 5))
      let seconds = Date().timeIntervalSince(start)
      print("STORY_PREPARED_SHARE_\(cycle)_SECONDS=\(seconds)")
      XCTAssertLessThan(seconds, 5)
      let shot = XCTAttachment(screenshot: app.screenshot()); shot.name = "prepared-story-\(cycle)"; shot.lifetime = .keepAlways; add(shot)
      prompt.buttons["Cancel"].tap()
      XCTAssertTrue(prompt.waitForNonExistence(timeout: 3))
      // Looping Reel playback disables XCTest's animation-idle wait. Allow the
      // finite UIKit dismissal to finish before synthesizing another tap.
      RunLoop.current.run(until: Date().addingTimeInterval(0.6))
    }
    app.buttons["Close song sharing"].tap()
  }
}
