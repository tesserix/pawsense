package expo.modules.petsound

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.tensorflow.lite.Interpreter
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val RATE = 16000
private const val WINDOW = 15360 // 960 ms of mono PCM
private const val HOP = WINDOW / 2

class PetSoundModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PetSound")
    AsyncFunction("analyze") { name: String, duration: Int ->
      require(name.matches(Regex("paw-[0-9]+-[0-9]+")) && duration in 5000..30000)
      val context = requireNotNull(appContext.reactContext)
      val file = File(context.cacheDir, "Audio/$name.m4a")
      require(file.length() in 1L..1_000_000L)
      val samples = decode(file)
      val model = context.assets.open("paw-yamnet.tflite").use { it.readBytes() }
      val buffer = ByteBuffer.allocateDirect(model.size).order(ByteOrder.nativeOrder())
      buffer.put(model)
      buffer.rewind()
      Interpreter(buffer, Interpreter.Options().setNumThreads(2)).use { classifier ->
        require(classifier.getInputTensor(0).numElements() == WINDOW)
        require(classifier.getOutputTensor(0).numElements() == 521)
        val input = ByteBuffer.allocateDirect(WINDOW * 4).order(ByteOrder.nativeOrder())
        val output = ByteBuffer.allocateDirect(521 * 4).order(ByteOrder.nativeOrder())
        val windows = mutableListOf<Map<String, Any>>()
        val last = minOf(samples.size, duration * RATE / 1000) - WINDOW
        for (start in 0..last step HOP) {
          input.rewind()
          input.asFloatBuffer().put(samples, start, WINDOW)
          output.rewind()
          classifier.run(input, output)
          output.rewind()
          val scores = output.asFloatBuffer()
          // AudioSet label 70 is Bark. Generic Dog (69) is not enough.
          windows.add(mapOf(
            "startMs" to start * 1000 / RATE,
            "endMs" to (start + WINDOW) * 1000 / RATE,
            "bark" to scores[70].toDouble(),
            "speech" to maxOf(scores[0], scores[1], scores[2], scores[65]).toDouble()
          ))
        }
        windows
      }
    }
  }
}

// Only decode our own bounded AAC recording. Reject device format substitutions.
private fun decode(file: File): FloatArray {
  val extractor = MediaExtractor()
  try {
    extractor.setDataSource(file.absolutePath)
    require(extractor.trackCount == 1)
    extractor.selectTrack(0)
    val format = extractor.getTrackFormat(0)
    val mime = MediaFormat.MIMETYPE_AUDIO_AAC
    require(format.getString(MediaFormat.KEY_MIME) == mime)
    val decoder = MediaCodec.createDecoderByType(mime)
    try {
      decoder.configure(format, null, null, 0)
      decoder.start()
      val info = MediaCodec.BufferInfo()
      val pcm = FloatArray(RATE * 31)
      val deadline = SystemClock.elapsedRealtime() + 8000
      var size = 0
      var finished = false
      while (SystemClock.elapsedRealtime() < deadline) {
        if (!finished) {
          val index = decoder.dequeueInputBuffer(5000)
          if (index >= 0) {
            val count = extractor.readSampleData(requireNotNull(decoder.getInputBuffer(index)), 0)
            finished = count < 0
            if (finished) {
              decoder.queueInputBuffer(index, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            } else {
              decoder.queueInputBuffer(index, 0, count, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }
        val index = decoder.dequeueOutputBuffer(info, 5000)
        if (index < 0) continue
        if (info.size > 0) {
          val out = decoder.getOutputFormat(index)
          require(out.getInteger(MediaFormat.KEY_SAMPLE_RATE) == RATE)
          require(out.getInteger(MediaFormat.KEY_CHANNEL_COUNT) == 1)
          require(!out.containsKey(MediaFormat.KEY_PCM_ENCODING) ||
            out.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_16BIT)
          val data = requireNotNull(decoder.getOutputBuffer(index)).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
          require(data.remaining() <= pcm.size - size)
          while (data.hasRemaining()) pcm[size++] = data.get() / 32768f
        }
        decoder.releaseOutputBuffer(index, false)
        if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return pcm.copyOf(size)
      }
      error("Audio decoder timed out")
    } finally {
      decoder.release()
    }
  } finally {
    extractor.release()
  }
}
