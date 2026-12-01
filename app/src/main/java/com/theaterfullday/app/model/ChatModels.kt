package com.theaterfullday.app.model

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.PropertyName
import com.google.firebase.firestore.ServerTimestamp

enum class MessageType(val wireValue: String) {
    TEXT("text"),
    IMAGE("image"),
    FILE("file"),
    AUDIO("audio");

    companion object {
        fun fromWire(raw: String?): MessageType =
            entries.firstOrNull { it.wireValue == raw } ?: TEXT
    }
}

enum class CallStatus(val wireValue: String) {
    RINGING("ringing"),
    ACTIVE("active"),
    ENDED("ended"),
    DECLINED("declined"),
    MISSED("missed");

    companion object {
        fun fromWire(raw: String?): CallStatus =
            entries.firstOrNull { it.wireValue == raw } ?: ENDED
    }
}

enum class ReportReason(val wireValue: String, val label: String) {
    SPAM("spam", "Spam atau promosi tidak diinginkan"),
    HARASSMENT("harassment", "Pelecehan atau perundungan"),
    INAPPROPRIATE("inappropriate", "Konten tidak pantas"),
    OTHER("other", "Pelanggaran lainnya");

    companion object {
        fun fromWire(raw: String?): ReportReason =
            entries.firstOrNull { it.wireValue == raw } ?: OTHER
    }
}

enum class VideoPlatform(val wireValue: String, val label: String) {
    YOUTUBE("youtube", "YouTube"),
    TIKTOK("tiktok", "TikTok"),
    INSTAGRAM("instagram", "Instagram");

    companion object {
        fun fromWire(raw: String?): VideoPlatform? =
            entries.firstOrNull { it.wireValue == raw }
    }
}

enum class VideoKind(val wireValue: String) {
    VIDEO("video"),
    SHORTS("shorts"),
    REEL("reel"),
    POST("post");

    companion object {
        fun fromWire(raw: String?): VideoKind? =
            entries.firstOrNull { it.wireValue == raw }
    }
}

@Keep
@IgnoreExtraProperties
data class UserProfileDoc(
    @DocumentId val id: String = "",
    val uid: String = "",
    val name: String = "Penonton",
    val status: String = "",
    val pin: String? = null,
    val photoUrl: String? = null,
    val online: Boolean = false,
    @ServerTimestamp val lastSeen: Timestamp? = null,
    @ServerTimestamp val createdAt: Timestamp? = null
)

data class UserProfile(
    val uid: String = "",
    val name: String = "Penonton",
    val status: String = "",
    val pin: String? = null,
    val photoUrl: String? = null,
    val online: Boolean = false,
    val lastSeenMs: Long = 0L,
    val createdAtMs: Long = 0L
)

data class FriendContact(
    val uid: String = "",
    val name: String = "Teman",
    val status: String = "",
    val pin: String? = null,
    val photoUrl: String? = null,
    val online: Boolean = false,
    val lastSeenMs: Long = 0L,
    val addedAtMs: Long = 0L
)

@Keep
@IgnoreExtraProperties
data class ChatMessageDoc(
    @DocumentId val id: String = "",
    val uid: String = "",
    val senderName: String = "Pengguna",
    val type: String = "text",
    val text: String? = null,
    val image: String? = null,
    val fileName: String? = null,
    val fileMime: String? = null,
    val fileSize: Long? = null,
    val fileUrl: String? = null,
    val fileData: String? = null,
    val fileId: String? = null,
    val fileChunkCount: Long? = null,
    val audioData: String? = null,
    val audioDurationSec: Double? = null,
    val read: Boolean? = null,
    @ServerTimestamp val createdAt: Timestamp? = null
)

data class ChatMessage(
    val id: String = "",
    val uid: String = "",
    val senderName: String = "Pengguna",
    val type: MessageType = MessageType.TEXT,
    val text: String? = null,
    val image: String? = null,
    val fileName: String? = null,
    val fileMime: String? = null,
    val fileSize: Long? = null,
    val fileUrl: String? = null,
    val fileData: String? = null,
    val fileId: String? = null,
    val fileChunkCount: Int? = null,
    val audioData: String? = null,
    val audioDurationSec: Int? = null,
    val read: Boolean = false,
    val createdAtMs: Long = 0L
)

@Keep
@IgnoreExtraProperties
data class TypingStatusDoc(
    @DocumentId val id: String = "",
    val uid: String = "",
    @get:PropertyName("isTyping")
    @PropertyName("isTyping")
    val isTyping: Boolean = false,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

data class TypingStatus(
    val uid: String = "",
    val isTyping: Boolean = false,
    val updatedAtMs: Long = 0L
)

data class BlockedUser(
    val uid: String = "",
    val blockedName: String = "Pengguna",
    val blockedAtMs: Long = 0L
)

data class FriendRequest(
    val id: String = "",
    val fromUid: String = "",
    val toUid: String = "",
    val fromName: String = "Pengguna",
    val fromStatus: String = "",
    val fromPhotoUrl: String? = null,
    val toPin: String = "",
    val createdAtMs: Long = 0L
)

sealed interface SendFriendRequestResult {
    data class Sent(val uid: String, val pin: String) : SendFriendRequestResult
    data class Accepted(val uid: String, val name: String) : SendFriendRequestResult
}

data class StatusPost(
    val id: String = "",
    val uid: String = "",
    val authorName: String = "Pengguna",
    val authorPhotoUrl: String? = null,
    val text: String = "",
    val videoUrl: String? = null,
    val videoPlatform: VideoPlatform? = null,
    val videoId: String? = null,
    val videoKind: VideoKind? = null,
    val createdAtMs: Long = 0L
)

data class StageAttendee(
    val uid: String = "",
    val name: String = "Penonton",
    val status: String = "",
    val photoUrl: String? = null,
    val online: Boolean = false,
    val lastActiveAtMs: Long = 0L
)

data class CallSdp(
    val type: String = "offer",
    val sdp: String = ""
)

data class CallSession(
    val id: String = "",
    val callerUid: String = "",
    val callerName: String = "Penonton",
    val callerPhotoUrl: String? = null,
    val calleeUid: String = "",
    val calleeName: String = "Teman",
    val calleePhotoUrl: String? = null,
    val chatId: String = "",
    val status: CallStatus = CallStatus.RINGING,
    val offer: CallSdp = CallSdp(),
    val answer: CallSdp? = null,
    val createdAtMs: Long = 0L,
    val updatedAtMs: Long = 0L
)

sealed interface ActiveChatTarget {
    val chatId: String
    val title: String
    val isGroup: Boolean

    data object PanggungUtama : ActiveChatTarget {
        override val chatId: String = "panggung-utama"
        override val title: String = "Panggung Utama"
        override val isGroup: Boolean = true
    }

    data class Direct(
        override val chatId: String,
        override val title: String,
        val friendUid: String
    ) : ActiveChatTarget {
        override val isGroup: Boolean = false
    }
}

enum class MainSection {
    HOME,
    CHAT,
    STATUS,
    PROFILE
}

enum class LegalTab(val label: String) {
    PRIVACY("Privasi"),
    TERMS("Ketentuan"),
    DELETION("Hapus Akun")
}
