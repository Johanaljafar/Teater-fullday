package com.theaterfullday.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.theaterfullday.app.data.friendlyFirestoreMessage
import com.theaterfullday.app.model.ChatMessage
import com.theaterfullday.app.model.ReportReason
import com.theaterfullday.app.model.StageAttendee
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageDanger
import com.theaterfullday.app.ui.theme.StageEmeraldBright
import com.theaterfullday.app.ui.theme.StageError
import com.theaterfullday.app.ui.theme.StageErrorSoft
import com.theaterfullday.app.ui.theme.StageErrorSurface
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageInputBg
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceElevated
import com.theaterfullday.app.ui.theme.StageSurfaceVariant
import com.theaterfullday.app.ui.theme.StageTextBody
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary
import com.theaterfullday.app.util.StageEmojiCategory
import com.theaterfullday.app.util.StageEmojis
import kotlinx.coroutines.launch

@Composable
fun ReportMessageDialog(
    message: ChatMessage,
    onDismiss: () -> Unit,
    onSubmitReport: suspend (ReportReason, String, Boolean) -> Result<Unit>
) {
    var reason by remember { mutableStateOf(ReportReason.SPAM) }
    var details by remember { mutableStateOf("") }
    var alsoBlock by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .testTag("report_message_dialog"),
            shape = RoundedCornerShape(20.dp),
            color = StageSurface,
            border = BorderStroke(1.dp, StageBorderStrong)
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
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
                            imageVector = Icons.Rounded.Flag,
                            contentDescription = null,
                            tint = StageErrorSoft
                        )
                        Text(
                            text = "Laporkan Pesan",
                            style = MaterialTheme.typography.titleMedium,
                            color = StageTextPrimary
                        )
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Tutup laporan",
                            tint = StageTextSecondary
                        )
                    }
                }

                Text(
                    text = "Pengirim: ${message.senderName}",
                    style = MaterialTheme.typography.bodySmall,
                    color = StageTextSecondary
                )

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    ReportReason.entries.forEach { item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { reason = item }
                                .padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(
                                selected = reason == item,
                                onClick = { reason = item }
                            )
                            Text(
                                text = item.label,
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextPrimary
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = details,
                    onValueChange = { if (it.length <= 500) details = it },
                    placeholder = {
                        Text(
                            text = "Keterangan tambahan (wajib min. 5 karakter jika memilih Lainnya)",
                            style = MaterialTheme.typography.bodySmall,
                            color = StageTextSecondary
                        )
                    },
                    maxLines = 3,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = StageInputBg,
                        unfocusedContainerColor = StageInputBg,
                        focusedBorderColor = StageIndigo,
                        unfocusedBorderColor = StageBorder
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("report_details_input")
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { alsoBlock = !alsoBlock },
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Checkbox(checked = alsoBlock, onCheckedChange = { alsoBlock = it })
                    Text(
                        text = "Sekaligus blokir ${message.senderName}",
                        style = MaterialTheme.typography.bodySmall,
                        color = StageTextBody
                    )
                }

                errorMsg?.let { msg ->
                    Surface(
                        color = StageErrorSurface,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, StageError.copy(alpha = 0.3f))
                    ) {
                        Text(
                            text = msg,
                            style = MaterialTheme.typography.bodySmall,
                            color = StageErrorSoft,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        enabled = !busy,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, StageBorder),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                    ) {
                        Text("Batal", color = StageTextBody)
                    }
                    Button(
                        onClick = {
                            if (busy) return@Button
                            scope.launch {
                                busy = true
                                errorMsg = null
                                onSubmitReport(reason, details, alsoBlock)
                                    .onSuccess { onDismiss() }
                                    .onFailure { err ->
                                        errorMsg = friendlyFirestoreMessage(
                                            err,
                                            "Gagal mengirim laporan."
                                        )
                                    }
                                busy = false
                            }
                        },
                        enabled = !busy,
                        colors = ButtonDefaults.buttonColors(containerColor = StageDanger),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1.2f)
                            .heightIn(min = 48.dp)
                            .testTag("submit_report_button")
                    ) {
                        if (busy) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = Color.White
                            )
                        } else {
                            Text("Kirim Laporan", color = Color.White)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StageAttendeesSheet(
    attendees: List<StageAttendee>,
    viewerUid: String,
    friendUids: Set<String>,
    onDismiss: () -> Unit
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = StageSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.Groups,
                    contentDescription = null,
                    tint = StageEmeraldBright
                )
                Text(
                    text = "Hadir di Panggung Utama (${attendees.size})",
                    style = MaterialTheme.typography.titleMedium,
                    color = StageTextPrimary
                )
            }

            if (attendees.isEmpty()) {
                Text(
                    text = "Belum ada penonton aktif lainnya di Panggung Utama saat ini.",
                    style = MaterialTheme.typography.bodySmall,
                    color = StageTextSecondary
                )
            } else {
                LazyColumn(
                    modifier = Modifier.heightIn(max = 360.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(attendees, key = { it.uid }) { attendee ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(StageSurfaceElevated)
                                .border(1.dp, StageBorder, RoundedCornerShape(14.dp))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            UserAvatar(
                                name = attendee.name,
                                photoUrl = attendee.photoUrl,
                                size = 40.dp,
                                showOnlineDot = true,
                                online = true
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = attendee.name,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = StageTextPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (attendee.uid == viewerUid) {
                                        Text(
                                            text = "Anda",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = StageIndigoSoft
                                        )
                                    } else if (friendUids.contains(attendee.uid)) {
                                        Text(
                                            text = "Teman",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = StageEmeraldBright
                                        )
                                    }
                                }
                                if (attendee.status.isNotBlank()) {
                                    Text(
                                        text = attendee.status,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = StageTextSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun StageEmojiPickerSheet(
    onEmojiSelected: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var selectedCategory by remember { mutableStateOf(StageEmojiCategory.ALL) }
    val visibleEmojis = remember(selectedCategory) {
        if (selectedCategory == StageEmojiCategory.ALL) StageEmojis.items
        else StageEmojis.items.filter { it.category == selectedCategory }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = StageSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Stiker & Emoji Panggung",
                style = MaterialTheme.typography.titleMedium,
                color = StageTextPrimary
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StageEmojiCategory.entries.forEach { cat ->
                    FilterChip(
                        selected = selectedCategory == cat,
                        onClick = { selectedCategory = cat },
                        label = { Text(cat.label, maxLines = 1) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = StageIndigo,
                            selectedLabelColor = Color.White,
                            containerColor = StageSurfaceVariant,
                            labelColor = StageTextBody
                        )
                    )
                }
            }

            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                visibleEmojis.forEach { item ->
                    Surface(
                        modifier = Modifier
                            .clickable { onEmojiSelected(item.emoji) }
                            .testTag("emoji_${item.label}"),
                        shape = RoundedCornerShape(12.dp),
                        color = StageSurfaceElevated,
                        border = BorderStroke(1.dp, StageBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(text = item.emoji, fontSize = 18.sp)
                            Text(
                                text = item.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = StageTextBody
                            )
                        }
                    }
                }
            }
            Spacer(modifier = Modifier.height(4.dp))
        }
    }
}
