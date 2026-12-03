import XCTest
import UIKit

final class SongifyChecks: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.songify.prototype")
  override func tearDown() {
    // A failed assertion must never leave a test song looping on the user's phone.
    app.terminate()
    super.tearDown()
  }
  func capture(_ name: String) {
    let attachment = XCTAttachment(screenshot: app.screenshot())
    attachment.name = name; attachment.lifetime = .keepAlways; add(attachment)
  }
  func tap(_ name: String) {
    let button = app.buttons.matching(identifier: name).firstMatch
    XCTAssertTrue(button.waitForExistence(timeout: 15), "Missing button: \(name)")
    button.tap()
  }
  func testColdArtworkAndRelaunch() throws {
    continueAfterFailure = false
    // A fresh expo-image disk cache on the upgraded build exercises the original
    // blank banner/avatar case without deleting the user's playlists/settings.
    func colorfulArtwork(_ rect: CGRect) throws -> Double {
      let image = try XCTUnwrap(app.screenshot().image.cgImage)
      let scale = CGFloat(image.width) / app.frame.width
      let crop = try XCTUnwrap(image.cropping(to: CGRect(x: rect.minX * scale, y: rect.minY * scale, width: rect.width * scale, height: rect.height * scale)))
      var rgba = [UInt8](repeating: 0, count: 32 * 32 * 4)
      rgba.withUnsafeMutableBytes { bytes in
        let context = CGContext(data: bytes.baseAddress, width: 32, height: 32, bitsPerComponent: 8, bytesPerRow: 128, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.draw(crop, in: CGRect(x: 0, y: 0, width: 32, height: 32))
      }
      let colored = (0..<1024).filter { i in
        let rgb = [Int(rgba[i * 4]), Int(rgba[i * 4 + 1]), Int(rgba[i * 4 + 2])]
        return rgb.max()! - rgb.min()! > 18 && rgb.max()! > 50
      }.count
      return Double(colored) / 1024
    }
    for pass in 0..<2 {
      let launch = Date()
      app.launch(); app.open(URL(string: "coverlane:///artist/xnxvyn")!)
      XCTAssertTrue(app.buttons["Open playlist"].waitForExistence(timeout: 15))
      let metadataReady = Date()
      let banner = CGRect(x: 75, y: 125, width: app.frame.width - 150, height: 70)
      let visible = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in (try? colorfulArtwork(banner)) ?? 0 > 0.10 }, object: nil)
      XCTAssertEqual(XCTWaiter.wait(for: [visible], timeout: 4), .completed, "Banner stayed blank after the profile appeared")
      let avatar = CGRect(x: 35, y: min(app.frame.width * 0.62, 290) - 20, width: 46, height: 42)
      XCTAssertGreaterThan(try colorfulArtwork(avatar), 0.08, "Profile photo is still a blank placeholder")
      print("ARTWORK pass=\(pass) launch=\(Date().timeIntervalSince(launch)) afterMetadata=\(Date().timeIntervalSince(metadataReady))")
      capture("round17-profile-pass-\(pass)")
      tap("Open playlist")
      XCTAssertTrue(app.buttons["Play"].waitForExistence(timeout: 10))
      let cover = CGRect(x: app.frame.midX - 80, y: 210, width: 160, height: 130)
      let coverReady = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in (try? colorfulArtwork(cover)) ?? 0 > 0.10 }, object: nil)
      XCTAssertEqual(XCTWaiter.wait(for: [coverReady], timeout: 3), .completed, "Album cover stayed blank")
      capture("round17-playlist-pass-\(pass)")
      let back = app.buttons["Back to creator"]
      let frame = back.frame
      app.swipeUp(velocity: .slow)
      XCTAssertTrue(back.isHittable)
      XCTAssertEqual(back.frame.minY, frame.minY, accuracy: 1)
      capture("round17-scrolled-header-pass-\(pass)")
      app.swipeDown(velocity: .slow)
      XCTAssertEqual(back.frame.minY, frame.minY, accuracy: 1)
      app.terminate()
    }
  }
  func testPhoneArtistGridAndLibraryResume() {
    continueAfterFailure = false
    app.launch(); tap("Home")
    let artistButtons = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Discover artist "))
    let refreshed = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in artistButtons.count == 15 }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [refreshed], timeout: 40), .completed, "Fresh catalog should contain the 15 retained creators")
    XCTAssertFalse(app.buttons["Discover artist nanda.adiputra_"].exists)
    XCTAssertFalse(app.buttons["Discover artist manasvi.plays_"].exists)
    for _ in 0..<4 { if artistButtons.element(boundBy: 0).isHittable { break }; app.swipeUp(velocity: .slow) }
    let first = artistButtons.element(boundBy: 0).frame
    let second = artistButtons.element(boundBy: 1).frame
    let third = artistButtons.element(boundBy: 2).frame
    let fourth = artistButtons.element(boundBy: 3).frame
    XCTAssertEqual(first.minY, second.minY, accuracy: 1)
    XCTAssertEqual(second.minY, third.minY, accuracy: 1)
    XCTAssertGreaterThan(fourth.minY, first.maxY)
    XCTAssertLessThanOrEqual(third.maxX, app.frame.width)
    capture("round18-three-column-artists")
    let last = artistButtons.element(boundBy: 14)
    for _ in 0..<7 { if last.isHittable { break }; app.swipeUp(velocity: .slow) }
    XCTAssertTrue(last.isHittable, "Last artist must be reachable by vertical scrolling")
    last.tap(); XCTAssertTrue(app.buttons["Open playlist"].waitForExistence(timeout: 10))
    capture("round18-grid-profile-navigation")

    // The exact creator in the reported failure must still play after resuming.
    app.open(URL(string: "coverlane:///playlist/c1isk3")!)
    XCTAssertTrue(app.buttons["Play"].waitForExistence(timeout: 15)); tap("Play")
    tap("Open now playing")
    let elapsed = app.staticTexts["elapsed-time"]
    let progressed = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label != "0:00" }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [progressed], timeout: 20), .completed)
    tap("Pause track")
    let position = elapsed.label
    XCUIDevice.shared.press(.home)
    app.activate()
    XCTAssertTrue(app.buttons["Play track"].waitForExistence(timeout: 15))
    XCTAssertEqual(elapsed.label, position, "Library refresh/foreground must preserve a paused player")
    tap("Play track")
    let resumed = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.label != position }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [resumed], timeout: 15), .completed)
    XCTAssertFalse(app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "Connection interrupted")).firstMatch.exists)
    capture("round18-library-resumed-playback")
    tap("Pause track")
  }
  func testPhonePlaylistCountAndIslandTabs() {
    continueAfterFailure = false
    app.launch(); tap("Your Library")
    tap("View playlist xnxvyn")
    XCTAssertTrue(app.buttons["Play"].waitForExistence(timeout: 15))
    app.swipeUp()
    let rows = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play track ")).allElementsBoundByIndex
    guard let row = rows.first(where: { $0.isHittable && $0.frame.midY > 170 && $0.frame.midY < 600 }) else {
      XCTFail("No visible song row in the new creator playlist"); return
    }
    let title = String(row.label.dropFirst("Play track ".count))
    let options = app.buttons["Options for " + title]
    XCTAssertTrue(options.exists)
    // The like count is immediately left of Options, beyond the old title-only
    // hit area. Tap its screen position rather than the row's default centre.
    let countPoint = CGPoint(x: options.frame.minX - 20, y: row.frame.midY)
    XCTAssertTrue(row.frame.contains(countPoint), "Like counts must belong to the song's hit target")
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: countPoint.x, dy: countPoint.y)).tap()
    tap("Open now playing")
    XCTAssertEqual(app.staticTexts["current-track-title"].label, title)
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 5))
    tap("Close player")
    let island = app.otherElements["now-playing-island"]
    XCTAssertTrue(island.waitForExistence(timeout: 5))
    let frame = island.frame
    for name in ["Home", "Your Library", "Search", "Profile", "Your Library", "Home", "Your Library"] {
      tap(name)
      XCTAssertTrue(app.buttons["Expand now-playing island"].exists)
      XCTAssertEqual(app.otherElements.matching(identifier: "now-playing-island").count, 1)
      XCTAssertEqual(island.frame.minX, frame.minX, accuracy: 0.5)
      XCTAssertEqual(island.frame.minY, frame.minY, accuracy: 0.5)
      XCTAssertEqual(island.frame.width, frame.width, accuracy: 0.5)
      XCTAssertEqual(island.frame.height, frame.height, accuracy: 0.5)
    }
    XCTAssertTrue(app.buttons["Options for " + title].exists, "Library must retain the open playlist")
    capture("round15-count-tap-and-tab-continuity")
    tap("Expand now-playing island")
    XCTAssertTrue(app.buttons["Island pause"].exists)
    tap("Island pause"); tap("Collapse now-playing island")
    tap("Back to creator")
    XCTAssertFalse(app.buttons["View playlist theguitark1d"].exists)
    tap("Home")
  }
  func testPhoneIslandControls() {
    continueAfterFailure = false
    app.launch(); tap("Home")
    let card = app.otherElements["discovery-card"]
    let initialFrame = card.frame
    tap("Start discovery")
    XCTAssertTrue(app.buttons["Pause discovery"].waitForExistence(timeout: 2))
    tap("Expand now-playing island")
    let full = app.buttons["Open full player from island"]
    XCTAssertTrue(full.waitForExistence(timeout: 3))
    XCTAssertTrue((full.value as? String ?? "").contains(app.staticTexts["discovery-title"].label))
    tap("Island pause")
    XCTAssertTrue(app.buttons["Island play"].waitForExistence(timeout: 2))
    tap("Island play")
    XCTAssertTrue(app.buttons["Island pause"].waitForExistence(timeout: 2))
    for _ in 0..<4 {
      let first = app.staticTexts["discovery-title"].label
      tap("Island next track")
      let next = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label != %@", first), object: app.staticTexts["discovery-title"])
      XCTAssertEqual(XCTWaiter.wait(for: [next], timeout: 8), .completed)
      XCTAssertTrue(full.exists, "Changing songs must keep the island expanded")
      XCTAssertTrue((full.value as? String ?? "").contains(app.staticTexts["discovery-title"].label))
    }
    capture("round14-island-expanded")
    tap("Collapse now-playing island")
    XCTAssertTrue(app.buttons["Expand now-playing island"].waitForExistence(timeout: 3))
    XCTAssertEqual(card.frame, initialFrame, "Expanding the island must not move or resize the Home card")
    capture("round14-island-compact")
    tap("Expand now-playing island"); tap("Open full player from island")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 8))
    XCTAssertFalse(app.buttons["Expand now-playing island"].exists)
    tap("Pause track"); tap("Close player"); tap("Search")
    XCTAssertTrue(app.textFields["Search your music"].waitForExistence(timeout: 4))
    XCTAssertTrue(app.buttons["Expand now-playing island"].exists)
    tap("Home")
  }
  func testPhonePlayRespondsToSingleTap() {
    continueAfterFailure = false
    app.launch()
    app.open(URL(string: "songify:///playlist/harrison.saltzman")!)
    let play = app.buttons.matching(identifier: "Play").firstMatch
    XCTAssertTrue(play.waitForExistence(timeout: 20))
    let started = Date()
    play.tap()
    let pause = app.buttons.matching(identifier: "Pause").firstMatch
    XCTAssertTrue(pause.waitForExistence(timeout: 1.5), "One tap must acknowledge playback without waiting for the entire playlist")
    print("PLAY RESPONSE large playlist", Date().timeIntervalSince(started))
    tap("Open now playing")
    let elapsed = app.staticTexts["elapsed-time"]
    let advancing = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label != "0:00" }, object: nil)
    XCTAssertEqual(XCTWaiter.wait(for: [advancing], timeout: 10), .completed)
    print("PLAY AUDIO large playlist", Date().timeIntervalSince(started))
    tap("Pause track")
    let paused = elapsed.label
    Thread.sleep(forTimeInterval: 0.8)
    XCTAssertEqual(elapsed.label, paused)
    tap("Play track")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 1.5))
    let firstTitle = app.staticTexts["current-track-title"].label
    tap("Close player")
    // The hero can fill the viewport on a freshly opened playlist. Reveal the
    // song rows before checking their tap targets, including after dismissal.
    app.swipeUp(velocity: .slow)
    let rows = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play track ")).allElementsBoundByIndex
    guard let row = rows.first(where: { $0.isHittable && $0.label != "Play track " + firstTitle }) else { XCTFail("No second visible song row"); return }
    let selected = String(row.label.dropFirst("Play track ".count))
    row.tap(); tap("Open now playing")
    XCTAssertEqual(app.staticTexts["current-track-title"].label, selected, "A single row tap selects the requested song")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 1.5))
    tap("Close player"); tap("Home")
    let homeStart = Date()
    tap("Start discovery")
    XCTAssertTrue(app.buttons["Pause discovery"].waitForExistence(timeout: 1.5))
    tap("Pause")
    XCTAssertTrue(app.buttons["Start discovery"].waitForExistence(timeout: 1.5))
    tap("Play")
    XCTAssertTrue(app.buttons["Pause discovery"].waitForExistence(timeout: 1.5))
    print("PLAY RESPONSE discovery", Date().timeIntervalSince(homeStart))
    tap("Pause discovery")
    XCTAssertTrue(app.buttons["Start discovery"].waitForExistence(timeout: 1.5))
    tap("Start discovery")
    XCTAssertTrue(app.buttons["Pause discovery"].waitForExistence(timeout: 1.5))
    capture("round14-single-tap-playback")
  }
  func testPhoneDiscoveryUsesTopFifteen() throws {
    continueAfterFailure = false
    app.launch(); tap("Home")
    let title = app.staticTexts["discovery-title"]
    XCTAssertTrue(title.waitForExistence(timeout: 15))
    for _ in 0..<8 {
      // Refresh the oracle because new creators can publish during this check.
      let data = try Data(contentsOf: URL(string: "https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify/api/library")!)
      let catalog = try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
      let creators = try XCTUnwrap(catalog["playlists"] as? [[String: Any]])
      let allowed = creators.flatMap { creator -> [String] in
        let songs = (creator["tracks"] as? [[String: Any]] ?? []).sorted { ($0["likeCount"] as? Int ?? 0) > ($1["likeCount"] as? Int ?? 0) }
        return songs.prefix(15).compactMap { $0["title"] as? String }
      }
      XCTAssertTrue(allowed.contains(title.label), "Recommendation outside creator top 15: \(title.label)")
      tap("Next discovery song")
    }
    capture("round13-top-fifteen-discovery")
    XCTAssertTrue(app.buttons["Start discovery"].exists, "Preview navigation should not start audio")
  }
  func testPhoneMovingVideoOnHomeAndPlayer() throws {
    continueAfterFailure = false
    app.launch(); tap("Home"); tap("Start discovery")
    func coverPixels() throws -> [Double] {
      let cover = try XCTUnwrap(app.descendants(matching: .any).matching(identifier: "song-cover").allElementsBoundByIndex.filter { $0.isHittable && $0.frame.width > 120 }.max { $0.frame.width < $1.frame.width })
      let screenshot = try XCTUnwrap(app.screenshot().image.cgImage)
      let scale = CGFloat(screenshot.width) / app.frame.width
      let crop = CGRect(x: cover.frame.minX * scale, y: cover.frame.minY * scale, width: cover.frame.width * scale, height: cover.frame.height * scale)
      let image = try XCTUnwrap(screenshot.cropping(to: crop))
      var pixels = [UInt8](repeating: 0, count: 64 * 64)
      pixels.withUnsafeMutableBytes { buffer in
        let context = CGContext(data: buffer.baseAddress, width: 64, height: 64, bitsPerComponent: 8, bytesPerRow: 64, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        context.draw(image, in: CGRect(x: 0, y: 0, width: 64, height: 64))
      }
      return pixels.map { Double($0) }
    }
    func assertMoving(_ name: String) throws {
      var previous = try coverPixels(), changed = 0
      let start = Date()
      for i in 0..<5 {
        Thread.sleep(forTimeInterval: 0.25)
        let current = try coverPixels()
        let difference = zip(previous, current).map { abs($0 - $1) }.reduce(0, +) / Double(current.count)
        print("VIDEO FRAME", name, i, Date().timeIntervalSince(start), difference)
        if difference > 0.15 { changed += 1 }
        previous = current
      }
      XCTAssertGreaterThanOrEqual(changed, 3, "\(name): cover remained frozen across video samples")
      capture(name)
    }
    XCTAssertTrue(app.buttons["Pause discovery"].waitForExistence(timeout: 15))
    try assertMoving("round12-home-video")
    // A faded ancestor can silently suppress UIGlassEffect while leaving its
    // dark icon visible. Assert the white play surface survived the entrance.
    let playFrame = app.buttons["Pause discovery"].frame
    let screen = try XCTUnwrap(app.screenshot().image.cgImage)
    let scale = CGFloat(screen.width) / app.frame.width
    let playImage = try XCTUnwrap(screen.cropping(to: CGRect(x: playFrame.minX * scale, y: playFrame.minY * scale, width: playFrame.width * scale, height: playFrame.height * scale)))
    var playPixels = [UInt8](repeating: 0, count: 32 * 32)
    playPixels.withUnsafeMutableBytes { buffer in
      let context = CGContext(data: buffer.baseAddress, width: 32, height: 32, bitsPerComponent: 8, bytesPerRow: 32, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
      context.draw(playImage, in: CGRect(x: 0, y: 0, width: 32, height: 32))
    }
    let brightness = playPixels.map { Double($0) }.reduce(0, +) / 1024
    print("DISCOVERY PLAY SURFACE BRIGHTNESS", brightness)
    XCTAssertGreaterThan(brightness, 90, "Native glass play surface disappeared after the content fade")
    tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 10))
    try assertMoving("round12-expanded-video")
    tap("Next track")
    try assertMoving("round12-next-video")
    tap("Pause track")
  }
  func testPhoneLibraryKeepsPlaylistAcrossTabs() {
    continueAfterFailure = false
    app.launch(); tap("Your Library"); tap("View playlist _aaibelll__")
    XCTAssertTrue(app.buttons["Back to creator"].waitForExistence(timeout: 10))
    app.swipeUp()
    let rows = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play track ")).allElementsBoundByIndex
    let visible = rows.first { $0.isHittable }!
    let label = visible.label, before = visible.frame
    capture("library-playlist-before-switch")
    tap("Home"); XCTAssertTrue(app.buttons["Start discovery"].waitForExistence(timeout: 10))
    tap("Your Library")
    XCTAssertTrue(app.buttons["Back to creator"].waitForExistence(timeout: 10))
    let restored = app.buttons[label]
    XCTAssertTrue(restored.waitForExistence(timeout: 10))
    XCTAssertEqual(restored.frame.minY, before.minY, accuracy: 2)
    tap("Your Library")
    XCTAssertTrue(restored.exists); XCTAssertEqual(restored.frame.minY, before.minY, accuracy: 2)
    XCTAssertFalse(app.buttons["View playlist collection:liked-songs"].exists)
    capture("library-playlist-preserved")
  }
  func testPhoneNewCreatorPlayback() throws {
    continueAfterFailure = false
    for username in ["christianlittleguitar", "countertopdj", "djamplitudemixes"] {
      let data = try Data(contentsOf: URL(string: "https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify/api/playlists/" + username)!)
      let catalog = try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
      let tracks = try XCTUnwrap(catalog["tracks"] as? [[String: Any]])
      let titles = tracks.compactMap { $0["title"] as? String }
      XCTAssertFalse(titles.isEmpty)
      XCTAssertTrue(tracks.allSatisfy { ($0["likeCount"] as? Int ?? 0) >= 1000 })
      app.launch(); app.open(URL(string: "songify:///playlist/" + username)!)
      tap("Play"); tap("Open now playing")
      XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
      XCTAssertTrue(titles.contains(app.staticTexts["current-track-title"].label))
      let elapsed = app.staticTexts["elapsed-time"]
      let advances = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in elapsed.exists && elapsed.label != "0:00" }, object: nil)
      XCTAssertEqual(XCTWaiter.wait(for: [advances], timeout: 15), .completed)
      tap("Pause track"); capture(username + "-native-playback"); app.terminate()
    }
  }
  func testPhoneUprightCoversAcrossNextAndResume() throws {
    continueAfterFailure = false
    let api = "https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify"
    let data = try Data(contentsOf: URL(string: api + "/api/playlists/_aaibelll__")!)
    let catalog = try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
    let tracks = try XCTUnwrap(catalog["tracks"] as? [[String: Any]])
    func pixels(_ image: CGImage) -> [Double] {
      var bytes = [UInt8](repeating: 0, count: 32 * 32)
      bytes.withUnsafeMutableBytes { buffer in
        let context = CGContext(data: buffer.baseAddress, width: 32, height: 32, bitsPerComponent: 8, bytesPerRow: 32, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        context.draw(image, in: CGRect(x: 0, y: 0, width: 32, height: 32))
      }
      return bytes.map { Double($0) }
    }
    func assertUpright(_ name: String) throws {
      let title = app.staticTexts["current-track-title"].label
      let track = try XCTUnwrap(tracks.first { $0["title"] as? String == title })
      let artwork = try XCTUnwrap(track["artwork"] as? String)
      XCTAssertTrue(artwork.hasSuffix("-poster-v1.jpg"))
      let expectedData = try Data(contentsOf: URL(string: api + "/media/" + artwork)!)
      let expected = pixels(try XCTUnwrap(UIImage(data: expectedData)?.cgImage))
      let cover = try XCTUnwrap(app.descendants(matching: .any).matching(identifier: "song-cover").allElementsBoundByIndex.first { $0.frame.width > 250 && $0.frame.minY > 0 && $0.frame.maxY < app.frame.maxY })
      XCTAssertEqual(cover.frame.width, cover.frame.height, accuracy: 1)
      let screenshot = try XCTUnwrap(app.screenshot().image.cgImage)
      let scale = CGFloat(screenshot.width) / app.frame.width
      let crop = CGRect(x: cover.frame.minX * scale, y: cover.frame.minY * scale, width: cover.frame.width * scale, height: cover.frame.height * scale)
      let actual = pixels(try XCTUnwrap(screenshot.cropping(to: crop)))
      func error(_ turn: Int) -> Double {
        var sum = 0.0
        for y in 0..<32 { for x in 0..<32 {
          let index = turn == 1 ? (31 - x) * 32 + y : turn == 2 ? (31 - y) * 32 + (31 - x) : turn == 3 ? x * 32 + (31 - y) : y * 32 + x
          sum += pow(actual[y * 32 + x] - expected[index], 2)
        } }
        return sum / 1024
      }
      // The recorded bug briefly restores a 90-degree grid thumbnail. Compare
      // the actual cover with all four orientations of its decoded video poster.
      let upright = error(0), turned = [error(1), error(2), error(3)].min()!
      XCTAssertLessThan(upright, turned, "\(name): cover resembles a rotated image (\(upright) vs \(turned))")
      capture(name)
    }
    XCUIDevice.shared.orientation = .portrait
    app.launch(); app.open(URL(string: "songify:///playlist/_aaibelll__")!)
    tap("Play"); tap("Open now playing")
    for i in 0..<3 {
      XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
      tap("Pause track")
      try assertUpright("upright-track-\(i)")
      XCUIDevice.shared.press(.home); app.activate()
      XCTAssertTrue(app.buttons["Play track"].waitForExistence(timeout: 10))
      try assertUpright("upright-resume-\(i)")
      if i < 2 { tap("Next track"); if app.buttons["Play track"].exists { tap("Play track") } }
    }
    XCUIDevice.shared.orientation = .landscapeLeft
    try assertUpright("upright-device-turned")
    XCUIDevice.shared.orientation = .portrait
  }
  func assertRemainingRail(_ label: String) {
    let slider = app.descendants(matching: .any).matching(identifier: label).firstMatch
    XCTAssertTrue(slider.waitForExistence(timeout: 8))
    let image = app.screenshot().image.cgImage!
    let width = image.width, height = image.height
    var pixels = [UInt8](repeating: 0, count: width * height * 4)
    let rendered = pixels.withUnsafeMutableBytes { bytes -> Bool in
      guard let context = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
      context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
      return true
    }
    XCTAssertTrue(rendered)
    let scale = CGFloat(width) / app.frame.width
    func brightness(_ x: CGFloat, _ y: CGFloat) -> Double {
      let px = min(width - 1, max(0, Int((x - app.frame.minX) * scale)))
      let py = min(height - 1, max(0, Int((y - app.frame.minY) * scale)))
      let i = (py * width + px) * 4
      return (Double(pixels[i]) + Double(pixels[i + 1]) + Double(pixels[i + 2])) / 3
    }
    // A visible remaining rail must cross the right half, not just the thumb
    // or white elapsed segment. Compare it with its own nearby background.
    for fraction in [0.62, 0.75, 0.88] {
      let x = slider.frame.minX + slider.frame.width * fraction
      let y = slider.frame.midY
      let rail = (-3...3).map { brightness(x, y + CGFloat($0)) }.max()!
      let background = (brightness(x, y - 10) + brightness(x, y + 10)) / 2
      print("SEEK RAIL", label, fraction, rail, background)
      XCTAssertGreaterThan(rail - background, 18, "Remaining rail is not visible at \(fraction) of \(label)")
    }
  }
  func testPhoneVisibleSeekRailsAndSquareLikes() {
    continueAfterFailure = false
    app.launch(); tap("Home"); tap("Start discovery"); tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15)); tap("Pause track")
    let slider = app.descendants(matching: .any).matching(identifier: "Track position").firstMatch
    func seconds(_ value: String) -> Double { let p = value.replacingOccurrences(of: "-", with: "").split(separator: ":").compactMap { Double($0) }; return p.count == 2 ? p[0] * 60 + p[1] : 0 }
    let remaining = app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", "-[0-9]+:[0-9]{2}")).firstMatch
    let elapsed = seconds(app.staticTexts["elapsed-time"].label)
    let duration = elapsed + seconds(remaining.label)
    let ratio = elapsed / max(1, duration)
    slider.coordinate(withNormalizedOffset: CGVector(dx: 0.02 + 0.96 * ratio, dy: 0.5)).press(forDuration: 0.05, thenDragTo: slider.coordinate(withNormalizedOffset: CGVector(dx: 0.27, dy: 0.5)))
    XCTAssertGreaterThan(seconds(app.staticTexts["elapsed-time"].label), duration * 0.15)
    capture("round8-player-visible-rail"); assertRemainingRail("Track position")
    tap("Close player"); assertRemainingRail("Discovery track position"); capture("round8-discovery-visible-rail")
    // Open the same Saved in sheet directly so checking its appearance cannot
    // add or remove a real song from Matthew's saved library.
    app.open(URL(string: "songify:///save-to-playlist?username=_aaibelll__&trackId=visual-check&quick=1")!)
    XCTAssertTrue(app.staticTexts["Saved in"].waitForExistence(timeout: 10))
    capture("round8-saved-in-square-heart")
    let artwork = app.descendants(matching: .any).matching(identifier: "liked-songs-artwork").firstMatch
    XCTAssertTrue(artwork.exists)
    XCTAssertEqual(artwork.frame.width, artwork.frame.height, accuracy: 1)
  }
  func testPhoneBackgroundContinuity() {
    continueAfterFailure = false
    app.launch(); app.open(URL(string: "songify:///playlist/_aaibelll__")!); tap("Play"); tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
    func seconds(_ value: String) -> Int { let p = value.split(separator: ":").compactMap { Int($0) }; return p.count == 2 ? p[0] * 60 + p[1] : -1 }
    let before = seconds(app.staticTexts["elapsed-time"].label)
    capture("iphone-before-background")
    XCUIDevice.shared.press(.home)
    let delay = expectation(description: "Audio advances in background")
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { delay.fulfill() }
    wait(for: [delay], timeout: 6)
    app.activate()
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 8))
    capture("iphone-after-background")
    let after = seconds(app.staticTexts["elapsed-time"].label)
    print("BACKGROUND ELAPSED", before, after)
    XCTAssertGreaterThanOrEqual(after - before, 5)
    tap("Pause track"); tap("Close player"); tap("Home")
  }
  func testPhoneSystemMedia() {
    continueAfterFailure = false
    app.launch(); tap("Home"); tap("Start discovery"); tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
    XCUIDevice.shared.press(.home)
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.94, dy: 0.01)).press(forDuration: 0.1, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.75, dy: 0.65)))
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.71, dy: 0.24)).tap()
    let pause = springboard.buttons["Pause"]
    let before = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); before.name = "iphone-control-center-initial"; before.lifetime = .keepAlways; add(before)
    XCTAssertTrue(pause.waitForExistence(timeout: 10))
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); attachment.name = "iphone-system-now-playing"; attachment.lifetime = .keepAlways; add(attachment)
    pause.tap()
    let play = springboard.buttons["Play"]
    XCTAssertTrue(play.waitForExistence(timeout: 8)); play.tap()
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)).press(forDuration: 0.05, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2))); app.activate()
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 10))
    XCTAssertFalse(app.staticTexts["current-track-title"].label.isEmpty)
    XCTAssertNotEqual(app.staticTexts["elapsed-time"].label, "0:00")
    capture("iphone-video-player-after-background")
    tap("Pause track"); tap("Close player"); tap("Home")
  }
  func testPhoneSystemCard() {
    continueAfterFailure = false
    app.launch(); app.open(URL(string: "songify:///playlist/_aaibelll__")!); tap("Play"); tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
    let title = app.staticTexts["current-track-title"].label
    XCUIDevice.shared.press(.home)
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.13, dy: 0.01)).press(forDuration: 0.1, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.8)))
    let pause = springboard.buttons["Pause"]
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); attachment.name = "iphone-lock-style-now-playing"; attachment.lifetime = .keepAlways; add(attachment)
    if !pause.waitForExistence(timeout: 2) { springboard.swipeDown() }
    XCTAssertTrue(pause.waitForExistence(timeout: 8))
    XCTAssertTrue(springboard.buttons["UIA.MediaControls.NowPlaying.RightButton"].exists)
    XCTAssertTrue(springboard.buttons["UIA.MediaControls.NowPlaying.LeftButton"].exists)
    pause.tap()
    XCTAssertTrue(springboard.buttons["Play"].waitForExistence(timeout: 5))
    springboard.buttons["Play"].tap()
    XCTAssertTrue(pause.waitForExistence(timeout: 5))
    springboard.buttons["UIA.MediaControls.NowPlaying.RightButton"].tap()
    let nextAttachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); nextAttachment.name = "iphone-system-next-track"; nextAttachment.lifetime = .keepAlways; add(nextAttachment)
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)).press(forDuration: 0.05, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2))); app.activate()
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 10))
    XCTAssertNotEqual(app.staticTexts["current-track-title"].label, title)
    tap("Pause track"); tap("Close player"); tap("Home")
  }
  func testPhoneDiscoveryAdvancementAndPresentation() {
    continueAfterFailure = false
    app.launch(); tap("Home"); tap("Start discovery"); tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
    capture("round7-player-open")
    for _ in 0..<3 { tap("Repeat: all. Change repeat mode") }
    XCTAssertFalse(app.buttons["Repeat: single. Change repeat mode"].exists)
    for _ in 0..<2 {
      let title = app.staticTexts["current-track-title"]
      let previous = title.label
      let slider = app.descendants(matching: .any).matching(identifier: "Track position").firstMatch
      XCTAssertTrue(slider.exists)
      let nativeSlider = app.sliders.firstMatch
      if nativeSlider.exists {
        nativeSlider.adjust(toNormalizedSliderPosition: 0.995)
      } else {
        // RN exposes an outer accessible view on some iOS versions. Begin on
        // the thumb, since the native slider does not seek from arbitrary taps.
        func seconds(_ text: String) -> Double { let parts = text.replacingOccurrences(of: "-", with: "").split(separator: ":").compactMap { Double($0) }; return parts.count == 2 ? parts[0] * 60 + parts[1] : 0 }
        let elapsed = seconds(app.staticTexts["elapsed-time"].label)
        let remaining = app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", "-[0-9]+:[0-9]{2}")).firstMatch
        XCTAssertTrue(remaining.exists)
        let ratio = elapsed / max(1, elapsed + seconds(remaining.label))
        slider.coordinate(withNormalizedOffset: CGVector(dx: 0.02 + 0.96 * ratio, dy: 0.5)).press(forDuration: 0.05, thenDragTo: slider.coordinate(withNormalizedOffset: CGVector(dx: 0.995, dy: 0.5)))
      }
      let changed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label != %@", previous), object: title)
      XCTAssertEqual(XCTWaiter.wait(for: [changed], timeout: 15), .completed)
      XCTAssertTrue(app.buttons["Pause track"].exists)
    }
    capture("round7-player-auto-advanced")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.85)))
    XCTAssertTrue(app.buttons["Close player"].waitForNonExistence(timeout: 8))
    XCTAssertTrue(app.buttons["Home"].exists)
    capture("round7-player-dismissed")
  }
  func testPhoneLibraryAppearanceAndProfile() {
    continueAfterFailure = false
    app.launch(); tap("Your Library"); tap("Show Playlists")
    tap("View playlist _aaibelll__")
    XCTAssertTrue(app.buttons["Back to creator"].waitForExistence(timeout: 10))
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.65)))
    XCTAssertTrue(app.textFields["Find a track"].waitForExistence(timeout: 8))
    XCTAssertFalse(app.keyboards.firstMatch.exists)
    capture("round7-playlist-search-revealed")
    app.swipeUp()
    capture("round7-playlist-collapsed")
    tap("Your Library")
    XCTAssertTrue(app.buttons["Back to creator"].waitForExistence(timeout: 10))
    tap("Back to creator")
    XCTAssertTrue(app.buttons["View playlist collection:liked-songs"].waitForExistence(timeout: 10))
    tap("Your Library")
    XCTAssertTrue(app.buttons["View playlist collection:liked-songs"].exists)
    capture("round7-square-library")
    tap("Create from Library")
    XCTAssertTrue(app.buttons["Playlist"].waitForExistence(timeout: 5))
    XCTAssertFalse(app.buttons["Import a creator"].exists)
    XCTAssertGreaterThan(app.otherElements["menu-panel"].frame.maxY, app.frame.maxY - 12)
    capture("round7-create-sheet")
    tap("Cancel menu")
    XCTAssertTrue(app.buttons["Playlist"].waitForNonExistence(timeout: 8))
    tap("Search")
    XCTAssertFalse(app.keyboards.firstMatch.exists)
    tap("Profile")
    XCTAssertTrue(app.buttons["Edit"].waitForExistence(timeout: 8))
    capture("round7-compact-profile")
    tap("Profile settings")
    let light = app.descendants(matching: .any).matching(identifier: "Light mode").firstMatch
    XCTAssertTrue(light.waitForExistence(timeout: 8)); light.tap()
    tap("Back"); tap("Your Library")
    capture("round7-light-library")
    tap("Profile"); tap("Profile settings")
    let dark = app.descendants(matching: .any).matching(identifier: "Dark mode").firstMatch
    XCTAssertTrue(dark.waitForExistence(timeout: 8)); dark.tap()
    tap("Back"); tap("Home")
  }
  func testPhoneSystemSeek() {
    continueAfterFailure = false
    app.launch(); tap("Your Library"); tap("Show Playlists"); tap("View playlist _aaibelll__"); tap("Play"); tap("Open now playing")
    XCTAssertTrue(app.buttons["Pause track"].waitForExistence(timeout: 15))
    func seconds(_ text: String) -> Double { let parts = text.replacingOccurrences(of: "-", with: "").split(separator: ":").compactMap { Double($0) }; return parts.count == 2 ? parts[0] * 60 + parts[1] : 0 }
    let remaining = app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", "-[0-9]+:[0-9]{2}")).firstMatch
    let duration = seconds(app.staticTexts["elapsed-time"].label) + seconds(remaining.label)
    XCTAssertGreaterThan(duration, 30)
    tap("Pause track")
    XCTAssertTrue(app.buttons["Play track"].waitForExistence(timeout: 8))
    let before = seconds(app.staticTexts["elapsed-time"].label)
    XCUIDevice.shared.press(.home)
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.13, dy: 0.01)).press(forDuration: 0.1, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.8)))
    let play = springboard.buttons["Play"]
    if !play.waitForExistence(timeout: 2) { springboard.swipeDown() }
    XCTAssertTrue(play.waitForExistence(timeout: 8))
    let slider = springboard.sliders.firstMatch
    if slider.exists {
      slider.adjust(toNormalizedSliderPosition: 0.85)
    } else {
      // iOS 27's compact system card does not expose the progress bar as an AX
      // slider. Anchor its gesture to the adjacent system transport controls.
      let controls = springboard.otherElements["UIA.MediaControls.NowPlaying.TransportControlsView"]
      XCTAssertTrue(controls.exists)
      let from = controls.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0)).withOffset(CGVector(dx: 0, dy: -19))
      let to = controls.coordinate(withNormalizedOffset: CGVector(dx: 0.75, dy: 0)).withOffset(CGVector(dx: 0, dy: -19))
      from.press(forDuration: 0.1, thenDragTo: to)
    }
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)).press(forDuration: 0.05, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2))); app.activate()
    XCTAssertTrue(app.buttons["Play track"].waitForExistence(timeout: 10))
    let elapsed = seconds(app.staticTexts["elapsed-time"].label)
    print("SYSTEM SEEK POSITION", before, "TO", elapsed, "OF", duration)
    XCTAssertGreaterThan(elapsed - before, 5)
    XCTAssertLessThan(elapsed, duration)
    capture("round7-system-seek-applied")
  }
}
