package com.theaterfullday.app.util

import com.theaterfullday.app.model.ChatMessage
import com.theaterfullday.app.model.ReportReason
import com.theaterfullday.app.model.StageAttendee
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object ChatLogic {
    private const val PIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    private val random = SecureRandom()

    const val PANGGUNG_UTAMA_ID = "panggung-utama"
    const val MAX_SHARED_FILE_BYTES = 5L * 1024L * 1024L // 5 MB via Firestore chunked transfer
    const val MAX_INLINE_FILE_BYTES = 550 * 1024 // 550 KB single doc base64
    const val CHUNK_RAW_BYTES = 450 * 1024 // 450 KB per Firestore chunk
    const val MAX_CHUNKS = 16
    const val MAX_AVATAR_URL_LENGTH = 150_000
    const val MAX_AVATAR_HTTPS_LENGTH = 2_000
    const val TYPING_EXPIRY_MS = 6_000L
    const val STAGE_PRESENCE_EXPIRY_MS = 75_000L

    private val PIN_REGEX = Regex("^[A-Z0-9]{8}$")
    private val NON_ALNUM_REGEX = Regex("[^A-Z0-9]")
    private val DATA_IMAGE_REGEX = Regex("^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$")

    val QUICK_STATUSES = listOf(
        "Lagi santai",
        "Sibuk kerja",
        "Nonton pertunjukan",
        "Lagi dengerin musik",
        "Di perjalanan"
    )

    fun generatePin(length: Int = 8): String {
        val sb = StringBuilder(length)
        repeat(length) {
            sb.append(PIN_ALPHABET[random.nextInt(PIN_ALPHABET.length)])
        }
        return sb.toString()
    }

    fun normalizePin(raw: String): String =
        raw.trim().uppercase(Locale.ROOT).replace(NON_ALNUM_REGEX, "")

    fun isValidPin(raw: String): Boolean =
        PIN_REGEX.matches(raw.trim().uppercase(Locale.ROOT))

    fun getPrivateChatId(uid1: String, uid2: String): String {
        val a = uid1.trim()
        val b = uid2.trim()
        require(a.isNotEmpty() && b.isNotEmpty()) { "UID pengguna tidak valid." }
        require(a != b) { "Tidak dapat membuat chat pribadi dengan diri sendiri." }
        return listOf(a, b).sorted().joinToString("_")
    }

    fun getFriendRequestId(fromUid: String, toUid: String): String {
        val from = fromUid.trim()
        val to = toUid.trim()
        require(from.isNotEmpty() && to.isNotEmpty()) { "UID permintaan pertemanan tidak valid." }
        require(from != to) { "Tidak dapat mengirim permintaan pertemanan ke diri sendiri." }
        return "${from}_${to}"
    }

    fun validateStatusText(raw: String): String =
        raw.trim().take(140)

    fun validateMessageText(raw: String): Result<String> {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            return Result.failure(IllegalArgumentException("Pesan tidak boleh kosong."))
        }
        if (trimmed.length > 2000) {
            return Result.failure(IllegalArgumentException("Pesan maksimal 2000 karakter."))
        }
        return Result.success(trimmed)
    }

    fun validateAvatarPhotoUrl(raw: String): Result<String> {
        val clean = raw.trim()
        if (clean.isEmpty()) return Result.success("")
        if (clean.startsWith("https://")) {
            return if (clean.length > MAX_AVATAR_HTTPS_LENGTH) {
                Result.failure(IllegalArgumentException("URL foto profil terlalu panjang."))
            } else {
                Result.success(clean)
            }
        }
        if (DATA_IMAGE_REGEX.matches(clean)) {
            return if (clean.length > MAX_AVATAR_URL_LENGTH) {
                Result.failure(IllegalArgumentException("Ukuran foto profil melebihi batas setelah dikompresi."))
            } else {
                Result.success(clean)
            }
        }
        return Result.failure(IllegalArgumentException("Format foto profil tidak didukung. Gunakan JPG, PNG, atau WebP."))
    }

    fun validateReportInput(reason: ReportReason, details: String): Result<String> {
        val cleanDetails = details.trim()
        if (cleanDetails.length > 500) {
            return Result.failure(IllegalArgumentException("Keterangan laporan maksimal 500 karakter."))
        }
        if (reason == ReportReason.OTHER && cleanDetails.length < 5) {
            return Result.failure(IllegalArgumentException("Jelaskan alasan pelaporan minimal 5 karakter."))
        }
        return Result.success(cleanDetails)
    }

    fun formatTimeLabel(timestampMs: Long): String {
        if (timestampMs <= 0L) return ""
        val sdf = SimpleDateFormat("HH:mm", Locale.getDefault())
        return sdf.format(Date(timestampMs))
    }

    fun formatFileSize(bytes: Long): String {
        if (bytes <= 0L) return "0 B"
        if (bytes < 1024L) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024.0) {
            return if (kb >= 100.0) "${kb.toInt()} KB" else String.format(Locale.US, "%.1f KB", kb)
        }
        val mb = kb / 1024.0
        return String.format(Locale.US, "%.1f MB", mb)
    }

    fun getFileExtensionLabel(fileName: String, mime: String?): String {
        val ext = fileName.trim().substringAfterLast('.', "")
            .uppercase(Locale.ROOT)
            .replace(NON_ALNUM_REGEX, "")
        if (ext.isNotEmpty() && ext.length <= 6) return ext
        val sub = mime?.substringAfter('/', "")
            ?.uppercase(Locale.ROOT)
            ?.replace(NON_ALNUM_REGEX, "")
        if (!sub.isNullOrEmpty() && sub.length <= 6) return sub
        return "FILE"
    }

    fun getUnreadRecipientMessageIds(
        messages: List<ChatMessage>,
        viewerUid: String,
        isGroup: Boolean
    ): List<String> {
        if (isGroup || viewerUid.isBlank()) return emptyList()
        return messages
            .filter { it.uid != viewerUid && !it.read }
            .map { it.id }
            .filter { it.isNotBlank() }
    }

    fun filterActiveStageAttendees(
        attendees: List<StageAttendee>,
        viewerUid: String,
        blockedUids: Set<String>,
        friendUids: Set<String>,
        nowMs: Long = System.currentTimeMillis()
    ): List<StageAttendee> {
        return attendees
            .filter { item ->
                item.online &&
                    !blockedUids.contains(item.uid) &&
                    item.lastActiveAtMs > 0L &&
                    (nowMs - item.lastActiveAtMs) <= STAGE_PRESENCE_EXPIRY_MS
            }
            .sortedWith(
                compareBy<StageAttendee>(
                    { if (it.uid == viewerUid) 0 else 1 },
                    { if (friendUids.contains(it.uid)) 0 else 1 },
                    { it.name.lowercase(Locale.forLanguageTag("id")) }
                )
            )
    }
}
