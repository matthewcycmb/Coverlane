import XCTest

// Simulator fixture delays access and profile requests independently. These checks
// use the real provider, persisted account choice, routing and profile screens.
final class CreatorRefinementChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  override func setUp() { super.setUp(); continueAfterFailure = false; app.launch() }
  override func tearDown() { app.terminate(); super.tearDown() }
  func target(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func open(_ route: String) { app.open(URL(string: "coverlane:///\(route)")!) }
  func screenshot(_ name: String) { let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
  func tap(_ id: String) {
    let e = target(id)
    XCTAssertTrue(e.waitForExistence(timeout: 15))
    for _ in 0..<5 {
      if e.isHittable { break }
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.48))
        .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2)))
    }
    XCTAssertTrue(e.isHittable); e.tap()
  }
  func testColdStartNeverShowsListenerWhileRestoringCreator() {
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 25))
    open("(tabs)/(profile)/profile")
    screenshot("profile-while-restoring")
    XCTAssertFalse(target("own-profile").exists, "Saved creator account must never render the personal profile while restoring")
    XCTAssertTrue(target("Manage my songs").waitForExistence(timeout: 20))
    XCTAssertFalse(target("own-profile").exists)
    XCTAssertFalse(target("Recent listening").exists, "Creator profile no longer includes listening history")
    screenshot("restored-creator-profile")
    XCUIDevice.shared.press(.home)
    app.activate()
    XCTAssertTrue(target("Manage my songs").waitForExistence(timeout: 5))
    XCTAssertFalse(target("own-profile").exists, "Foreground refresh must retain the creator profile")
    app.terminate(); app.launch()
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 25))
    open("(tabs)/(profile)/profile")
    XCTAssertFalse(target("own-profile").exists, "Relaunch must remember creator mode")
    XCTAssertTrue(target("Manage my songs").waitForExistence(timeout: 20))
  }
  func testPublishedSortingAndCreatorHistoryRemoval() {
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 25))
    open("(tabs)/(profile)/profile")
    XCTAssertTrue(target("Manage my songs").waitForExistence(timeout: 20))
    XCTAssertFalse(target("Recent listening").exists)
    tap("Manage my songs"); tap("Show published songs")
    func order(_ titles: [String]) {
      let rows = titles.map { target("Preview \($0) song") }
      for row in rows { XCTAssertTrue(row.exists) }
      XCTAssertLessThan(rows[0].frame.minY, rows[1].frame.minY)
      XCTAssertLessThan(rows[1].frame.minY, rows[2].frame.minY)
    }
    order(["Newest", "Middle", "Oldest"])
    tap("Sort songs by oldest"); order(["Oldest", "Middle", "Newest"])
    tap("Sort songs by most liked"); order(["Middle", "Newest", "Oldest"])
    screenshot("published-most-liked")
    tap("Sort songs by newest"); order(["Newest", "Middle", "Oldest"])
    screenshot("published-newest")
    tap("Show hidden songs")
    XCTAssertFalse(target("Sort songs by newest").exists)
    tap("Show published songs"); order(["Newest", "Middle", "Oldest"])
  }
}
