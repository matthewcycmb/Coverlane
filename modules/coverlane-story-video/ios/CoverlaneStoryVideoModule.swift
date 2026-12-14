import ExpoModulesCore

public class CoverlaneStoryVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CoverlaneStoryVideo")
    AsyncFunction("prepare") { (uri: String, audioURI: String) async throws -> String in
      try await StoryVideoExporter.prepare(uri: uri, audioURI: audioURI).absoluteString
    }
    AsyncFunction("prepareCard") { (canvasURI: String, audioURI: String, videoURI: String?, frame: [Double]) async throws -> String in
      try await StoryVideoExporter.prepareCard(canvasURI: canvasURI, audioURI: audioURI, videoURI: videoURI, frame: frame).absoluteString
    }
    AsyncFunction("prepareTransparentCard") { (canvasURI: String, audioURI: String, videoURI: String?, frame: [Double]) async throws -> String in
      try await StoryVideoExporter.prepareCard(canvasURI: canvasURI, audioURI: audioURI, videoURI: videoURI, frame: frame, transparent: true).absoluteString
    }
    AsyncFunction("release") { (uri: String) in
      StoryVideoExporter.release(uri: uri)
    }
  }
}
