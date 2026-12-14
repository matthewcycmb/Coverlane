package expo.modules.coverlanestoryvideo

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Coroutine

class CoverlaneStoryVideoModule : Module() {
  private val exporter by lazy { StoryVideoExporter(requireNotNull(appContext.reactContext).applicationContext) }
  override fun definition() = ModuleDefinition {
    Name("CoverlaneStoryVideo")
    AsyncFunction("prepareCard") Coroutine { canvas: String, audio: String, video: String?, frame: List<Double> ->
      exporter.prepare(canvas, audio, video, frame)
    }
    AsyncFunction("prepare") Coroutine { video: String, audio: String ->
      exporter.prepare(null, audio, video, listOf(0.0, 0.0, 1080.0, 1920.0, 0.0))
    }
    // Android's H.264 Story interchange has no alpha channel. Do not advertise
    // the iOS HEVC-alpha capability or silently flatten a transparent export.
    AsyncFunction("release") { uri: String -> exporter.release(uri) }
  }
}
