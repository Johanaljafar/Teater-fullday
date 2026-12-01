package com.theaterfullday.app.ui.screens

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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PlayCircleOutline
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.TheaterComedy
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.theaterfullday.app.R
import com.theaterfullday.app.model.ActiveChatTarget
import com.theaterfullday.app.model.FriendContact
import com.theaterfullday.app.model.FriendRequest
import com.theaterfullday.app.model.MainSection
import com.theaterfullday.app.model.UserProfile
import com.theaterfullday.app.ui.components.UserAvatar
import com.theaterfullday.app.ui.theme.MonoFontFamily
import com.theaterfullday.app.ui.theme.StageAmber
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageDanger
import com.theaterfullday.app.ui.theme.StageEmerald
import com.theaterfullday.app.ui.theme.StageEmeraldBright
import com.theaterfullday.app.ui.theme.StageEmeraldSurface
import com.theaterfullday.app.ui.theme.StageErrorSoft
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageObsidian
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceDark
import com.theaterfullday.app.ui.theme.StageSurfaceElevated
import com.theaterfullday.app.ui.theme.StageSurfaceVariant
import com.theaterfullday.app.ui.theme.StageTextBody
import com.theaterfullday.app.ui.theme.StageTextMuted
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary
import kotlinx.coroutines.launch

@Composable
fun HomeSidebarPane(
    profile: UserProfile?,
    friends: List<FriendContact>,
    incomingRequests: List<FriendRequest>,
    outgoingRequests: List<FriendRequest>,
    activeChat: ActiveChatTarget,
    activeSection: MainSection,
    stageAttendeeCount: Int,
    onOpenAddFriend: () -> Unit,
    onOpenPanggungUtama: () -> Unit,
    onOpenDirectChat: (FriendContact) -> Unit,
    onOpenStatusFeed: () -> Unit,
    onOpenProfile: () -> Unit,
    onStartVoiceCall: (FriendContact) -> Unit,
    onAcceptRequest: suspend (String) -> Result<Unit>,
    onDeclineOrCancelRequest: suspend (String) -> Result<Unit>,
    onRemoveFriend: suspend (String) -> Result<Unit>,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    var friendToRemove by remember { mutableStateOf<FriendContact?>(null) }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(StageSurfaceDark)
            .statusBarsPadding()
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Image(
                painter = painterResource(id = R.drawable.theater_app_emblem),
                contentDescription = "Logo Theater Fullday",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .border(1.dp, StageBorder, RoundedCornerShape(10.dp))
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Theater Fullday",
                    style = MaterialTheme.typography.titleMedium,
                    color = StageTextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "Obrolan & Status Pertunjukan",
                    style = MaterialTheme.typography.labelSmall,
                    color = StageTextSecondary
                )
            }
            IconButton(
                onClick = onOpenAddFriend,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("open_add_friend_button")
            ) {
                Icon(
                    imageVector = Icons.Rounded.PersonAdd,
                    contentDescription = "Tambah teman via PIN",
                    tint = StageIndigoSoft
                )
            }
            IconButton(
                onClick = onOpenProfile,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("open_profile_button")
            ) {
                Icon(
                    imageVector = Icons.Rounded.Settings,
                    contentDescription = "Profil dan PIN",
                    tint = StageTextBody
                )
            }
        }

        HorizontalDivider(color = StageBorder)

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Current User Card
            if (profile != null) {
                item(key = "my_profile_card") {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenProfile() }
                            .testTag("home_my_profile_card"),
                        shape = RoundedCornerShape(16.dp),
                        color = StageSurface,
                        border = BorderStroke(1.dp, StageBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            UserAvatar(
                                name = profile.name,
                                photoUrl = profile.photoUrl,
                                size = 44.dp,
                                accentFallback = true,
                                showOnlineDot = true,
                                online = true
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = profile.name,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = StageTextPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = profile.status.ifBlank { "Siap menonton pertunjukan" },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = StageTextSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            if (!profile.pin.isNullOrBlank()) {
                                Surface(
                                    color = StageObsidian,
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, StageBorder)
                                ) {
                                    Text(
                                        text = profile.pin,
                                        fontFamily = MonoFontFamily,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = StageAmber,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Quick Section Switcher
            item(key = "section_nav_row") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val statusActive = activeSection == MainSection.STATUS
                    Surface(
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .clickable { onOpenStatusFeed() }
                            .testTag("nav_status_button"),
                        shape = RoundedCornerShape(14.dp),
                        color = if (statusActive) StageIndigo.copy(alpha = 0.22f) else StageSurface,
                        border = BorderStroke(
                            1.dp,
                            if (statusActive) StageIndigo else StageBorder
                        )
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.PlayCircleOutline,
                                contentDescription = null,
                                tint = StageAmber,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Status Video",
                                style = MaterialTheme.typography.labelLarge,
                                color = StageTextPrimary,
                                maxLines = 1
                            )
                        }
                    }

                    val profileActive = activeSection == MainSection.PROFILE
                    Surface(
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .clickable { onOpenProfile() }
                            .testTag("nav_profile_button"),
                        shape = RoundedCornerShape(14.dp),
                        color = if (profileActive) StageIndigo.copy(alpha = 0.22f) else StageSurface,
                        border = BorderStroke(
                            1.dp,
                            if (profileActive) StageIndigo else StageBorder
                        )
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Settings,
                                contentDescription = null,
                                tint = StageIndigoSoft,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Profil & PIN",
                                style = MaterialTheme.typography.labelLarge,
                                color = StageTextPrimary,
                                maxLines = 1
                            )
                        }
                    }
                }
            }

            // Panggung Utama Room
            item(key = "panggung_utama_card") {
                val isSelected = activeChat is ActiveChatTarget.PanggungUtama &&
                    activeSection == MainSection.CHAT
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenPanggungUtama() }
                        .testTag("panggung_utama_card"),
                    shape = RoundedCornerShape(16.dp),
                    color = if (isSelected) StageIndigo.copy(alpha = 0.2f) else StageSurface,
                    border = BorderStroke(
                        1.dp,
                        if (isSelected) StageIndigo else StageBorderStrong
                    )
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(StageIndigo.copy(alpha = 0.22f))
                                .border(1.dp, StageIndigo.copy(alpha = 0.45f), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.TheaterComedy,
                                contentDescription = null,
                                tint = StageIndigoSoft
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Panggung Utama",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = StageTextPrimary
                                )
                                Surface(
                                    color = StageEmeraldSurface,
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Text(
                                        text = "$stageAttendeeCount hadir",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = StageEmeraldBright,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }
                            Text(
                                text = "Ruang obrolan terbuka semua penonton",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            // Incoming Friend Requests
            if (incomingRequests.isNotEmpty()) {
                item(key = "incoming_requests_header") {
                    Text(
                        text = "Permintaan Pertemanan Masuk (${incomingRequests.size})",
                        style = MaterialTheme.typography.labelMedium,
                        color = StageAmber
                    )
                }
                items(incomingRequests, key = { "in_${it.id}" }) { req ->
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = StageSurfaceElevated,
                        border = BorderStroke(1.dp, StageAmber.copy(alpha = 0.3f))
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                UserAvatar(
                                    name = req.fromName,
                                    photoUrl = req.fromPhotoUrl,
                                    size = 38.dp
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = req.fromName,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = StageTextPrimary
                                    )
                                    Text(
                                        text = req.fromStatus.ifBlank { "Ingin berteman via PIN" },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = StageTextSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { scope.launch { onDeclineOrCancelRequest(req.id) } },
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, StageBorder),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 42.dp)
                                        .testTag("decline_req_${req.id}")
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = null,
                                        tint = StageTextSecondary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(" Tolak", color = StageTextSecondary)
                                }
                                Button(
                                    onClick = { scope.launch { onAcceptRequest(req.fromUid) } },
                                    colors = ButtonDefaults.buttonColors(containerColor = StageEmerald),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 42.dp)
                                        .testTag("accept_req_${req.id}")
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(" Terima", color = Color.White)
                                }
                            }
                        }
                    }
                }
            }

            // Outgoing Friend Requests
            if (outgoingRequests.isNotEmpty()) {
                item(key = "outgoing_requests_header") {
                    Text(
                        text = "Permintaan Terkirim (${outgoingRequests.size})",
                        style = MaterialTheme.typography.labelMedium,
                        color = StageTextSecondary
                    )
                }
                items(outgoingRequests, key = { "out_${it.id}" }) { req ->
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = StageSurface,
                        border = BorderStroke(1.dp, StageBorder)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text(
                                    text = "PIN ${req.toPin}",
                                    fontFamily = MonoFontFamily,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = StageAmber
                                )
                                Text(
                                    text = "Menunggu persetujuan",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = StageTextMuted
                                )
                            }
                            TextButton(
                                onClick = { scope.launch { onDeclineOrCancelRequest(req.id) } },
                                modifier = Modifier.testTag("cancel_req_${req.id}")
                            ) {
                                Text("Batalkan", color = StageErrorSoft)
                            }
                        }
                    }
                }
            }

            // Friends Header
            item(key = "friends_header") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Kontak Teman (${friends.size})",
                        style = MaterialTheme.typography.labelMedium,
                        color = StageTextSecondary
                    )
                    TextButton(onClick = onOpenAddFriend) {
                        Text("+ Tambah PIN", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }

            if (friends.isEmpty()) {
                item(key = "friends_empty") {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = StageSurface,
                        border = BorderStroke(1.dp, StageBorder)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "Belum ada teman yang ditambahkan via PIN.",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextSecondary
                            )
                            Button(
                                onClick = onOpenAddFriend,
                                colors = ButtonDefaults.buttonColors(containerColor = StageSurfaceVariant),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.heightIn(min = 44.dp)
                            ) {
                                Text("Tambah Teman dengan PIN", color = StageIndigoSoft)
                            }
                        }
                    }
                }
            } else {
                items(friends, key = { it.uid }) { friend ->
                    val isSelected = activeChat is ActiveChatTarget.Direct &&
                        activeChat.friendUid == friend.uid &&
                        activeSection == MainSection.CHAT
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenDirectChat(friend) }
                            .testTag("friend_item_${friend.uid}"),
                        shape = RoundedCornerShape(14.dp),
                        color = if (isSelected) StageIndigo.copy(alpha = 0.2f) else StageSurface,
                        border = BorderStroke(
                            1.dp,
                            if (isSelected) StageIndigo else StageBorder
                        )
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            UserAvatar(
                                name = friend.name,
                                photoUrl = friend.photoUrl,
                                size = 42.dp,
                                showOnlineDot = true,
                                online = friend.online
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = friend.name,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = StageTextPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = friend.status.ifBlank {
                                        if (friend.online) "Online" else "Offline"
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (friend.online) StageEmeraldBright else StageTextSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            IconButton(
                                onClick = { onStartVoiceCall(friend) },
                                modifier = Modifier
                                    .size(44.dp)
                                    .testTag("call_friend_${friend.uid}")
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Call,
                                    contentDescription = "Telepon suara ${friend.name}",
                                    tint = StageEmeraldBright,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            IconButton(
                                onClick = { friendToRemove = friend },
                                modifier = Modifier
                                    .size(44.dp)
                                    .testTag("remove_friend_${friend.uid}")
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.DeleteOutline,
                                    contentDescription = "Hapus ${friend.name}",
                                    tint = StageTextMuted,
                                    modifier = Modifier.size(19.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    friendToRemove?.let { target ->
        AlertDialog(
            onDismissRequest = { friendToRemove = null },
            containerColor = StageSurface,
            title = { Text("Hapus Teman?", color = StageTextPrimary) },
            text = {
                Text(
                    "Hapus ${target.name} dari daftar kontak Anda?",
                    color = StageTextBody
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        val uidToRemove = target.uid
                        friendToRemove = null
                        scope.launch { onRemoveFriend(uidToRemove) }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = StageDanger)
                ) {
                    Text("Hapus", color = Color.White)
                }
            },
            dismissButton = {
                TextButton(onClick = { friendToRemove = null }) {
                    Text("Batal", color = StageTextSecondary)
                }
            }
        )
    }
}
