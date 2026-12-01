package com.theaterfullday.app.ui.screens

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlayCircleOutline
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material.icons.rounded.VolumeOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import coil.compose.AsyncImage
import com.theaterfullday.app.data.friendlyFirestoreMessage
import com.theaterfullday.app.model.StatusPost
import com.theaterfullday.app.model.VideoPlatform
import com.theaterfullday.app.ui.components.UserAvatar
import com.theaterfullday.app.ui.theme.StageAmber
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageError
import com.theaterfullday.app.ui.theme.StageErrorSoft
import com.theaterfullday.app.ui.theme.StageErrorSurface
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageInputBg
import com.theaterfullday.app.ui.theme.StageObsidian
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceDark
import com.theaterfullday.app.ui.theme.StageSurfaceElevated
import com.theaterfullday.app.ui.theme.StageSurfaceVariant
import com.theaterfullday.app.ui.theme.StageTextBody
import com.theaterfullday.app.ui.theme.StageTextMuted
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary
import com.theaterfullday.app.util.VideoEmbed
import com.theaterfullday.app.viewmodel.UiState
import kotlinx.coroutines.launch

@Composable
fun StatusFeedScreen(
    viewerUid: String,
    postsState: UiState<List<StatusPost>>,
    blockedUids: Set<String>,
    onBackMobile: (() -> Unit)?,
    onCreatePost: suspend (text: String, videoUrl: String) -> Result<Unit>,
    onDeletePost: suspend (postId: String) -> Result<Unit>,
    modifier: Modifier = Modifier
) {
    if (onBackMobile != null) {
        BackHandler { onBackMobile() }
    }

    val scope = rememberCoroutineScope()
    var statusText by remember { mutableStateOf("") }
    var videoUrlInput by remember { mutableStateOf("") }
    var isPublishing by remember { mutableStateOf(false) }
    var composerError by remember { mutableStateOf<String?>(null) }
    var globalMuted by remember { mutableStateOf(true) }
    var activeEmbedPostId by remember { mutableStateOf<String?>(null) }

    val liveValidation = remember(statusText, videoUrlInput) {
        if (statusText.isBlank() && videoUrlInput.isBlank()) null
        else VideoEmbed.validateStatusPostInput(statusText, videoUrlInput)
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(StageObsidian)
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(StageSurfaceDark)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (onBackMobile != null) {
                IconButton(
                    onClick = onBackMobile,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("status_back_button")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Kembali ke beranda",
                        tint = StageTextPrimary
                    )
                }
            }
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(StageAmber.copy(alpha = 0.18f))
                    .border(1.dp, StageAmber.copy(alpha = 0.4f), RoundedCornerShape(10.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.PlayCircleOutline,
                    contentDescription = null,
                    tint = StageAmber,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Status & Klip Video",
                    style = MaterialTheme.typography.titleMedium,
                    color = StageTextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "Bagikan momen & tautan YouTube, TikTok, Instagram",
                    style = MaterialTheme.typography.labelSmall,
                    color = StageTextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            IconButton(
                onClick = { globalMuted = !globalMuted },
                modifier = Modifier
                    .size(48.dp)
                    .testTag("status_toggle_mute_button")
            ) {
                Icon(
                    imageVector = if (globalMuted) Icons.Rounded.VolumeOff else Icons.Rounded.VolumeUp,
                    contentDescription = if (globalMuted) "Suara video dibisukan" else "Suara video aktif",
                    tint = if (globalMuted) StageTextSecondary else StageAmber
                )
            }
        }

        HorizontalDivider(color = StageBorder)

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Composer Card
            item(key = "status_composer_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageBorderStrong)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Bagikan Status Terbaru",
                            style = MaterialTheme.typography.titleSmall,
                            color = StageTextPrimary
                        )

                        OutlinedTextField(
                            value = statusText,
                            onValueChange = { next ->
                                if (next.length <= VideoEmbed.MAX_STATUS_POST_TEXT_LENGTH) {
                                    statusText = next
                                    composerError = null
                                }
                            },
                            placeholder = {
                                Text(
                                    text = "Ceritakan momen pertunjukan hari ini...",
                                    color = StageTextMuted
                                )
                            },
                            minLines = 2,
                            maxLines = 4,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = StageInputBg,
                                unfocusedContainerColor = StageInputBg,
                                focusedBorderColor = StageIndigo,
                                unfocusedBorderColor = StageBorder,
                                focusedTextColor = StageTextPrimary,
                                unfocusedTextColor = StageTextPrimary
                            ),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("status_text_input")
                        )

                        OutlinedTextField(
                            value = videoUrlInput,
                            onValueChange = { next ->
                                if (next.length <= VideoEmbed.MAX_STATUS_VIDEO_URL_LENGTH) {
                                    videoUrlInput = next
                                    composerError = null
                                }
                            },
                            singleLine = true,
                            leadingIcon = {
                                Icon(
                                    imageVector = Icons.Rounded.VideoLibrary,
                                    contentDescription = null,
                                    tint = StageAmber
                                )
                            },
                            placeholder = {
                                Text(
                                    text = "Opsional: URL YouTube / Shorts / TikTok / Reels",
                                    color = StageTextMuted
                                )
                            },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = StageInputBg,
                                unfocusedContainerColor = StageInputBg,
                                focusedBorderColor = StageIndigo,
                                unfocusedBorderColor = StageBorder,
                                focusedTextColor = StageTextPrimary,
                                unfocusedTextColor = StageTextPrimary
                            ),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("status_video_url_input")
                        )

                        liveValidation?.video?.let { parsed ->
                            Surface(
                                color = StageIndigo.copy(alpha = 0.16f),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, StageIndigo.copy(alpha = 0.35f))
                            ) {
                                Text(
                                    text = "Klip terdeteksi: ${parsed.platformLabel}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = StageIndigoSoft,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }

                        val displayError = composerError
                            ?: if (videoUrlInput.isNotBlank()) liveValidation?.error else null
                        displayError?.let { err ->
                            Surface(
                                color = StageErrorSurface,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, StageError.copy(alpha = 0.35f))
                            ) {
                                Text(
                                    text = err,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = StageErrorSoft,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "${statusText.length}/${VideoEmbed.MAX_STATUS_POST_TEXT_LENGTH}",
                                style = MaterialTheme.typography.labelSmall,
                                color = StageTextMuted
                            )
                            Button(
                                onClick = {
                                    if (isPublishing) return@Button
                                    val checked = VideoEmbed.validateStatusPostInput(statusText, videoUrlInput)
                                    if (!checked.valid) {
                                        composerError = checked.error
                                        return@Button
                                    }
                                    scope.launch {
                                        isPublishing = true
                                        composerError = null
                                        onCreatePost(statusText, videoUrlInput)
                                            .onSuccess {
                                                statusText = ""
                                                videoUrlInput = ""
                                            }
                                            .onFailure { err ->
                                                composerError = friendlyFirestoreMessage(
                                                    err,
                                                    "Gagal menerbitkan status."
                                                )
                                            }
                                        isPublishing = false
                                    }
                                },
                                enabled = !isPublishing && (statusText.isNotBlank() || videoUrlInput.isNotBlank()),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = StageIndigo,
                                    disabledContainerColor = StageSurfaceVariant
                                ),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .heightIn(min = 46.dp)
                                    .testTag("publish_status_button")
                            ) {
                                if (isPublishing) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = Color.White
                                    )
                                } else {
                                    Text(
                                        text = "Terbitkan Status",
                                        color = Color.White,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Feed items
            when (postsState) {
                is UiState.Loading -> {
                    item(key = "status_loading") {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 32.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(color = StageIndigo)
                        }
                    }
                }

                is UiState.Error -> {
                    item(key = "status_error") {
                        Surface(
                            color = StageErrorSurface,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, StageError.copy(alpha = 0.35f))
                        ) {
                            Text(
                                text = postsState.message,
                                style = MaterialTheme.typography.bodySmall,
                                color = StageErrorSoft,
                                modifier = Modifier.padding(14.dp)
                            )
                        }
                    }
                }

                is UiState.Success -> {
                    val visiblePosts = postsState.data.filter { it.uid !in blockedUids }
                    if (visiblePosts.isEmpty()) {
                        item(key = "status_empty") {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = StageSurface,
                                border = BorderStroke(1.dp, StageBorder)
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(24.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.PlayCircleOutline,
                                        contentDescription = null,
                                        tint = StageAmber,
                                        modifier = Modifier.size(34.dp)
                                    )
                                    Text(
                                        text = "Belum ada pembaruan status.",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = StageTextPrimary
                                    )
                                    Text(
                                        text = "Jadilah yang pertama membagikan status atau klip video panggung.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = StageTextSecondary
                                    )
                                }
                            }
                        }
                    } else {
                        items(visiblePosts, key = { it.id }) { post ->
                            StatusPostCard(
                                post = post,
                                isMine = post.uid == viewerUid,
                                isPlayingInline = activeEmbedPostId == post.id,
                                muted = globalMuted,
                                onToggleInlinePlay = {
                                    activeEmbedPostId = if (activeEmbedPostId == post.id) null else post.id
                                },
                                onDelete = {
                                    scope.launch {
                                        if (activeEmbedPostId == post.id) activeEmbedPostId = null
                                        onDeletePost(post.id)
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatusPostCard(
    post: StatusPost,
    isMine: Boolean,
    isPlayingInline: Boolean,
    muted: Boolean,
    onToggleInlinePlay: () -> Unit,
    onDelete: () -> Unit
) {
    val context = LocalContext.current

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("status_post_card_${post.id}"),
        shape = RoundedCornerShape(18.dp),
        color = StageSurface,
        border = BorderStroke(1.dp, StageBorder)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                UserAvatar(
                    name = post.authorName,
                    photoUrl = post.authorPhotoUrl,
                    size = 40.dp,
                    accentFallback = isMine
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = post.authorName,
                        style = MaterialTheme.typography.titleSmall,
                        color = StageTextPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = VideoEmbed.formatRelativeTimeId(post.createdAtMs),
                        style = MaterialTheme.typography.labelSmall,
                        color = StageTextSecondary
                    )
                }
                if (isMine) {
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier
                            .size(44.dp)
                            .testTag("delete_status_button_${post.id}")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "Hapus status",
                            tint = StageTextMuted
                        )
                    }
                }
            }

            if (post.text.isNotBlank()) {
                Text(
                    text = post.text,
                    style = MaterialTheme.typography.bodyMedium,
                    color = StageTextBody
                )
            }

            if (post.videoPlatform != null && !post.videoId.isNullOrBlank()) {
                val platform = post.videoPlatform
                val videoId = post.videoId
                val embedUrl = remember(platform, videoId, post.videoKind, muted) {
                    VideoEmbed.buildEmbedUrl(
                        platform = platform,
                        videoId = videoId,
                        kind = post.videoKind,
                        autoplay = true,
                        muted = muted
                    )
                }
                val thumbUrl = remember(platform, videoId) {
                    if (platform == VideoPlatform.YOUTUBE) VideoEmbed.getYoutubeThumbnailUrl(videoId) else null
                }

                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = StageSurfaceElevated,
                    border = BorderStroke(1.dp, StageBorder)
                ) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = platform.label,
                                style = MaterialTheme.typography.labelMedium,
                                color = StageAmber
                            )
                            if (isPlayingInline) {
                                IconButton(
                                    onClick = onToggleInlinePlay,
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = "Tutup pemutar video",
                                        tint = StageTextSecondary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }

                        if (isPlayingInline && embedUrl.isNotEmpty()) {
                            InlineSocialVideoWebView(
                                embedUrl = embedUrl,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .aspectRatio(16f / 9f)
                            )
                        } else if (!thumbUrl.isNullOrBlank()) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .aspectRatio(16f / 9f)
                                    .background(StageObsidian),
                                contentAlignment = Alignment.Center
                            ) {
                                AsyncImage(
                                    model = thumbUrl,
                                    contentDescription = "Pratinjau video ${platform.label}",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize()
                                )
                                Button(
                                    onClick = onToggleInlinePlay,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = StageObsidian.copy(alpha = 0.85f)
                                    ),
                                    shape = RoundedCornerShape(999.dp),
                                    modifier = Modifier.testTag("play_inline_video_${post.id}")
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.PlayArrow,
                                        contentDescription = null,
                                        tint = Color.White
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("Putar", color = Color.White)
                                }
                            }
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (!isPlayingInline && embedUrl.isNotEmpty()) {
                                OutlinedButton(
                                    onClick = onToggleInlinePlay,
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, StageBorder),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 42.dp)
                                        .testTag("open_inline_video_${post.id}")
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.PlayArrow,
                                        contentDescription = null,
                                        tint = StageIndigoSoft,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(" Putar di Aplikasi", color = StageIndigoSoft)
                                }
                            }
                            post.videoUrl?.let { url ->
                                OutlinedButton(
                                    onClick = {
                                        runCatching {
                                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                                            context.startActivity(intent)
                                        }
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, StageBorder),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 42.dp)
                                        .testTag("open_external_video_${post.id}")
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.OpenInNew,
                                        contentDescription = null,
                                        tint = StageTextBody,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(" Buka Tautan", color = StageTextBody)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun InlineSocialVideoWebView(
    embedUrl: String,
    modifier: Modifier = Modifier
) {
    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.apply {
                runCatching {
                    stopLoading()
                    onPause()
                    loadUrl("about:blank")
                    removeAllViews()
                    destroy()
                }
            }
            webViewRef = null
        }
    }

    AndroidView(
        modifier = modifier.background(StageObsidian),
        factory = { ctx ->
            WebView(ctx).apply {
                webViewRef = this
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                webChromeClient = WebChromeClient()
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView?,
                        request: WebResourceRequest?
                    ): Boolean {
                        val target = request?.url ?: return true
                        val host = target.host?.lowercase().orEmpty()
                        val allowed = target.scheme == "https" && (
                            host.endsWith("youtube.com") ||
                                host.endsWith("youtube-nocookie.com") ||
                                host.endsWith("tiktok.com") ||
                                host.endsWith("instagram.com")
                            )
                        return !allowed
                    }
                }
                tag = embedUrl
                loadUrl(embedUrl)
            }
        },
        update = { view ->
            if (view.tag != embedUrl) {
                view.tag = embedUrl
                view.loadUrl(embedUrl)
            }
        }
    )
}
