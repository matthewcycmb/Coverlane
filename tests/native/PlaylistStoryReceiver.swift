import UIKit
import AVFoundation

// Simulator-only target for PlaylistSharingChecks. Register instagram-stories
// only in the isolated test app, then uninstall the receiver after verification.
// This validates the native payload and cannot publish an Instagram story.
@main final class StoryReceiver: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  let stack = UIStackView()
  func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    let root = UIViewController(); root.view.backgroundColor = .black
    stack.axis = .vertical; stack.spacing = 18; stack.alignment = .center
    stack.translatesAutoresizingMaskIntoConstraints = false; root.view.addSubview(stack)
    NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: root.view.centerXAnchor), stack.centerYAnchor.constraint(equalTo: root.view.centerYAnchor), stack.widthAnchor.constraint(equalTo: root.view.widthAnchor, constant: -32)])
    window = UIWindow(frame: UIScreen.main.bounds); window?.rootViewController = root; window?.makeKeyAndVisible()
    return true
  }
  func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
    stack.arrangedSubviews.forEach { $0.removeFromSuperview() }
    let items = UIPasteboard.general.items.first ?? [:]
    var details: [String: Any] = ["handoffURL": url.absoluteString]
    var labels = ["Story received"]
    let document = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    if let movie = items["com.instagram.sharedSticker.backgroundVideo"] as? Data {
      let quickTime = movie.count >= 12 && String(data: movie.subdata(in: 8..<12), encoding: .ascii) == "qt  "
      let output = document.appendingPathComponent("StoryVideo-\(Int(Date().timeIntervalSince1970 * 1000)).\(quickTime ? "mov" : "mp4")")
      try? movie.write(to: output)
      details["videoFile"] = output.lastPathComponent
      details["videoBytes"] = movie.count
      details["hasSticker"] = items["com.instagram.sharedSticker.stickerImage"] != nil
      labels.append("Video received")
      Task { @MainActor in
        let asset = AVURLAsset(url: output)
        if let track = try? await asset.loadTracks(withMediaType: .video).first,
          let size = try? await track.load(.naturalSize),
          let audio = try? await asset.loadTracks(withMediaType: .audio),
          let duration = try? await asset.load(.duration).seconds {
          let alpha = (try? await asset.loadTracks(withMediaCharacteristic: .containsAlphaChannel).count) == 1
          var report: [String: Any] = ["width": size.width, "height": size.height, "audioTracks": audio.count, "duration": duration, "alphaChannel": alpha]
          if alpha, let cg = try? await AVAssetImageGenerator(asset: asset).image(at: CMTime(seconds: 0.5, preferredTimescale: 600)).image {
            let width = cg.width, height = cg.height
            var pixels = [UInt8](repeating: 0, count: width * height * 4)
            pixels.withUnsafeMutableBytes { bytes in
              if let context = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) {
                context.draw(cg, in: CGRect(x: 0, y: 0, width: width, height: height))
              }
            }
            let outside = [(20,20),(width-20,20),(20,height-20),(width-20,height-20),(20,height/2)]
            let clear = outside.allSatisfy { x, y in pixels[(y * width + x) * 4 + 3] < 3 }
            let opaque = pixels[((height / 2) * width + width / 2) * 4 + 3] > 252
            report["transparentOutsideCard"] = clear; report["opaqueCard"] = opaque
            if clear && opaque {
              let label = UILabel(); label.text = "Transparent background preserved"; label.textColor = .white; stack.addArrangedSubview(label)
            }
          }
          try? JSONSerialization.data(withJSONObject: report, options: .prettyPrinted).write(to: document.appendingPathComponent("video-report.json"))
          let label = UILabel(); label.text = "Video \(Int(size.width)) × \(Int(size.height)), audio \(audio.count)"; label.textColor = .white; stack.addArrangedSubview(label)
        }
      }
    }
    for (key, name) in [("com.instagram.sharedSticker.backgroundImage", "Background"), ("com.instagram.sharedSticker.stickerImage", "Sticker")] {
      if let data = items[key] as? Data, let image = UIImage(data: data), let cg = image.cgImage {
        details[name] = ["width": cg.width, "height": cg.height, "bytes": data.count]
        try? data.write(to: document.appendingPathComponent("\(name).png"))
        labels.append(name == "Background" ? "Background \(cg.width) × \(cg.height)" : "Sticker width \(cg.width)")
        if name == "Sticker" {
          let preview = UIImageView(image: image); preview.contentMode = .scaleAspectFit; preview.heightAnchor.constraint(equalToConstant: 270).isActive; stack.addArrangedSubview(preview)
        }
      }
    }
    let linkValue = items["com.instagram.sharedSticker.contentURL"]
    // Custom pasteboard types can be materialized as UTF-8 Data on iOS.
    let link = (linkValue as? String) ?? (linkValue as? Data).flatMap { String(data: $0, encoding: .utf8) } ?? ""
    details["itemTypes"] = items.mapValues { String(describing: type(of: $0)) }
    details["link"] = link
    let suppliedLink = items["com.instagram.sharedSticker.linkURL"]
    details["storyLink"] = (suppliedLink as? String) ?? (suppliedLink as? Data).flatMap { String(data: $0, encoding: .utf8) } ?? ""
    details["clipboardURL"] = UIPasteboard.general.url?.absoluteString ?? ""
    labels.append(link == "https://coverlane.app/artist/_aaibelll__/?view=songs" ? "Playlist link valid" : "Invalid link: \(link)")
    if link.hasPrefix("https://coverlane.app/artist/") && details["storyLink"] as? String == link { labels.append("App destination valid") }
    for text in labels { let label = UILabel(); label.text = text; label.textColor = .white; label.numberOfLines = 0; label.textAlignment = .center; stack.addArrangedSubview(label) }
    if let data = try? JSONSerialization.data(withJSONObject: details, options: .prettyPrinted) { try? data.write(to: document.appendingPathComponent("handoff.json")) }
    return true
  }
}
