package com.theaterfullday.app.util

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

data class RecordedAudioNote(
    val dataUrl: String,
    val durationSec: Int
)

class AudioNoteManager(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var recordingFile: File? = null
    private var recordingStartMs: Long = 0L

    private var player: MediaPlayer? = null
    private var playingMessageId: String? = null

    fun startRecording(): Result<Unit> = runCatching {
        stopRecordingInternal(deleteFile = true)
        val dir = File(context.cacheDir, "voice_notes").apply { mkdirs() }
        val file = File(dir, "rec_${System.currentTimeMillis()}.m4a")
        val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(context)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        try {
            mr.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioSamplingRate(22050)
                setAudioEncodingBitRate(24_000)
                setAudioChannels(1)
                setOutputFile(file.absolutePath)
                prepare()
                start()
            }
            recorder = mr
            recordingFile = file
            recordingStartMs = System.currentTimeMillis()
        } catch (t: Throwable) {
            runCatching { mr.release() }
            file.delete()
            throw t
        }
    }

    suspend fun stopRecordingAndEncode(): Result<RecordedAudioNote> = withContext(Dispatchers.IO) {
        runCatching {
            val file = recordingFile ?: error("Rekaman suara belum dimulai.")
            val elapsedSec = ((System.currentTimeMillis() - recordingStartMs) / 1000L)
                .toInt()
                .coerceIn(1, 120)
            stopRecordingInternal(deleteFile = false)
            if (!file.exists() || file.length() <= 0L) {
                error("Rekaman suara kosong.")
            }
            val bytes = file.readBytes()
            file.delete()
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val dataUrl = "data:audio/mp4;base64,$base64"
            if (dataUrl.length > 445_000) {
                error("Durasi rekaman suara melebihi kapasitas pesan.")
            }
            RecordedAudioNote(dataUrl = dataUrl, durationSec = elapsedSec)
        }
    }

    fun cancelRecording() {
        stopRecordingInternal(deleteFile = true)
    }

    private fun stopRecordingInternal(deleteFile: Boolean) {
        recorder?.let { mr ->
            runCatching { mr.stop() }
            runCatching { mr.release() }
        }
        recorder = null
        if (deleteFile) {
            recordingFile?.delete()
        }
        recordingFile = null
    }

    fun togglePlayback(
        messageId: String,
        audioDataUrl: String,
        onStateChanged: (playingId: String?) -> Unit
    ) {
        if (playingMessageId == messageId && player?.isPlaying == true) {
            stopPlayback()
            onStateChanged(null)
            return
        }

        stopPlayback()
        val base64 = audioDataUrl.substringAfter("base64,", "")
        if (base64.isEmpty()) {
            onStateChanged(null)
            return
        }

        var mp: MediaPlayer? = null
        runCatching {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            val dir = File(context.cacheDir, "voice_notes").apply { mkdirs() }
            val tempFile = File(dir, "play_${messageId.hashCode()}.m4a")
            tempFile.writeBytes(bytes)

            mp = MediaPlayer().apply {
                setAudioAttributes(
                    android.media.AudioAttributes.Builder()
                        .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
                        .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                setDataSource(tempFile.absolutePath)
                setOnCompletionListener {
                    stopPlayback()
                    onStateChanged(null)
                }
                setOnErrorListener { _, _, _ ->
                    stopPlayback()
                    onStateChanged(null)
                    true
                }
                prepare()
                start()
            }
            player = mp
            playingMessageId = messageId
            onStateChanged(messageId)
        }.onFailure {
            runCatching { mp?.release() }
            stopPlayback()
            onStateChanged(null)
        }
    }

    fun stopPlayback() {
        player?.let { mp ->
            runCatching { if (mp.isPlaying) mp.stop() }
            runCatching { mp.release() }
        }
        player = null
        playingMessageId = null
    }

    fun release() {
        cancelRecording()
        stopPlayback()
    }
}
