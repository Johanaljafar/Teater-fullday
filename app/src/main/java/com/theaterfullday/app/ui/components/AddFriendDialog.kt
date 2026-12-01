package com.theaterfullday.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.theaterfullday.app.data.friendlyFirestoreMessage
import com.theaterfullday.app.model.SendFriendRequestResult
import com.theaterfullday.app.ui.theme.MonoFontFamily
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageEmeraldSurface
import com.theaterfullday.app.ui.theme.StageEmeraldText
import com.theaterfullday.app.ui.theme.StageError
import com.theaterfullday.app.ui.theme.StageErrorSoft
import com.theaterfullday.app.ui.theme.StageErrorSurface
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageInputBg
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceVariant
import com.theaterfullday.app.ui.theme.StageTextBody
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary
import com.theaterfullday.app.util.ChatLogic
import kotlinx.coroutines.launch

@Composable
fun AddFriendDialog(
    onDismiss: () -> Unit,
    onSubmitPin: suspend (String) -> Result<SendFriendRequestResult>
) {
    var pinInput by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var successMsg by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .testTag("add_friend_dialog"),
            shape = RoundedCornerShape(20.dp),
            color = StageSurface,
            border = BorderStroke(1.dp, StageBorderStrong)
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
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
                            imageVector = Icons.Rounded.PersonAdd,
                            contentDescription = null,
                            tint = StageIndigoSoft
                        )
                        Text(
                            text = "Tambah Teman via PIN",
                            style = MaterialTheme.typography.titleMedium,
                            color = StageTextPrimary
                        )
                    }
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("close_add_friend_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Tutup dialog tambah teman",
                            tint = StageTextSecondary
                        )
                    }
                }

                Text(
                    text = "Masukkan 8 karakter PIN milik teman Anda untuk mengirim permintaan pertemanan.",
                    style = MaterialTheme.typography.bodySmall,
                    color = StageTextSecondary
                )

                OutlinedTextField(
                    value = pinInput,
                    onValueChange = { raw ->
                        pinInput = ChatLogic.normalizePin(raw).take(8)
                        errorMsg = null
                        successMsg = null
                    },
                    singleLine = true,
                    placeholder = {
                        Text(
                            text = "AB3K7M9P",
                            fontFamily = MonoFontFamily,
                            color = StageTextSecondary.copy(alpha = 0.5f)
                        )
                    },
                    textStyle = TextStyle(
                        fontFamily = MonoFontFamily,
                        fontSize = 18.sp,
                        letterSpacing = 3.sp,
                        color = StageTextPrimary
                    ),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = StageInputBg,
                        unfocusedContainerColor = StageInputBg,
                        focusedBorderColor = StageIndigo,
                        unfocusedBorderColor = StageBorder
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("friend_pin_input")
                )

                errorMsg?.let { msg ->
                    Surface(
                        color = StageErrorSurface,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, StageError.copy(alpha = 0.35f))
                    ) {
                        Text(
                            text = msg,
                            style = MaterialTheme.typography.bodySmall,
                            color = StageErrorSoft,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }

                successMsg?.let { msg ->
                    Surface(
                        color = StageEmeraldSurface,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, StageEmeraldText.copy(alpha = 0.35f))
                    ) {
                        Text(
                            text = msg,
                            style = MaterialTheme.typography.bodySmall,
                            color = StageEmeraldText,
                            modifier = Modifier.padding(12.dp)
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
                            .testTag("cancel_add_friend_button")
                    ) {
                        Text("Tutup", color = StageTextBody)
                    }

                    Button(
                        onClick = {
                            if (busy) return@Button
                            scope.launch {
                                busy = true
                                errorMsg = null
                                successMsg = null
                                onSubmitPin(pinInput)
                                    .onSuccess { res ->
                                        pinInput = ""
                                        successMsg = when (res) {
                                            is SendFriendRequestResult.Accepted ->
                                                "Anda dan ${res.name} sekarang langsung berteman!"
                                            is SendFriendRequestResult.Sent ->
                                                "Permintaan pertemanan terkirim ke PIN ${res.pin}."
                                        }
                                    }
                                    .onFailure { err ->
                                        errorMsg = friendlyFirestoreMessage(
                                            err,
                                            "Gagal mengirim permintaan pertemanan."
                                        )
                                    }
                                busy = false
                            }
                        },
                        enabled = !busy && pinInput.length == 8,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = StageIndigo,
                            disabledContainerColor = StageSurfaceVariant
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1.3f)
                            .heightIn(min = 48.dp)
                            .testTag("submit_add_friend_button")
                    ) {
                        if (busy) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = Color.White
                            )
                        } else {
                            Text("Kirim Permintaan", color = Color.White)
                        }
                    }
                }
            }
        }
    }
}
