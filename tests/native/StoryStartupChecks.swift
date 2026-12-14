import XCTest
import ObjectiveC.runtime

// Isolated account, a full catalog and local real media. Never posts a Story.
final class StoryStartupChecks: XCTestCase {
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
  override func setUp() { super.setUp(); Self.configureAnimationWait; continueAfterFailure = false; app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"] }
  override func tearDown() { app.terminate(); super.tearDown() }
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func capture(_ name: String) {
    let shot = XCTAttachment(screenshot: app.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot)
    let tree = XCTAttachment(string: app.debugDescription); tree.name = name + "-tree"; tree.lifetime = .keepAlways; add(tree)
  }
  func startSong() {
    app.launch()
    let play = element("Play random song")
    XCTAssertTrue(play.waitForExistence(timeout: 25))
    // UIKit may report a button behind the floating tab-bar hit region as
    // hittable. Bring it into the clear viewport before testing its first tap.
    if !play.isHittable || play.frame.midY > app.frame.height * 0.7 {
      let scroll = element("home-scroll")
      scroll.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.6)).press(forDuration: 0.05, thenDragTo: scroll.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.25)))
    }
    play.tap()
    XCTAssertTrue(element("mini-player").waitForExistence(timeout: 5))
  }
  func testFirstSongMiniPlayerCenter() {
    for cycle in 0..<3 {
      app.terminate(); startSong()
      element("Open now playing").tap()
      XCTAssertTrue(element("Close player").waitForExistence(timeout: 2), "Mini player center missed first tap, cycle \(cycle)")
      capture("mini-player-center-\(cycle)")
    }
  }
  func testMiniPlayerWholeVisibleCardOpens() {
    startSong()
    // The visible card's padding must work just like its title and cover.
    let card = element("mini-player")
    capture("mini-player-before-edge")
    card.coordinate(withNormalizedOffset: CGVector(dx: 0.35, dy: 0.08)).tap()
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 2), "Visible top padding is a dead tap area")
    element("Close player").tap()
    XCTAssertTrue(card.waitForExistence(timeout: 5))
    card.coordinate(withNormalizedOffset: CGVector(dx: 0.35, dy: 0.93)).tap()
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 2), "Visible bottom/progress padding is a dead tap area")
  }
  func testMiniPlayerControlsStaySeparateAndHomeScrolls() {
    startSong()
    element("Pause").tap()
    XCTAssertTrue(element("Play").waitForExistence(timeout: 3))
    XCTAssertFalse(element("Close player").exists, "Pause must not also open the player")
    element("Play").tap()
    XCTAssertTrue(element("Pause").waitForExistence(timeout: 3))
    let scroll = element("home-scroll"), card = element("random-song-card")
    let before = card.frame.minY
    scroll.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.6)).press(forDuration: 0.05, thenDragTo: scroll.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.2)))
    XCTAssertLessThan(card.frame.minY, before - 30)
    app.tabBars.buttons["Your Library"].firstMatch.tap()
    XCTAssertTrue(element("View playlist Evening guitar").waitForExistence(timeout: 5))
    element("Open queue").tap()
    XCTAssertTrue(element("Close player").waitForExistence(timeout: 3))
    XCTAssertTrue(element("Up next").exists)
    XCTAssertLessThan(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play queued song ")).count, 80, "A long queue must render a window of songs, not every row")
    capture("controls-and-scroll-responsive")
  }
  func testProfileAndSongStoryExports() {
    app.launch()
    app.open(URL(string: "coverlane:///share-profile?username=lemon__min")!)
    XCTAssertTrue(element("story-profile-sticker").waitForExistence(timeout: 15))
    XCTAssertTrue(app.staticTexts["@lemon__min"].firstMatch.exists)
    XCTAssertTrue(app.staticTexts["48.1K"].firstMatch.exists)
    element("Expand story preview").tap()
    capture("creator-story-expanded")
    element("Collapse story preview").tap()
    element("Copy profile link").tap()
    XCTAssertTrue(element("Profile link copied").waitForExistence(timeout: 3))
    receiveStory("creator-story")
    element("Close profile sharing").tap()
    let dismissed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: element("story-share-panel"))
    XCTAssertEqual(XCTWaiter.wait(for: [dismissed], timeout: 5), .completed)
    app.open(URL(string: "coverlane:///share-song?username=lemon__min&trackId=DScVqiFEkBW")!)
    XCTAssertTrue(element("story-song-sticker").waitForExistence(timeout: 10))
    element("Copy song link").tap()
    XCTAssertTrue(element("Song link copied").waitForExistence(timeout: 3))
    receiveStory("song-story")
    element("Close song sharing").tap()
  }
  func receiveStory(_ name: String) {
    element("Share to Instagram Stories").tap()
    XCTAssertTrue(app.alerts["Add a link to your Story"].waitForExistence(timeout: 15))
    app.alerts.buttons["Open Instagram"].tap()
    let receiver = XCUIApplication(bundleIdentifier: "com.coverlane.stories-receiver")
    let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    if app.alerts.buttons["Open"].waitForExistence(timeout: 3) { app.alerts.buttons["Open"].tap() }
    else if system.alerts.buttons["Open"].exists { system.alerts.buttons["Open"].tap() }
    XCTAssertTrue(receiver.wait(for: .runningForeground, timeout: 15))
    if receiver.buttons["Allow Paste"].waitForExistence(timeout: 2) { receiver.buttons["Allow Paste"].tap() }
    if system.buttons["Allow Paste"].exists { system.buttons["Allow Paste"].tap() }
    XCTAssertTrue(receiver.staticTexts["App destination valid"].waitForExistence(timeout: 10))
    XCTAssertTrue(receiver.staticTexts["Background 1080 × 1920"].exists)
    XCTAssertTrue(receiver.staticTexts["Sticker width 1080"].exists)
    let screenshot = XCTAttachment(screenshot: receiver.screenshot()); screenshot.name = name; screenshot.lifetime = .keepAlways; add(screenshot)
    app.activate()
    XCTAssertTrue(element("story-share-panel").waitForExistence(timeout: 5))
  }
}
