package com.theaterfullday.app.util

import android.net.Uri
import com.theaterfullday.app.model.VideoKind
import com.theaterfullday.app.model.VideoPlatform
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ParsedSocialVideo(
    val platform: VideoPlatform,
    val videoId: String,
    val kind: VideoKind,
    val canonicalUrl: String,
    val isVertical: Boolean,
    val platformLabel: String
)

data class StatusPostValidation(
    val valid: Boolean,
    val text: String,
    val video: ParsedSocialVideo? = null,
    val error: String? = null
)

object VideoEmbed {
    const val MAX_STATUS_POST_TEXT_LENGTH = 600
    const val MAX_STATUS_VIDEO_URL_LENGTH = 500

    private val YOUTUBE_ID_RE = Regex("^[a-zA-Z0-9_-]{11}$")
    private val TIKTOK_ID_RE = Regex("^\\d{8,25}$")
    private val INSTAGRAM_CODE_RE = Regex("^[a-zA-Z0-9_-]{5,32}$")
    private val URL_TOKEN_RE = Regex("https?://[^\\s<>\"{}|\\\\^`\\[\\]]+", RegexOption.IGNORE_CASE)
    private val BARE_SOCIAL_HOST_RE = Regex(
        "^(www\\.|m\\.)?(youtube\\.com|youtu\\.be|youtube-nocookie\\.com|tiktok\\.com|vt\\.tiktok\\.com|vm\\.tiktok\\.com|instagram\\.com)/.*",
        RegexOption.IGNORE_CASE
    )
    private val TIKTOK_SHORT_PATH_RE = Regex("^/t/[a-zA-Z0-9_-]+", RegexOption.IGNORE_CASE)

    private fun stripTrailingPunctuation(raw: String): String =
        raw.replace(Regex("[),.;!?]+$"), "")

    private fun normalizeCandidateUri(raw: String): Uri? {
        val trimmed = stripTrailingPunctuation(raw.trim())
        if (trimmed.isEmpty() || trimmed.length > MAX_STATUS_VIDEO_URL_LENGTH) return null
        val candidate = if (trimmed.startsWith("http://", true) || trimmed.startsWith("https://", true)) {
            trimmed
        } else if (BARE_SOCIAL_HOST_RE.matches(trimmed)) {
            "https://$trimmed"
        } else {
            return null
        }

        val uri = runCatching { Uri.parse(candidate) }.getOrNull() ?: return null
        val scheme = uri.scheme?.lowercase(Locale.ROOT)
        if (scheme != "https" && scheme != "http") return null
        if (uri.host.isNullOrBlank()) return null
        return uri
    }

    fun detectUnsupportedShortVideoUrl(raw: String): Boolean {
        val tokens = URL_TOKEN_RE.findAll(raw).map { it.value }.toList().ifEmpty { listOf(raw.trim()) }
        for (token in tokens) {
            val uri = normalizeCandidateUri(token) ?: continue
            val host = uri.host?.lowercase(Locale.ROOT) ?: continue
            val path = uri.path ?: ""
            if (host == "vt.tiktok.com" || host == "vm.tiktok.com" ||
                (host.endsWith("tiktok.com") && TIKTOK_SHORT_PATH_RE.containsMatchIn(path))
            ) {
                return true
            }
        }
        return false
    }

    fun parseSocialVideoUrl(rawUrl: String): ParsedSocialVideo? {
        val uri = normalizeCandidateUri(rawUrl) ?: return null
        val host = uri.host?.lowercase(Locale.ROOT) ?: return null
        val segments = uri.pathSegments.map { it.trim() }.filter { it.isNotEmpty() }

        // 1. YouTube & Shorts
        if (host in setOf(
                "youtu.be",
                "youtube.com",
                "www.youtube.com",
                "m.youtube.com",
                "youtube-nocookie.com",
                "www.youtube-nocookie.com"
            )
        ) {
            var videoId = ""
            var kind = VideoKind.VIDEO
            val first = segments.getOrNull(0)
            if (host == "youtu.be" && first != null) {
                videoId = first
            } else if (first == "watch") {
                videoId = uri.getQueryParameter("v")?.trim().orEmpty()
            } else if (first in setOf("shorts", "embed", "live") && segments.size > 1) {
                videoId = segments[1]
                if (first == "shorts") kind = VideoKind.SHORTS
            }
            if (YOUTUBE_ID_RE.matches(videoId)) {
                val canonical = if (kind == VideoKind.SHORTS) {
                    "https://www.youtube.com/shorts/$videoId"
                } else {
                    "https://www.youtube.com/watch?v=$videoId"
                }
                return ParsedSocialVideo(
                    platform = VideoPlatform.YOUTUBE,
                    videoId = videoId,
                    kind = kind,
                    canonicalUrl = canonical,
                    isVertical = kind == VideoKind.SHORTS,
                    platformLabel = if (kind == VideoKind.SHORTS) "YouTube Shorts" else "YouTube"
                )
            }
            return null
        }

        // 2. TikTok
        if (host in setOf("tiktok.com", "www.tiktok.com", "m.tiktok.com")) {
            var videoId = ""
            val videoIdx = segments.indexOfFirst { it.equals("video", ignoreCase = true) }
            if (videoIdx != -1 && segments.size > videoIdx + 1) {
                videoId = segments[videoIdx + 1]
            } else if (segments.getOrNull(0) == "embed" && segments.getOrNull(1) == "v2" && segments.size > 2) {
                videoId = segments[2]
            } else if (segments.getOrNull(0) == "player" && segments.getOrNull(1) == "v1" && segments.size > 2) {
                videoId = segments[2]
            }
            if (TIKTOK_ID_RE.matches(videoId)) {
                return ParsedSocialVideo(
                    platform = VideoPlatform.TIKTOK,
                    videoId = videoId,
                    kind = VideoKind.VIDEO,
                    canonicalUrl = "https://www.tiktok.com/video/$videoId",
                    isVertical = true,
                    platformLabel = "TikTok"
                )
            }
            return null
        }

        // 3. Instagram
        if (host in setOf("instagram.com", "www.instagram.com", "m.instagram.com")) {
            val first = segments.getOrNull(0)?.lowercase(Locale.ROOT).orEmpty()
            val second = segments.getOrNull(1).orEmpty()
            var routeType = ""
            var code = ""
            if (first in setOf("reel", "reels", "p", "tv")) {
                routeType = first
                code = second
            } else if (second.lowercase(Locale.ROOT) in setOf("reel", "reels", "p", "tv") && segments.size > 2) {
                routeType = second.lowercase(Locale.ROOT)
                code = segments[2]
            }
            if (INSTAGRAM_CODE_RE.matches(code)) {
                val isReel = routeType == "reel" || routeType == "reels" || routeType == "tv"
                val kind = if (isReel) VideoKind.REEL else VideoKind.POST
                val segment = if (isReel) "reel" else "p"
                return ParsedSocialVideo(
                    platform = VideoPlatform.INSTAGRAM,
                    videoId = code,
                    kind = kind,
                    canonicalUrl = "https://www.instagram.com/$segment/$code/",
                    isVertical = isReel,
                    platformLabel = if (isReel) "Instagram Reels" else "Instagram"
                )
            }
            return null
        }
        return null
    }

    fun extractSocialVideoFromText(text: String): ParsedSocialVideo? {
        for (match in URL_TOKEN_RE.findAll(text)) {
            val parsed = parseSocialVideoUrl(match.value)
            if (parsed != null) return parsed
        }
        return null
    }

    fun buildEmbedUrl(
        platform: VideoPlatform,
        videoId: String,
        kind: VideoKind?,
        autoplay: Boolean,
        muted: Boolean
    ): String {
        val auto = if (autoplay) "1" else "0"
        val mute = if (muted) "1" else "0"
        return when (platform) {
            VideoPlatform.YOUTUBE -> {
                if (!YOUTUBE_ID_RE.matches(videoId)) return ""
                "https://www.youtube.com/embed/$videoId?autoplay=$auto&mute=$mute&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=$videoId"
            }
            VideoPlatform.TIKTOK -> {
                if (!TIKTOK_ID_RE.matches(videoId)) return ""
                "https://www.tiktok.com/player/v1/$videoId?autoplay=$auto&muted=$mute&controls=1&loop=1&music_info=1&description=0"
            }
            VideoPlatform.INSTAGRAM -> {
                if (!INSTAGRAM_CODE_RE.matches(videoId)) return ""
                val seg = if (kind == VideoKind.REEL) "reel" else "p"
                "https://www.instagram.com/$seg/$videoId/embed/?autoplay=$auto&muted=$mute"
            }
        }
    }

    fun getYoutubeThumbnailUrl(videoId: String): String? =
        if (YOUTUBE_ID_RE.matches(videoId)) "https://i.ytimg.com/vi/$videoId/hqdefault.jpg" else null

    fun formatRelativeTimeId(timestampMs: Long, nowMs: Long = System.currentTimeMillis()): String {
        if (timestampMs <= 0L) return "Baru saja"
        val diffSec = ((nowMs - timestampMs) / 1000L).coerceAtLeast(0L)
        if (diffSec < 45L) return "Baru saja"
        val diffMin = diffSec / 60L
        if (diffMin < 60L) return "$diffMin mnt lalu"
        val diffHour = diffMin / 60L
        if (diffHour < 24L) return "$diffHour jam lalu"
        val diffDay = diffHour / 24L
        if (diffDay < 7L) return "$diffDay hari lalu"
        return SimpleDateFormat("d/M/yyyy", Locale.getDefault()).format(Date(timestampMs))
    }

    fun validateStatusPostInput(text: String, videoUrlInput: String): StatusPostValidation {
        val cleanText = text.trim()
        val cleanVideo = videoUrlInput.trim()

        if (cleanText.length > MAX_STATUS_POST_TEXT_LENGTH) {
            return StatusPostValidation(
                valid = false,
                text = cleanText.take(MAX_STATUS_POST_TEXT_LENGTH),
                error = "Teks status maksimal $MAX_STATUS_POST_TEXT_LENGTH karakter."
            )
        }

        var parsedVideo: ParsedSocialVideo? = null
        if (cleanVideo.isNotEmpty()) {
            parsedVideo = parseSocialVideoUrl(cleanVideo)
            if (parsedVideo == null) {
                if (detectUnsupportedShortVideoUrl(cleanVideo)) {
                    return StatusPostValidation(
                        valid = false,
                        text = cleanText,
                        error = "Gunakan tautan penuh tiktok.com/@nama/video/... (bukan tautan pendek vt.tiktok.com)."
                    )
                }
                return StatusPostValidation(
                    valid = false,
                    text = cleanText,
                    error = "Tautan video tidak dikenali. Gunakan tautan YouTube, TikTok, atau Instagram Reels/Post."
                )
            }
        } else if (cleanText.isNotEmpty()) {
            parsedVideo = extractSocialVideoFromText(cleanText)
        }

        if (cleanText.isEmpty() && parsedVideo == null) {
            return StatusPostValidation(
                valid = false,
                text = "",
                error = "Tulis status atau tempel tautan video YouTube, TikTok, atau Instagram terlebih dahulu."
            )
        }

        return StatusPostValidation(valid = true, text = cleanText, video = parsedVideo)
    }
}
