import ExpoModulesCore
import UIKit

public class CoverlaneAppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CoverlaneAppIcon")
    AsyncFunction("getState") { () -> [String: Any] in
      ["name": UIApplication.shared.alternateIconName as Any? ?? NSNull(),
       "supported": UIApplication.shared.supportsAlternateIcons]
    }.runOnQueue(.main)
    AsyncFunction("setIcon") { (name: String?, promise: Promise) in
      let app = UIApplication.shared
      guard app.supportsAlternateIcons else {
        promise.reject("ERR_ICON_UNAVAILABLE", "Home Screen icons are unavailable on this device.")
        return
      }
      if let name {
        let icons = Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any]
        let alternatives = icons?["CFBundleAlternateIcons"] as? [String: Any]
        guard alternatives?[name] != nil else {
          promise.reject("ERR_UNKNOWN_ICON", "This icon is not included in this version of Coverlane.")
          return
        }
      }
      if app.alternateIconName == name { promise.resolve(name); return }
      app.setAlternateIconName(name) { error in
        if let error { promise.reject("ERR_ICON_CHANGE", error.localizedDescription) }
        else { promise.resolve(name) }
      }
    }.runOnQueue(.main)
  }
}
