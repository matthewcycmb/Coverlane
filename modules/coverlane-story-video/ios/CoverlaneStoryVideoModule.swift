import ExpoModulesCore

public class CoverlaneStoryVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CoverlaneStoryVideo")
    AsyncFunction("prepare") { (uri: String, audioURI: String) async throws -> String in
      try await StoryVideoExporter.prepare(uri: uri, audioURI: audioURI).absoluteString
    }
    AsyncFunction("release") { (uri: String) in
      StoryVideoExporter.release(uri: uri)
    }
  }
}
