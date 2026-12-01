package com.theaterfullday.app.ui.screens

import android.content.Context
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Share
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
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.theaterfullday.app.data.friendlyFirestoreMessage
import com.theaterfullday.app.model.BlockedUser
import com.theaterfullday.app.model.LegalTab
import com.theaterfullday.app.model.UserProfile
import com.theaterfullday.app.ui.components.LegalModalDialog
import com.theaterfullday.app.ui.components.UserAvatar
import com.theaterfullday.app.ui.theme.MonoFontFamily
import com.theaterfullday.app.ui.theme.StageAmber
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageDanger
import com.theaterfullday.app.ui.theme.StageEmerald
import com.theaterfullday.app.ui.theme.StageEmeraldSurface
import com.theaterfullday.app.ui.theme.StageEmeraldText
import com.theaterfullday.app.ui.theme.StageError
import com.theaterfullday.app.ui.theme.StageErrorBorderSurface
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
import com.theaterfullday.app.util.ChatLogic
import com.theaterfullday.app.util.StageSoundId
import com.theaterfullday.app.util.StageSoundSettings
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(
    email: String,
    profile: UserProfile?,
    soundSettings: StageSoundSettings,
    blockedUsers: List<BlockedUser>,
    onBackMobile: (() -> Unit)?,
    onUpdatePhoto: suspend (android.net.Uri) -> Result<Unit>,
    onRemovePhoto: suspend () -> Result<Unit>,
    onSaveProfile: suspend (status: String, name: String?) -> Result<Unit>,
    onUpdateSoundSettings: (StageSoundSettings) -> Unit,
    onPreviewSound: (StageSoundId) -> Unit,
    onUnblockUser: suspend (String) -> Result<Unit>,
    onDeleteAccount: suspend () -> Result<Unit>,
    onReauthenticateAndDelete: suspend (Context) -> Result<Unit>,
    onSignOut: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (onBackMobile != null) {
        BackHandler { onBackMobile() }
    }

    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    var nameInput by remember(profile?.uid) { mutableStateOf(profile?.name.orEmpty()) }
    var statusInput by remember(profile?.uid) { mutableStateOf(profile?.status.orEmpty()) }
    LaunchedEffect(profile?.name, profile?.status) {
        if (profile != null) {
            if (nameInput.isBlank() && profile.name.isNotBlank()) nameInput = profile.name
            if (statusInput.isBlank() && profile.status.isNotBlank()) statusInput = profile.status
        }
    }

    var busyPhoto by remember { mutableStateOf(false) }
    var busySave by remember { mutableStateOf(false) }
    var feedbackMessage by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

    var pinCopiedNotice by remember { mutableStateOf(false) }
    var legalTab by remember { mutableStateOf<LegalTab?>(null) }

    var deleteConfirmInput by remember { mutableStateOf("") }
    var deleteBusy by remember { mutableStateOf(false) }
    var deleteError by remember { mutableStateOf<String?>(null) }
    var requiresRecentLogin by remember { mutableStateOf(false) }

    val avatarPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                busyPhoto = true
                feedbackMessage = null
                onUpdatePhoto(uri)
                    .onSuccess { feedbackMessage = true to "Foto profil diperbarui." }
                    .onFailure { err ->
                        feedbackMessage = false to friendlyFirestoreMessage(err, "Gagal memperbarui foto.")
                    }
                busyPhoto = false
            }
        }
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
                        .testTag("profile_back_button")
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
                    .background(StageIndigo.copy(alpha = 0.18f))
                    .border(1.dp, StageIndigo.copy(alpha = 0.4f), RoundedCornerShape(10.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Person,
                    contentDescription = null,
                    tint = StageIndigoSoft,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Profil & PIN Pertemanan",
                    style = MaterialTheme.typography.titleMedium,
                    color = StageTextPrimary
                )
                Text(
                    text = email.ifBlank { "Akun Google Terverifikasi" },
                    style = MaterialTheme.typography.labelSmall,
                    color = StageTextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        HorizontalDivider(color = StageBorder)

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Avatar Card
            item(key = "avatar_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageBorder)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        UserAvatar(
                            name = profile?.name ?: "Penonton",
                            photoUrl = profile?.photoUrl,
                            size = 64.dp,
                            accentFallback = true,
                            showOnlineDot = true,
                            online = true
                        )
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "Foto Profil",
                                style = MaterialTheme.typography.titleSmall,
                                color = StageTextPrimary
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        avatarPickerLauncher.launch(
                                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                        )
                                    },
                                    enabled = !busyPhoto,
                                    colors = ButtonDefaults.buttonColors(containerColor = StageIndigo),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .heightIn(min = 42.dp)
                                        .testTag("change_avatar_button")
                                ) {
                                    if (busyPhoto) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(16.dp),
                                            strokeWidth = 2.dp,
                                            color = Color.White
                                        )
                                    } else {
                                        Icon(
                                            imageVector = Icons.Rounded.CameraAlt,
                                            contentDescription = null,
                                            tint = Color.White,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Text(" Ganti Foto", color = Color.White)
                                    }
                                }
                                if (!profile?.photoUrl.isNullOrBlank()) {
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                busyPhoto = true
                                                onRemovePhoto()
                                                busyPhoto = false
                                            }
                                        },
                                        enabled = !busyPhoto,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, StageBorder),
                                        modifier = Modifier
                                            .heightIn(min = 42.dp)
                                            .testTag("remove_avatar_button")
                                    ) {
                                        Text("Hapus Foto", color = StageTextBody)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Friend PIN Card
            item(key = "pin_card") {
                val pin = profile?.pin.orEmpty()
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageAmber.copy(alpha = 0.35f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "PIN Pertemanan Anda",
                            style = MaterialTheme.typography.titleSmall,
                            color = StageTextPrimary
                        )
                        Text(
                            text = "Bagikan PIN 8 karakter ini kepada teman agar mereka dapat mengirim permintaan pertemanan.",
                            style = MaterialTheme.typography.bodySmall,
                            color = StageTextSecondary
                        )
                        Surface(
                            color = StageObsidian,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, StageBorderStrong)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = pin.ifBlank { "--------" },
                                    fontFamily = MonoFontFamily,
                                    fontSize = 22.sp,
                                    letterSpacing = 4.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = StageAmber
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    IconButton(
                                        onClick = {
                                            if (pin.isNotBlank()) {
                                                clipboard.setText(AnnotatedString(pin))
                                                pinCopiedNotice = true
                                            }
                                        },
                                        modifier = Modifier
                                            .size(48.dp)
                                            .testTag("copy_pin_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.ContentCopy,
                                            contentDescription = "Salin PIN",
                                            tint = StageIndigoSoft
                                        )
                                    }
                                    IconButton(
                                        onClick = {
                                            if (pin.isNotBlank()) {
                                                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                                    type = "text/plain"
                                                    putExtra(
                                                        Intent.EXTRA_TEXT,
                                                        "Tambahkan saya di Theater Fullday menggunakan PIN: $pin"
                                                    )
                                                }
                                                runCatching {
                                                    context.startActivity(
                                                        Intent.createChooser(shareIntent, "Bagikan PIN Pertemanan")
                                                    )
                                                }
                                            }
                                        },
                                        modifier = Modifier
                                            .size(48.dp)
                                            .testTag("share_pin_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.Share,
                                            contentDescription = "Bagikan PIN",
                                            tint = StageAmber
                                        )
                                    }
                                }
                            }
                        }
                        if (pinCopiedNotice) {
                            Text(
                                text = "PIN berhasil disalin ke papan klip.",
                                style = MaterialTheme.typography.labelSmall,
                                color = StageEmeraldText
                            )
                        }
                    }
                }
            }

            // Name & Status Card
            item(key = "name_status_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "Nama Tampilan & Status",
                            style = MaterialTheme.typography.titleSmall,
                            color = StageTextPrimary
                        )

                        OutlinedTextField(
                            value = nameInput,
                            onValueChange = { if (it.length <= 60) nameInput = it },
                            singleLine = true,
                            label = { Text("Nama Tampilan", color = StageTextSecondary) },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = StageInputBg,
                                unfocusedContainerColor = StageInputBg,
                                focusedBorderColor = StageIndigo,
                                unfocusedBorderColor = StageBorder,
                                focusedTextColor = StageTextPrimary,
                                unfocusedTextColor = StageTextPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("profile_name_input")
                        )

                        OutlinedTextField(
                            value = statusInput,
                            onValueChange = { if (it.length <= 140) statusInput = it },
                            singleLine = true,
                            label = { Text("Status Singkat", color = StageTextSecondary) },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = StageInputBg,
                                unfocusedContainerColor = StageInputBg,
                                focusedBorderColor = StageIndigo,
                                unfocusedBorderColor = StageBorder,
                                focusedTextColor = StageTextPrimary,
                                unfocusedTextColor = StageTextPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("profile_status_input")
                        )

                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ChatLogic.QUICK_STATUSES.forEach { preset ->
                                val selected = statusInput == preset
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = if (selected) StageIndigo.copy(alpha = 0.22f) else StageSurfaceElevated,
                                    border = BorderStroke(
                                        1.dp,
                                        if (selected) StageIndigo else StageBorder
                                    ),
                                    modifier = Modifier.clickable { statusInput = preset }
                                ) {
                                    Text(
                                        text = preset,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (selected) StageIndigoSoft else StageTextBody,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                                    )
                                }
                            }
                        }

                        feedbackMessage?.let { (ok, msg) ->
                            Surface(
                                color = if (ok) StageEmeraldSurface else StageErrorSurface,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(
                                    1.dp,
                                    if (ok) StageEmeraldText.copy(alpha = 0.35f) else StageError.copy(alpha = 0.35f)
                                )
                            ) {
                                Text(
                                    text = msg,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (ok) StageEmeraldText else StageErrorSoft,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }

                        Button(
                            onClick = {
                                if (busySave) return@Button
                                scope.launch {
                                    busySave = true
                                    feedbackMessage = null
                                    onSaveProfile(statusInput, nameInput)
                                        .onSuccess { feedbackMessage = true to "Profil berhasil disimpan." }
                                        .onFailure { err ->
                                            feedbackMessage = false to friendlyFirestoreMessage(
                                                err,
                                                "Gagal menyimpan profil."
                                            )
                                        }
                                    busySave = false
                                }
                            },
                            enabled = !busySave,
                            colors = ButtonDefaults.buttonColors(containerColor = StageIndigo),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .testTag("save_profile_button")
                        ) {
                            if (busySave) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = Color.White
                                )
                            } else {
                                Text(
                                    text = "Simpan Perubahan",
                                    color = Color.White,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }

            // Stage Sound Settings Card
            item(key = "sound_settings_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.NotificationsActive,
                                    contentDescription = null,
                                    tint = StageAmber
                                )
                                Text(
                                    text = "Suara Notifikasi Panggung",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = StageTextPrimary
                                )
                            }
                            Switch(
                                checked = soundSettings.enabled,
                                onCheckedChange = { enabled ->
                                    onUpdateSoundSettings(soundSettings.copy(enabled = enabled))
                                },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = Color.White,
                                    checkedTrackColor = StageIndigo
                                ),
                                modifier = Modifier.testTag("sound_enabled_switch")
                            )
                        }

                        StageSoundId.entries.forEach { sound ->
                            val selected = soundSettings.soundId == sound
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        onUpdateSoundSettings(soundSettings.copy(soundId = sound))
                                    }
                                    .testTag("sound_option_${sound.wireValue}"),
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) StageIndigo.copy(alpha = 0.16f) else StageSurfaceElevated,
                                border = BorderStroke(1.dp, if (selected) StageIndigo else StageBorder)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    RadioButton(
                                        selected = selected,
                                        onClick = {
                                            onUpdateSoundSettings(soundSettings.copy(soundId = sound))
                                        },
                                        colors = RadioButtonDefaults.colors(selectedColor = StageIndigo)
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = sound.label,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = StageTextPrimary
                                        )
                                        Text(
                                            text = sound.description,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = StageTextSecondary
                                        )
                                    }
                                }
                            }
                        }

                        OutlinedButton(
                            onClick = { onPreviewSound(soundSettings.soundId) },
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, StageBorder),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 44.dp)
                                .testTag("preview_sound_button")
                        ) {
                            Text("Coba Suara Notifikasi", color = StageIndigoSoft)
                        }
                    }
                }
            }

            // Blocked Users Card
            item(key = "blocked_users_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Block,
                                contentDescription = null,
                                tint = StageErrorSoft
                            )
                            Text(
                                text = "Pengguna Diblokir (${blockedUsers.size})",
                                style = MaterialTheme.typography.titleSmall,
                                color = StageTextPrimary
                            )
                        }
                        if (blockedUsers.isEmpty()) {
                            Text(
                                text = "Tidak ada pengguna yang diblokir saat ini.",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextSecondary
                            )
                        } else {
                            blockedUsers.forEach { blocked ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(StageSurfaceElevated)
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = blocked.blockedName,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = StageTextPrimary
                                    )
                                    TextButton(
                                        onClick = { scope.launch { onUnblockUser(blocked.uid) } },
                                        modifier = Modifier.testTag("unblock_user_${blocked.uid}")
                                    ) {
                                        Text("Buka Blokir", color = StageEmerald)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Legal & Compliance Links
            item(key = "legal_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageSurface,
                    border = BorderStroke(1.dp, StageBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Privasi & Ketentuan Komunitas",
                            style = MaterialTheme.typography.titleSmall,
                            color = StageTextPrimary
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            LegalTab.entries.forEach { tab ->
                                OutlinedButton(
                                    onClick = { legalTab = tab },
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, StageBorder),
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 42.dp)
                                        .testTag("profile_legal_${tab.name.lowercase()}")
                                ) {
                                    Text(
                                        text = tab.label,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = StageIndigoSoft,
                                        maxLines = 1
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Permanent Account Deletion Card
            item(key = "delete_account_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = StageErrorBorderSurface,
                    border = BorderStroke(1.dp, StageError.copy(alpha = 0.35f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.DeleteForever,
                                contentDescription = null,
                                tint = StageErrorSoft
                            )
                            Text(
                                text = "Hapus Akun Permanen",
                                style = MaterialTheme.typography.titleSmall,
                                color = StageErrorSoft
                            )
                        }
                        Text(
                            text = "Menghapus profil, PIN pertemanan, kontak teman, daftar blokir, status, dan kredensial autentikasi Anda secara permanen. Ketik HAPUS untuk mengonfirmasi.",
                            style = MaterialTheme.typography.bodySmall,
                            color = StageTextBody
                        )
                        OutlinedTextField(
                            value = deleteConfirmInput,
                            onValueChange = {
                                deleteConfirmInput = it
                                deleteError = null
                            },
                            singleLine = true,
                            placeholder = { Text("Ketik HAPUS", color = StageTextMuted) },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = StageInputBg,
                                unfocusedContainerColor = StageInputBg,
                                focusedBorderColor = StageDanger,
                                unfocusedBorderColor = StageBorder,
                                focusedTextColor = StageTextPrimary,
                                unfocusedTextColor = StageTextPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("delete_account_confirm_input")
                        )

                        deleteError?.let { err ->
                            Text(
                                text = err,
                                style = MaterialTheme.typography.bodySmall,
                                color = StageErrorSoft
                            )
                        }

                        if (requiresRecentLogin) {
                            Button(
                                onClick = {
                                    if (deleteBusy) return@Button
                                    scope.launch {
                                        deleteBusy = true
                                        deleteError = null
                                        onReauthenticateAndDelete(context)
                                            .onFailure { err ->
                                                deleteError = err.localizedMessage
                                                    ?: "Gagal memverifikasi ulang Google."
                                            }
                                        deleteBusy = false
                                    }
                                },
                                enabled = !deleteBusy,
                                colors = ButtonDefaults.buttonColors(containerColor = StageDanger),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                                    .testTag("reauth_delete_account_button")
                            ) {
                                Text(
                                    text = "Verifikasi Google & Hapus Akun",
                                    color = Color.White,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        } else {
                            Button(
                                onClick = {
                                    if (deleteBusy) return@Button
                                    scope.launch {
                                        deleteBusy = true
                                        deleteError = null
                                        onDeleteAccount()
                                            .onFailure { err ->
                                                if (err.message == "REQUIRES_RECENT_LOGIN") {
                                                    requiresRecentLogin = true
                                                    deleteError = "Demi keamanan, verifikasi ulang akun Google Anda terlebih dahulu."
                                                } else {
                                                    deleteError = friendlyFirestoreMessage(
                                                        err,
                                                        "Gagal menghapus akun."
                                                    )
                                                }
                                            }
                                        deleteBusy = false
                                    }
                                },
                                enabled = !deleteBusy && deleteConfirmInput.trim().equals("HAPUS", ignoreCase = true),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = StageDanger,
                                    disabledContainerColor = StageSurfaceVariant
                                ),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                                    .testTag("delete_account_button")
                            ) {
                                if (deleteBusy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = Color.White
                                    )
                                } else {
                                    Text(
                                        text = "Hapus Akun Saya",
                                        color = Color.White,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Sign Out Card
            item(key = "sign_out_card") {
                OutlinedButton(
                    onClick = onSignOut,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, StageBorderStrong),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 50.dp)
                        .testTag("sign_out_button")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.Logout,
                        contentDescription = null,
                        tint = StageTextPrimary,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Keluar Akun",
                        color = StageTextPrimary,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                Spacer(modifier = Modifier.height(12.dp))
            }
        }
    }

    legalTab?.let { tab ->
        LegalModalDialog(
            initialTab = tab,
            onDismiss = { legalTab = null }
        )
    }
}
