package com.theaterfullday.app.util

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sin
import kotlin.random.Random

enum class StageSoundId(
    val wireValue: String,
    val label: String,
    val description: String
) {
    STAGE_CHIME(
        "stage-chime",
        "Bel Panggung",
        "Lonceng tiga nada khas panggilan sebelum tirai naik"
    ),
    CLAPPER_CUE(
        "clapper-cue",
        "Ketukan Clapper",
        "Bunyi clapperboard & cue kru belakang panggung"
    ),
    GONG_CUE(
        "gong-cue",
        "Gong Pembuka",
        "Gema gong hangat penanda dimulainya pertunjukan"
    );

    companion object {
        fun fromWire(raw: String?): StageSoundId =
            entries.firstOrNull { it.wireValue == raw } ?: STAGE_CHIME
    }
}

data class StageSoundSettings(
    val enabled: Boolean = true,
    val soundId: StageSoundId = StageSoundId.STAGE_CHIME
)

object StageSoundPlayer {
    private const val SAMPLE_RATE = 44100

    suspend fun play(soundId: StageSoundId) {
        withContext(Dispatchers.Default) {
            runCatching {
                val samples = when (soundId) {
                    StageSoundId.STAGE_CHIME -> synthesizeChime()
                    StageSoundId.CLAPPER_CUE -> synthesizeClapper()
                    StageSoundId.GONG_CUE -> synthesizeGong()
                }
                val bufferBytes = samples.size * 2
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(SAMPLE_RATE)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(bufferBytes)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build()

                track.write(samples, 0, samples.size)
                track.play()
                val durationMs = (samples.size * 1000L) / SAMPLE_RATE + 100L
                Thread.sleep(durationMs)
                track.stop()
                track.release()
            }
        }
    }

    private fun mixTone(
        buffer: DoubleArray,
        startSec: Double,
        durationSec: Double,
        freqStart: Double,
        freqEnd: Double = freqStart,
        triangle: Boolean = false,
        peakGain: Double
    ) {
        val startIdx = (startSec * SAMPLE_RATE).toInt().coerceAtLeast(0)
        val count = (durationSec * SAMPLE_RATE).toInt().coerceAtLeast(1)
        val attackCount = (0.015 * SAMPLE_RATE).toInt().coerceAtLeast(1)
        var phase = 0.0
        for (i in 0 until count) {
            val outIdx = startIdx + i
            if (outIdx >= buffer.size) break
            val tNorm = i.toDouble() / count.toDouble()
            val freq = if (freqEnd != freqStart) {
                freqStart * exp(tNorm * ln(freqEnd / freqStart))
            } else {
                freqStart
            }
            phase += 2.0 * PI * freq / SAMPLE_RATE
            val wave = if (triangle) {
                val cycle = (phase / (2.0 * PI)) % 1.0
                if (cycle < 0.25) cycle * 4.0
                else if (cycle < 0.75) 2.0 - cycle * 4.0
                else cycle * 4.0 - 4.0
            } else {
                sin(phase)
            }
            val env = if (i < attackCount) {
                i.toDouble() / attackCount.toDouble()
            } else {
                exp(-4.5 * ((i - attackCount).toDouble() / (count - attackCount).coerceAtLeast(1)))
            }
            buffer[outIdx] += wave * peakGain * env
        }
    }

    private fun toPcm16(buffer: DoubleArray): ShortArray =
        ShortArray(buffer.size) { i ->
            val clamped = buffer[i].coerceIn(-0.98, 0.98)
            (clamped * Short.MAX_VALUE).toInt().toShort()
        }

    private fun synthesizeChime(): ShortArray {
        val buf = DoubleArray((0.72 * SAMPLE_RATE).toInt())
        mixTone(buf, 0.0, 0.28, 659.25, triangle = true, peakGain = 0.26)
        mixTone(buf, 0.11, 0.30, 830.61, triangle = true, peakGain = 0.26)
        mixTone(buf, 0.22, 0.45, 987.77, triangle = false, peakGain = 0.30)
        return toPcm16(buf)
    }

    private fun synthesizeClapper(): ShortArray {
        val buf = DoubleArray((0.36 * SAMPLE_RATE).toInt())
        val burstLen = (0.045 * SAMPLE_RATE).toInt()
        for (i in 0 until burstLen) {
            val noise = (Random.nextDouble() * 2.0 - 1.0)
            buf[i] += noise * 0.36 * exp(-i / (SAMPLE_RATE * 0.01))
        }
        mixTone(buf, 0.0, 0.075, 320.0, 140.0, triangle = true, peakGain = 0.28)
        mixTone(buf, 0.09, 0.22, 880.0, triangle = false, peakGain = 0.24)
        return toPcm16(buf)
    }

    private fun synthesizeGong(): ShortArray {
        val buf = DoubleArray((1.0 * SAMPLE_RATE).toInt())
        mixTone(buf, 0.0, 0.95, 146.83, 142.0, triangle = false, peakGain = 0.38)
        mixTone(buf, 0.01, 0.78, 220.0, triangle = true, peakGain = 0.18)
        mixTone(buf, 0.02, 0.60, 293.66, triangle = false, peakGain = 0.12)
        return toPcm16(buf)
    }
}
