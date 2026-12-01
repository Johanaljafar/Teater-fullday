package com.theaterfullday.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.AttachFile
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.EmojiEmotions
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.TheaterComedy
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.core.content.ContextCompat
import com.theaterfullday.app.data.friendlyFirestoreMessage
import com.theaterfullday.app.model.ActiveChatTarget
import com.theaterfullday.app.model.ChatMessage
import com.theaterfullday.app.model.FriendContact
import com.theaterfullday.app.model.MessageType
import com.theaterfullday.app.model.ReportReason
import com.theaterfullday.app.model.StageAttendee
import com.theaterfullday.app.ui.components.ReportMessageDialog
import com.theaterfullday.app.ui.components.StageAttendeesSheet
import com.theaterfullday.app.ui.components.StageEmojiPickerSheet
import com.theaterfullday.app.ui.components.UserAvatar
import com.theaterfullday.app.ui.theme.MonoFontFamily
import com.theaterfullday.app.ui.theme.StageAmber
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageDanger
import com.theaterfullday.app.ui.theme.StageEmeraldBright
import com.theaterfullday.app.ui.theme.StageErrorSoft
import com.theaterfullday.app.ui.theme.StageErrorSurface
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoBubble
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
import com.theaterfullday.app.util.ChatLogic
import com.theaterfullday.app.util.ImageCompressor
import com.theaterfullday.app.viewmodel.UiState
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun ChatRoomScreen(
    viewerUid: String,
    activeChat: ActiveChatTarget,
    friend: FriendContact?,
    messagesState: UiState<List<ChatMessage>>,
    blockedUids: Set<String>,
    stageAttendees: List<StageAttendee>,
    friendUids: Set<String>,
    isPeerTyping: Boolean,
    callBannerMessage: String?,
    uploadProgressPercent: Int?,
    isRecordingVoiceNote: Boolean,
    voiceRecordingSeconds: Int,
    playingAudioMessageId: String?,
    onBackMobile: (() -> Unit)?,
    onDismissCallBanner: () -> Unit,
    onStartVoiceCall: (FriendContact) -> Unit,
    onTextChanged: (String) -> Unit,
    onSendText: suspend (String) -> Result<Unit>,
    onSendImage: suspend (Uri) -> Result<Unit>,
    onSendFile: suspend (Uri) -> Result<Unit>,
    onOpenAttachment: suspend (ChatMessage) -> Result<Unit>,
    onStartVoiceRecord: () -> Unit,
    onCancelVoiceRecord: () -> Unit,
    onStopAndSendVoiceRecord: () -> Unit,
    onToggleAudioPlayback: (ChatMessage) -> Unit,
    onReportMessage: suspend (ChatMessage, ReportReason, String) -> Result<Unit>,
    onBlockUser: suspend (String, String) -> Result<Unit>
) {
    if (onBackMobile != null) {
        BackHandler { onBackMobile() }
    }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()

    var messageInput by remember(activeChat.chatId) { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var actionError by remember { mutableStateOf<String?>(null) }
    var showAttendeesSheet by remember { mutableStateOf(false) }
    var showEmojiSheet by remember { mutableStateOf(false) }
    var reportTarget by remember { mutableStateOf<ChatMessage?>(null) }
    var previewImageDataUrl by remember { mutableStateOf<String?>(null) }
    var downloadingMessageId by remember { mutableStateOf<String?>(null) }

    val imagePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                sending = true
                actionError = null
                onSendImage(uri).onFailure { err ->
                    actionError = friendlyFirestoreMessage(err, "Gagal mengirim foto.")
                }
                sending = false
            }
        }
    }

    val filePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                sending = true
                actionError = null
                onSendFile(uri).onFailure { err ->
                    actionError = friendlyFirestoreMessage(err, "Gagal mengirim lampiran.")
                }
                sending = false
            }
        }
    }

    var pendingAudioAction by remember { mutableStateOf<(() -> Unit)?>(null) }
    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            pendingAudioAction?.invoke()
        } else {
            actionError = "Izin mikrofon diperlukan untuk pesan suara atau panggilan."
        }
        pendingAudioAction = null
    }

    fun withMicrophonePermission(action: () -> Unit) {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            action()
        } else {
            pendingAudioAction = action
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    val visibleMessages = remember(messagesState, blockedUids) {
        val list = (messagesState as? UiState.Success)?.data ?: emptyList()
        if (blockedUids.isEmpty()) list else list.filter { !blockedUids.contains(it.uid) }
    }

    LaunchedEffect(visibleMessages.size, activeChat.chatId) {
        if (visibleMessages.isNotEmpty()) {
            listState.animateScrollToItem(visibleMessages.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(StageObsidian)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
    ) {
        // Header
        Surface(
            color = StageSurfaceDark,
            tonalElevation = 0.dp
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (onBackMobile != null) {
                    IconButton(
                        onClick = onBackMobile,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("chat_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Kembali ke beranda",
                            tint = StageTextBody
                        )
                    }
                }

                if (activeChat.isGroup) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(StageIndigo.copy(alpha = 0.22f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.TheaterComedy,
                            contentDescription = null,
                            tint = StageIndigoSoft
                        )
                    }
                } else {
                    UserAvatar(
                        name = activeChat.title,
                        photoUrl = friend?.photoUrl,
                        size = 40.dp,
                        showOnlineDot = true,
                        online = friend?.online == true
                    )
                }

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(enabled = activeChat.isGroup) { showAttendeesSheet = true }
                        .padding(vertical = 2.dp)
                ) {
                    Text(
                        text = activeChat.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = StageTextPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val subtitleText = when {
                        activeChat.isGroup -> "${stageAttendees.size} hadir di panggung · Ketuk untuk lihat"
                        isPeerTyping -> "Sedang mengetik..."
                        friend?.online == true -> "Online · ${friend.status.ifBlank { "Siap ngobrol" }}"
                        else -> friend?.status?.ifBlank { "Offline" } ?: "Obrolan Pribadi"
                    }
                    Text(
                        text = subtitleText,
                        style = MaterialTheme.typography.labelSmall,
                        color = when {
                            isPeerTyping -> StageAmber
                            activeChat.isGroup || friend?.online == true -> StageEmeraldBright
                            else -> StageTextSecondary
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                if (activeChat.isGroup) {
                    IconButton(
                        onClick = { showAttendeesSheet = true },
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("open_stage_attendees_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Groups,
                            contentDescription = "Lihat penonton hadir",
                            tint = StageEmeraldBright
                        )
                    }
                } else if (friend != null) {
                    IconButton(
                        onClick = { withMicrophonePermission { onStartVoiceCall(friend) } },
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("chat_voice_call_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Call,
                            contentDescription = "Panggilan suara ke ${friend.name}",
                            tint = StageEmeraldBright
                        )
                    }
                }
            }
        }

        HorizontalDivider(color = StageBorder)

        if (!callBannerMessage.isNullOrBlank()) {
            Surface(
                color = StageSurfaceElevated,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, StageBorder)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = callBannerMessage,
                        style = MaterialTheme.typography.bodySmall,
                        color = StageTextBody
                    )
                    TextButton(onClick = onDismissCallBanner) {
                        Text("Tutup", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        actionError?.takeIf { it.isNotBlank() }?.let { errMsg ->
            Surface(
                color = StageErrorSurface,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, StageDanger.copy(alpha = 0.4f))
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = errMsg,
                        style = MaterialTheme.typography.bodySmall,
                        color = StageErrorSoft,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { actionError = null }) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Tutup galat",
                            tint = StageErrorSoft
                        )
                    }
                }
            }
        }

        // Messages area
        Box(modifier = Modifier.weight(1f)) {
            when (messagesState) {
                is UiState.Loading -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = StageIndigo)
                    }
                }
                is UiState.Error -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = messagesState.message,
                            style = MaterialTheme.typography.bodyMedium,
                            color = StageErrorSoft
                        )
                    }
                }
                is UiState.Success -> {
                    if (visibleMessages.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = if (activeChat.isGroup) {
                                    "Belum ada pesan di Panggung Utama. Mulai percakapan pertama!"
                                } else {
                                    "Mulai obrolan pribadi dengan ${activeChat.title}."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = StageTextSecondary
                            )
                        }
                    } else {
                        LazyColumn(
                            state = listState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(visibleMessages, key = { it.id.ifBlank { "${it.uid}_${it.createdAtMs}" } }) { msg ->
                                val isMine = msg.uid == viewerUid
                                MessageBubbleRow(
                                    message = msg,
                                    isMine = isMine,
                                    isDirectChat = !activeChat.isGroup,
                                    isGroup = activeChat.isGroup,
                                    isAudioPlaying = playingAudioMessageId == msg.id,
                                    isDownloading = downloadingMessageId == msg.id,
                                    onPreviewImage = { previewImageDataUrl = it },
                                    onToggleAudio = { onToggleAudioPlayback(msg) },
                                    onDownloadFile = {
                                        scope.launch {
                                            downloadingMessageId = msg.id
                                            onOpenAttachment(msg).onFailure { err ->
                                                actionError = friendlyFirestoreMessage(
                                                    err,
                                                    "Gagal membuka lampiran file."
                                                )
                                            }
                                            downloadingMessageId = null
                                        }
                                    },
                                    onReportClick = { reportTarget = msg }
                                )
                            }
                        }
                    }
                }
            }
        }

        if (uploadProgressPercent != null) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(StageSurfaceDark)
                    .padding(horizontal = 16.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = "Mengunggah lampiran... $uploadProgressPercent%",
                    style = MaterialTheme.typography.labelSmall,
                    color = StageIndigoSoft
                )
                LinearProgressIndicator(
                    progress = { (uploadProgressPercent / 100f).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth(),
                    color = StageIndigo
                )
            }
        }

        HorizontalDivider(color = StageBorder)

        // Bottom Composer
        Surface(color = StageSurfaceDark) {
            if (isRecordingVoiceNote) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(12.dp)
                            .clip(CircleShape)
                            .background(StageDanger)
                    )
                    Text(
                        text = String.format(
                            Locale.US,
                            "Merekam suara %02d:%02d / 01:30",
                            voiceRecordingSeconds / 60,
                            voiceRecordingSeconds % 60
                        ),
                        fontFamily = MonoFontFamily,
                        style = MaterialTheme.typography.bodySmall,
                        color = StageErrorSoft,
                        modifier = Modifier.weight(1f)
                    )
                    TextButton(
                        onClick = onCancelVoiceRecord,
                        modifier = Modifier.testTag("cancel_voice_note_button")
                    ) {
                        Text("Batal", color = StageTextSecondary)
                    }
                    Button(
                        onClick = onStopAndSendVoiceRecord,
                        colors = ButtonDefaults.buttonColors(containerColor = StageIndigo),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .heightIn(min = 44.dp)
                            .testTag("send_voice_note_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Stop,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(" Kirim", color = Color.White)
                    }
                }
            } else {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    IconButton(
                        onClick = {
                            imagePickerLauncher.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        },
                        enabled = !sending,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("pick_chat_image_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Image,
                            contentDescription = "Kirim foto",
                            tint = StageTextSecondary
                        )
                    }

                    IconButton(
                        onClick = { filePickerLauncher.launch(arrayOf("*/*")) },
                        enabled = !sending,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("pick_chat_file_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.AttachFile,
                            contentDescription = "Kirim file lampiran",
                            tint = StageTextSecondary
                        )
                    }

                    IconButton(
                        onClick = { showEmojiSheet = true },
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("open_emoji_picker_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.EmojiEmotions,
                            contentDescription = "Emoji panggung",
                            tint = StageAmber
                        )
                    }

                    OutlinedTextField(
                        value = messageInput,
                        onValueChange = {
                            if (it.length <= 2000) {
                                messageInput = it
                                onTextChanged(it)
                            }
                        },
                        placeholder = {
                            Text(
                                text = "Tulis pesan...",
                                style = MaterialTheme.typography.bodyMedium,
                                color = StageTextMuted
                            )
                        },
                        maxLines = 4,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = StageInputBg,
                            unfocusedContainerColor = StageInputBg,
                            focusedBorderColor = StageIndigo,
                            unfocusedBorderColor = StageBorder
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("chat_message_input")
                    )

                    if (messageInput.isBlank()) {
                        IconButton(
                            onClick = { withMicrophonePermission { onStartVoiceRecord() } },
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = StageSurfaceVariant,
                                contentColor = StageIndigoSoft
                            ),
                            modifier = Modifier
                                .size(48.dp)
                                .testTag("record_voice_note_button")
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Mic,
                                contentDescription = "Rekam pesan suara"
                            )
                        }
                    } else {
                        IconButton(
                            onClick = {
                                if (sending) return@IconButton
                                val textToSend = messageInput
                                scope.launch {
                                    sending = true
                                    actionError = null
                                    onSendText(textToSend)
                                        .onSuccess { messageInput = "" }
                                        .onFailure { err ->
                                            actionError = friendlyFirestoreMessage(
                                                err,
                                                "Gagal mengirim pesan."
                                            )
                                        }
                                    sending = false
                                }
                            },
                            enabled = !sending,
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = StageIndigo,
                                contentColor = Color.White
                            ),
                            modifier = Modifier
                                .size(48.dp)
                                .testTag("send_message_button")
                        ) {
                            if (sending) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = Color.White
                                )
                            } else {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.Send,
                                    contentDescription = "Kirim pesan"
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAttendeesSheet) {
        StageAttendeesSheet(
            attendees = stageAttendees,
            viewerUid = viewerUid,
            friendUids = friendUids,
            onDismiss = { showAttendeesSheet = false }
        )
    }

    if (showEmojiSheet) {
        StageEmojiPickerSheet(
            onEmojiSelected = { emoji ->
                messageInput += emoji
                onTextChanged(messageInput)
                showEmojiSheet = false
            },
            onDismiss = { showEmojiSheet = false }
        )
    }

    reportTarget?.let { target ->
        ReportMessageDialog(
            message = target,
            onDismiss = { reportTarget = null },
            onSubmitReport = { reason, details, alsoBlock ->
                val res = onReportMessage(target, reason, details)
                if (res.isSuccess && alsoBlock) {
                    onBlockUser(target.uid, target.senderName)
                }
                res
            }
        )
    }

    previewImageDataUrl?.let { dataUrl ->
        val bmp = remember(dataUrl) { ImageCompressor.decodeDataUrlBitmap(dataUrl)?.asImageBitmap() }
        Dialog(onDismissRequest = { previewImageDataUrl = null }) {
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = StageObsidian,
                border = BorderStroke(1.dp, StageBorderStrong)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    if (bmp != null) {
                        Image(
                            bitmap = bmp,
                            contentDescription = "Pratinjau foto",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 460.dp)
                                .clip(RoundedCornerShape(12.dp))
                        )
                    }
                    TextButton(
                        onClick = { previewImageDataUrl = null },
                        modifier = Modifier.align(Alignment.End)
                    ) {
                        Text("Tutup", color = StageTextPrimary)
                    }
                }
            }
        }
    }
}

@Composable
private fun MessageBubbleRow(
    message: ChatMessage,
    isMine: Boolean,
    isDirectChat: Boolean,
    isGroup: Boolean,
    isAudioPlaying: Boolean,
    isDownloading: Boolean,
    onPreviewImage: (String) -> Unit,
    onToggleAudio: () -> Unit,
    onDownloadFile: () -> Unit,
    onReportClick: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start,
        verticalAlignment = Alignment.Bottom
    ) {
        Surface(
            modifier = Modifier.widthIn(max = 310.dp),
            shape = RoundedCornerShape(
                topStart = 18.dp,
                topEnd = 18.dp,
                bottomStart = if (isMine) 18.dp else 4.dp,
                bottomEnd = if (isMine) 4.dp else 18.dp
            ),
            color = if (isMine) StageIndigoBubble else StageSurfaceElevated,
            border = if (isMine) null else BorderStroke(1.dp, StageBorder)
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 13.dp, vertical = 9.dp),
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                if (!isMine && isGroup) {
                    Text(
                        text = message.senderName,
                        style = MaterialTheme.typography.labelMedium,
                        color = StageAmber,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                when (message.type) {
                    MessageType.TEXT -> {
                        Text(
                            text = message.text.orEmpty(),
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.White
                        )
                    }

                    MessageType.IMAGE -> {
                        val imgUrl = message.image.orEmpty()
                        val bmp = remember(imgUrl) {
                            ImageCompressor.decodeDataUrlBitmap(imgUrl)?.asImageBitmap()
                        }
                        if (bmp != null) {
                            Image(
                                bitmap = bmp,
                                contentDescription = "Foto dari ${message.senderName}",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 120.dp, max = 240.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .clickable { onPreviewImage(imgUrl) }
                            )
                        } else {
                            Text(
                                text = "[Foto tidak dapat dimuat]",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextSecondary
                            )
                        }
                    }

                    MessageType.AUDIO -> {
                        val dur = message.audioDurationSec ?: 0
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.padding(vertical = 2.dp)
                        ) {
                            IconButton(
                                onClick = onToggleAudio,
                                colors = IconButtonDefaults.iconButtonColors(
                                    containerColor = if (isMine) Color.White.copy(alpha = 0.2f) else StageIndigo,
                                    contentColor = Color.White
                                ),
                                modifier = Modifier
                                    .size(40.dp)
                                    .testTag("play_audio_${message.id}")
                            ) {
                                Icon(
                                    imageVector = if (isAudioPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                    contentDescription = if (isAudioPlaying) "Jeda pesan suara" else "Putar pesan suara"
                                )
                            }
                            Column {
                                Text(
                                    text = "Pesan Suara",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = Color.White
                                )
                                Text(
                                    text = String.format(Locale.US, "%d:%02d", dur / 60, dur % 60),
                                    fontFamily = MonoFontFamily,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White.copy(alpha = 0.78f)
                                )
                            }
                        }
                    }

                    MessageType.FILE -> {
                        val ext = ChatLogic.getFileExtensionLabel(
                            message.fileName.orEmpty(),
                            message.fileMime
                        )
                        val sizeText = ChatLogic.formatFileSize(message.fileSize ?: 0L)
                        Surface(
                            color = Color.Black.copy(alpha = 0.22f),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, StageBorder)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable(enabled = !isDownloading) { onDownloadFile() }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(StageAmber.copy(alpha = 0.2f)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = ext,
                                        fontFamily = MonoFontFamily,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = StageAmber
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = message.fileName ?: "Lampiran",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = Color.White,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = sizeText,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Color.White.copy(alpha = 0.72f)
                                    )
                                }
                                if (isDownloading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = Color.White
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.Rounded.Download,
                                        contentDescription = "Unduh lampiran",
                                        tint = Color.White,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.align(Alignment.End),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (!isMine) {
                        Icon(
                            imageVector = Icons.Rounded.Flag,
                            contentDescription = "Laporkan pesan",
                            tint = StageTextMuted,
                            modifier = Modifier
                                .size(15.dp)
                                .clickable { onReportClick() }
                                .testTag("report_msg_${message.id}")
                        )
                    }
                    Text(
                        text = ChatLogic.formatTimeLabel(message.createdAtMs),
                        fontFamily = MonoFontFamily,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.65f)
                    )
                    if (isMine && isDirectChat) {
                        Icon(
                            imageVector = Icons.Rounded.DoneAll,
                            contentDescription = if (message.read) "Dibaca" else "Terkirim",
                            tint = if (message.read) StageEmeraldBright else Color.White.copy(alpha = 0.55f),
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }
        }
    }
}
