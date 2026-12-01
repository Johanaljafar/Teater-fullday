package com.theaterfullday.app.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class PickedAttachmentFile(
    val fileName: String,
    val mimeType: String,
    val bytes: ByteArray
)

object ImageCompressor {
    private const val MAX_CHAT_IMAGE_DATA_URL_LEN = 430_000
    private const val MAX_AVATAR_DATA_URL_LEN = 145_000

    suspend fun compressChatImageToDataUrl(context: Context, uri: Uri): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val bitmap = decodeAndOrientBitmap(context, uri, maxDim = 1280)
                    ?: error("Gagal membaca gambar yang dipilih.")
                val dataUrl = compressWithQualities(
                    bitmap = bitmap,
                    qualities = intArrayOf(82, 72, 62, 50, 40, 32),
                    maxDataUrlLength = MAX_CHAT_IMAGE_DATA_URL_LEN
                )
                bitmap.recycle()
                dataUrl ?: error("Ukuran foto terlalu besar untuk dikirim.")
            }
        }

    suspend fun compressAvatarToDataUrl(context: Context, uri: Uri): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val rawBitmap = decodeAndOrientBitmap(context, uri, maxDim = 512)
                    ?: error("Gagal membaca foto profil.")
                val square = centerCropAndScale(rawBitmap, 256)
                if (square !== rawBitmap) rawBitmap.recycle()
                val dataUrl = compressWithQualities(
                    bitmap = square,
                    qualities = intArrayOf(84, 72, 60, 48, 36),
                    maxDataUrlLength = MAX_AVATAR_DATA_URL_LEN
                )
                square.recycle()
                dataUrl ?: error("Foto profil terlalu besar setelah dikompresi.")
            }
        }

    fun decodeDataUrlBitmap(dataUrl: String): Bitmap? {
        if (!dataUrl.startsWith("data:image/")) return null
        val base64 = dataUrl.substringAfter("base64,", "")
        if (base64.isEmpty()) return null
        return runCatching {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }.getOrNull()
    }

    suspend fun readAttachmentFromUri(context: Context, uri: Uri): Result<PickedAttachmentFile> =
        withContext(Dispatchers.IO) {
            runCatching {
                val resolver = context.contentResolver
                var fileName = "lampiran"
                var fileSize = -1L
                resolver.query(uri, null, null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                        if (nameIdx >= 0) fileName = cursor.getString(nameIdx) ?: fileName
                        if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) fileSize = cursor.getLong(sizeIdx)
                    }
                }
                if (fileSize > ChatLogic.MAX_SHARED_FILE_BYTES) {
                    error("Ukuran file maksimal 5 MB untuk dikirim melalui chat.")
                }
                val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: error("Tidak dapat membaca isi file yang dipilih.")
                if (bytes.isEmpty()) {
                    error("File kosong tidak dapat dikirim.")
                }
                if (bytes.size.toLong() > ChatLogic.MAX_SHARED_FILE_BYTES) {
                    error("Ukuran file (${ChatLogic.formatFileSize(bytes.size.toLong())}) melebihi batas 5 MB.")
                }
                val mime = resolver.getType(uri)?.take(120) ?: "application/octet-stream"
                PickedAttachmentFile(
                    fileName = fileName.trim().take(160).ifEmpty { "lampiran" },
                    mimeType = mime,
                    bytes = bytes
                )
            }
        }

    suspend fun openOrShareBytes(
        context: Context,
        fileName: String,
        mimeType: String,
        bytes: ByteArray
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val dir = File(context.cacheDir, "shared_files").apply { mkdirs() }
            val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]+"), "_").ifEmpty { "lampiran" }
            val outFile = File(dir, safeName)
            outFile.writeBytes(bytes)
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                outFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, mimeType.ifBlank { "*/*" })
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(intent, fileName).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)
        }
    }

    fun splitBytesIntoBase64Chunks(bytes: ByteArray): List<String> {
        val chunks = mutableListOf<String>()
        var offset = 0
        while (offset < bytes.size) {
            val end = min(offset + ChatLogic.CHUNK_RAW_BYTES, bytes.size)
            val slice = bytes.copyOfRange(offset, end)
            chunks.add(Base64.encodeToString(slice, Base64.NO_WRAP))
            offset = end
        }
        return chunks
    }

    private fun decodeAndOrientBitmap(context: Context, uri: Uri, maxDim: Int): Bitmap? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

        var sampleSize = 1
        val largest = max(bounds.outWidth, bounds.outHeight)
        while (largest / sampleSize > maxDim * 2) {
            sampleSize *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val decoded = resolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opts)
        } ?: return null

        val orientation = resolver.openInputStream(uri)?.use { stream ->
            runCatching {
                ExifInterface(stream).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )
            }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
        } ?: ExifInterface.ORIENTATION_NORMAL

        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
        }

        val oriented = if (!matrix.isIdentity) {
            Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
                .also { if (it !== decoded) decoded.recycle() }
        } else {
            decoded
        }

        val scale = min(1f, maxDim.toFloat() / max(oriented.width, oriented.height).toFloat())
        return if (scale < 0.99f) {
            val targetW = (oriented.width * scale).roundToInt().coerceAtLeast(1)
            val targetH = (oriented.height * scale).roundToInt().coerceAtLeast(1)
            Bitmap.createScaledBitmap(oriented, targetW, targetH, true).also {
                if (it !== oriented) oriented.recycle()
            }
        } else {
            oriented
        }
    }

    private fun centerCropAndScale(source: Bitmap, targetSize: Int): Bitmap {
        val size = min(source.width, source.height)
        val x = (source.width - size) / 2
        val y = (source.height - size) / 2
        val cropped = Bitmap.createBitmap(source, x, y, size, size)
        val scaled = Bitmap.createScaledBitmap(cropped, targetSize, targetSize, true)
        if (scaled !== cropped) cropped.recycle()
        return scaled
    }

    private fun compressWithQualities(
        bitmap: Bitmap,
        qualities: IntArray,
        maxDataUrlLength: Int
    ): String? {
        for (q in qualities) {
            val baos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, q, baos)
            val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
            val dataUrl = "data:image/jpeg;base64,$b64"
            if (dataUrl.length <= maxDataUrlLength) {
                return dataUrl
            }
        }
        return null
    }
}
