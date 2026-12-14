import XCTest

// Runs against a simulator-only account/service fixture. Never uses a live JWT.
final class CreatorAccessChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.coverlane.playlistsharing.qa")
  override func setUp() { super.setUp(); continueAfterFailure = false; app.launch() }
  override func tearDown() { app.terminate(); super.tearDown() }
  func target(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func tap(_ id: String) {
    let e = target(id)
    _ = e.waitForExistence(timeout: 3)
    for _ in 0..<5 {
      if e.exists && e.isHittable { break }
      // Start above the software keyboard, inside the visible scroll view.
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.48))
        .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2)))
    }
    XCTAssertTrue(e.exists && e.isHittable, "Not hittable: \(id)"); e.tap()
  }
  func open(_ route: String) { app.open(URL(string: "coverlane:///\(route)")!) }
  func screenshot(_ name: String) { let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
  func testSwitchCreatorEditAndReturnToListener() {
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 25))
    open("creator-accounts")
    tap("Manage creator Christian QA")
    tap("Edit profile")
    let name = target("Profile name")
    XCTAssertTrue(name.waitForExistence(timeout: 8)); name.tap()
    name.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: "Christian QA".count))
    name.typeText("Christian edited")
    tap("Save profile")
    XCTAssertTrue(target("Christian edited").waitForExistence(timeout: 10))
    screenshot("assigned-creator-edited")
    open("creator-accounts"); tap("Manage creator Second QA")
    XCTAssertTrue(target("Second QA").waitForExistence(timeout: 10))
    tap("Edit profile")
    XCTAssertTrue(target("Profile name").waitForExistence(timeout: 8))
    XCTAssertEqual(target("Profile name").value as? String, "Second QA", "Switching must load the selected creator's data")
    tap("Cancel profile edits")
    open("creator-accounts"); tap("Use my listener profile")
    XCTAssertTrue(target("own-profile").waitForExistence(timeout: 10))
    screenshot("listener-profile-preserved")
  }
  func testAdministratorGrantAndRevoke() {
    XCTAssertTrue(target("home-screen").waitForExistence(timeout: 25))
    open("creator-accounts"); tap("Manage creator access")
    tap("Christian QA (@qa_christian)")
    let email = target("Account email for creator access")
    email.tap()
    for character in "artist@example.invalid" { email.typeText(String(character)) }
    XCTAssertEqual(email.value as? String, "artist@example.invalid")
    tap("Grant access"); tap("Confirm grant access")
    XCTAssertTrue(target("Creator access granted. They can choose this profile in Creator accounts or the website’s Creator studio.").waitForExistence(timeout: 10))
    tap("Revoke artist@example.invalid access to qa_christian")
    screenshot("revoke-confirmation")
    tap("Confirm revoke access")
    XCTAssertTrue(target("Creator access revoked. Their listener account and the public profile remain.").waitForExistence(timeout: 10))
  }
}
