import XCTest

// Uses only the isolated ProfileFixture account/API and image-picker fixtures.
// The profile components, gestures, JPEG capture and file storage are real.
final class SongifyChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.profilecheck")
  func element(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  override func setUp() { super.setUp(); continueAfterFailure = false; app.launch(); XCTAssertTrue(app.buttons["Use alice"].waitForExistence(timeout: 20)) }
  override func tearDown() { app.terminate(); super.tearDown() }
  func tap(_ id: String) {
    let e = element(id); XCTAssertTrue(e.waitForExistence(timeout: 6), id)
    for _ in 0..<5 {
      if e.isHittable { break }
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.7)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)))
    }
    XCTAssertTrue(e.isHittable, id); e.tap()
  }
  func shot(_ name: String) { let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
  func closeMenu() { app.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.4)).tap(); XCTAssertTrue(app.buttons["Use alice"].waitForExistence(timeout: 4)) }
  func testCreatorIdentityFollowsSelectedAccount() {
    for (account, name, handle) in [("alice", "Alice Artist", "@alice"), ("bob", "Bob Artist", "@bob"), ("listener", "Matthew", "")] {
      tap("Use \(account)"); tap("Open profile menu")
      let profile = app.buttons["View profile"]
      XCTAssertTrue(profile.waitForExistence(timeout: 4))
      XCTAssertEqual(profile.value as? String, handle.isEmpty ? name : "\(name), \(handle)")
      XCTAssertEqual(app.buttons["Open profile menu"].value as? String, name)
      shot("profile-menu-\(account)"); closeMenu()
    }
  }
  func testCreatorAndListenerBannerCropSaveAndCancel() {
    tap("Use alice"); tap("Edit active profile"); tap("Choose banner photo")
    XCTAssertTrue(app.staticTexts["Crop banner"].waitForExistence(timeout: 5))
    XCTAssertTrue(app.buttons["Use this crop"].isEnabled)
    let frame = element("banner-crop-gesture")
    XCTAssertTrue(frame.exists)
    shot("crop-before")
    frame.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).press(forDuration: 0.1, thenDragTo: frame.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.96)))
    shot("crop-positioned")
    tap("Use this crop"); tap("Save profile")
    XCTAssertTrue(app.staticTexts["Saved image: 1200 x 744"].waitForExistence(timeout: 5))
    shot("creator-banner-saved")
    tap("Edit active profile"); tap("Adjust banner crop"); tap("Cancel banner crop"); tap("Cancel profile edits")
    XCTAssertTrue(app.staticTexts["Saved image: 1200 x 744"].waitForExistence(timeout: 5))
    tap("Use listener"); tap("Edit active profile"); tap("Choose banner photo")
    XCTAssertTrue(app.staticTexts["Crop banner"].waitForExistence(timeout: 5))
    let slider = element("Banner zoom")
    XCTAssertTrue(slider.exists)
    slider.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.5)).press(forDuration: 0.1, thenDragTo: slider.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)))
    let photo = element("banner-crop-frame").descendants(matching: .image).firstMatch
    let zoomedWidth = photo.frame.width
    XCTAssertGreaterThan(zoomedWidth, 500)
    shot("crop-zoomed")
    element("banner-crop-gesture").pinch(withScale: 1.3, velocity: 1)
    XCTAssertGreaterThan(photo.frame.width, zoomedWidth)
    shot("crop-pinched")
    tap("Reset crop"); XCTAssertEqual(photo.frame.width, frame.frame.width, accuracy: 1); shot("crop-reset")
    tap("Use this crop"); tap("Save profile")
    XCTAssertTrue(element("saved-banner").waitForExistence(timeout: 5))
    XCTAssertTrue(element("saved-image-info").label.hasPrefix("Saved image: 1200 x"))
    shot("listener-banner-saved")
    tap("Edit active profile"); tap("Choose banner photo"); tap("Cancel banner crop"); tap("Cancel profile edits")
    XCTAssertTrue(element("saved-banner").exists)
  }
}
