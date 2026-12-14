package expo.modules.coverlanestoryvideo

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.opengl.Matrix
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.GlMatrixTransformation
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import kotlin.coroutines.coroutineContext
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

@UnstableApi
class StoryVideoExporter(private val context: Context) {
  private val mutex = Mutex()
  private val folder get() = File(context.cacheDir, "coverlane-stories").apply { mkdirs() }

  suspend fun prepare(canvasURI: String?, audioURI: String, videoURI: String?, frame: List<Double>): String = mutex.withLock {
    withContext(Dispatchers.IO) {
      validateFrame(frame)
      val root = folder
      root.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86_400_000 }?.forEach { it.deleteRecursively() }
      val job = File(root, UUID.randomUUID().toString()).apply { mkdirs() }
      val output = File(job, "story.mp4")
      var overlay: Bitmap? = null
      try {
        val audio = download(audioURI, File(job, "audio.m4a"), 20_000_000)
        val video = videoURI?.let { download(it, File(job, "video.mp4"), 80_000_000) }
        val duration = minOf(15_000L, duration(audio, true), video?.let { duration(it, false) } ?: 15_000L)
        require(duration > 0) { "The song duration is invalid." }
        val canvas = canvasURI?.let {
          val uri = Uri.parse(it)
          require(uri.scheme == "file") { "The sharing card is unavailable." }
          val file = File(requireNotNull(uri.path))
          require(file.length() in 1..12_000_000) { "The sharing card is unavailable." }
          val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          BitmapFactory.decodeFile(file.path, bounds)
          require(bounds.outWidth == 1080 && bounds.outHeight == 1920) { "The sharing card must be 1080 × 1920." }
          file.copyTo(File(job, "canvas.png"))
        }
        val picture = if (video != null) {
          val effects = mutableListOf<androidx.media3.common.Effect>(
            Presentation.createForAspectRatio((frame[2] / frame[3]).toFloat(), Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
            CoverPlacement(frame),
          )
          if (canvas != null) {
            val bitmap = requireNotNull(BitmapFactory.decodeFile(canvas.path, BitmapFactory.Options().apply { inMutable = true }))
            overlay = bitmap
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) }
            Canvas(bitmap).drawRoundRect(RectF(frame[0].toFloat(), frame[1].toFloat(), (frame[0] + frame[2]).toFloat(), (frame[1] + frame[3]).toFloat()), frame[4].toFloat(), frame[4].toFloat(), paint)
            effects.add(OverlayEffect(listOf(BitmapOverlay.createStaticBitmapOverlay(bitmap))))
          }
          EditedMediaItem.Builder(clipped(video, duration)).setRemoveAudio(true).setEffects(Effects(emptyList(), effects)).build()
        } else {
          requireNotNull(canvas) { "The sharing card is unavailable." }
          EditedMediaItem.Builder(MediaItem.Builder().setUri(Uri.fromFile(canvas)).setMimeType(MimeTypes.IMAGE_PNG).setImageDurationMs(duration).build())
            .setRemoveAudio(true).setFrameRate(30).build()
        }
        val sound = EditedMediaItem.Builder(clipped(audio, duration)).setRemoveVideo(true).build()
        val composition = Composition.Builder(
          EditedMediaItemSequence.withVideoFrom(listOf(picture)),
          EditedMediaItemSequence.withAudioFrom(listOf(sound)),
        ).setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL).build()
        withTimeout(120_000) { export(composition, output) }
        require(output.length() > 0 && duration(output, true) > 0) { "The Story export has no audio." }
        Uri.fromFile(output).toString()
      } catch (error: Throwable) {
        output.delete()
        throw error
      } finally {
        overlay?.recycle()
        job.listFiles()?.filter { it != output }?.forEach { it.delete() }
        if (!output.exists()) job.delete()
      }
    }
  }

  private fun clipped(file: File, milliseconds: Long) = MediaItem.Builder().setUri(Uri.fromFile(file))
    .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setStartPositionMs(0).setEndPositionMs(milliseconds).build()).build()

  private fun duration(file: File, audio: Boolean): Long {
    val reader = MediaMetadataRetriever()
    try {
      reader.setDataSource(file.path)
      val key = if (audio) MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO else MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO
      require(reader.extractMetadata(key) == "yes") { if (audio) "The song audio could not be prepared." else "This song has no Story video." }
      return requireNotNull(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull())
    } finally { reader.release() }
  }

  private suspend fun download(uri: String, destination: File, maximumBytes: Long): File {
    val url = URL(uri)
    require(url.protocol == "https" || (url.protocol == "http" && context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0)) { "Story media requires HTTPS." }
    val connection = url.openConnection() as HttpURLConnection
    try {
      connection.connectTimeout = 20_000; connection.readTimeout = 20_000
      require(connection.responseCode in 200..299 && connection.contentLengthLong <= maximumBytes) { "The Story media could not be downloaded." }
      connection.inputStream.use { input -> destination.outputStream().use { output ->
        val buffer = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
          coroutineContext.ensureActive()
          val read = input.read(buffer)
          if (read == -1) break
          total += read
          require(total <= maximumBytes) { "The Story media is too large." }
          output.write(buffer, 0, read)
        }
      } }
      return destination
    } finally { connection.disconnect() }
  }

  private suspend fun export(composition: Composition, output: File) = withContext(Dispatchers.Main) {
    var transformer: Transformer? = null
    try {
      suspendCancellableCoroutine { continuation ->
        transformer = Transformer.Builder(context)
          .setVideoMimeType(MimeTypes.VIDEO_H264).setAudioMimeType(MimeTypes.AUDIO_AAC)
          .setEncoderFactory(DefaultEncoderFactory.Builder(context).setEnableFallback(false).build())
          .addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, result: ExportResult) {
              if (continuation.isActive) continuation.resume(Unit)
            }
            override fun onError(composition: Composition, result: ExportResult, exception: ExportException) {
              if (continuation.isActive) continuation.resumeWithException(exception)
            }
          }).build()
        transformer!!.start(composition, output.path)
      }
    } finally { transformer?.cancel() }
  }

  fun release(uri: String) {
    val parsed = Uri.parse(uri)
    if (parsed.scheme != "file") return
    val file = File(parsed.path ?: return).canonicalFile
    if (file.name == "story.mp4" && file.parentFile?.parentFile == folder.canonicalFile) file.parentFile?.deleteRecursively()
  }

  companion object {
    fun validateFrame(frame: List<Double>) {
      require(frame.size == 5 && frame.all { it.isFinite() } && frame[0] >= 0 && frame[1] >= 0 && frame[2] > 0 && frame[3] > 0 &&
        frame[0] + frame[2] <= 1080 && frame[1] + frame[3] <= 1920 && frame[4] >= 0 && frame[4] <= minOf(frame[2], frame[3]) / 2) { "The sharing card is still loading. Please try again." }
    }
  }
}

@UnstableApi
private class CoverPlacement(frame: List<Double>) : GlMatrixTransformation {
  private val matrix = FloatArray(16).also {
    Matrix.setIdentityM(it, 0)
    Matrix.translateM(it, 0, (2 * (frame[0] + frame[2] / 2) / 1080 - 1).toFloat(), (1 - 2 * (frame[1] + frame[3] / 2) / 1920).toFloat(), 0f)
    Matrix.scaleM(it, 0, (frame[2] / 1080).toFloat(), (frame[3] / 1920).toFloat(), 1f)
  }
  override fun configure(inputWidth: Int, inputHeight: Int) = Size(1080, 1920)
  override fun getGlMatrixArray(presentationTimeUs: Long) = matrix
}
