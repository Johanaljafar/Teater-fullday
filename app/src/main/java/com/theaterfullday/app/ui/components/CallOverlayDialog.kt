package com.theaterfullday.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.theaterfullday.app.model.CallSession
import com.theaterfullday.app.model.CallStatus
import com.theaterfullday.app.ui.theme.MonoFontFamily
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageDanger
import com.theaterfullday.app.ui.theme.StageEmerald
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceVariant
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary
import com.theaterfullday.app.viewmodel.ActiveCallUiState
import com.theaterfullday.app.viewmodel.CallDirection
import java.util.Locale

private fun formatCallDuration(seconds: Int): String {
    val mins = seconds / 60
    val secs = seconds % 60
    return String.format(Locale.US, "%02d:%02d", mins, secs)
}

@Composable
fun IncomingCallBanner(
    call: CallSession,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .testTag("incoming_call_banner"),
        shape = RoundedCornerShape(18.dp),
        color = StageSurface,
        border = BorderStroke(1.dp, StageEmerald.copy(alpha = 0.5f)),
        shadowElevation = 8.dp
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            UserAvatar(
                name = call.callerName,
                photoUrl = call.callerPhotoUrl,
                size = 44.dp,
                accentFallback = true
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = call.callerName,
                    style = MaterialTheme.typography.titleSmall,
                    color = StageTextPrimary
                )
                Text(
                    text = "Panggilan suara masuk...",
                    style = MaterialTheme.typography.bodySmall,
                    color = StageEmerald
                )
            }
            IconButton(
                onClick = onDecline,
                colors = IconButtonDefaults.iconButtonColors(
                    containerColor = StageDanger,
                    contentColor = Color.White
                ),
                modifier = Modifier
                    .size(48.dp)
                    .testTag("decline_call_button")
            ) {
                Icon(
                    imageVector = Icons.Rounded.CallEnd,
                    contentDescription = "Tolak panggilan"
                )
            }
            IconButton(
                onClick = onAccept,
                colors = IconButtonDefaults.iconButtonColors(
                    containerColor = StageEmerald,
                    contentColor = Color.White
                ),
                modifier = Modifier
                    .size(48.dp)
                    .testTag("accept_call_button")
            ) {
                Icon(
                    imageVector = Icons.Rounded.Call,
                    contentDescription = "Terima panggilan"
                )
            }
        }
    }
}

@Composable
fun ActiveCallDialog(
    callState: ActiveCallUiState,
    onToggleMute: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onHangup: () -> Unit
) {
    val peerName = if (callState.direction == CallDirection.OUTGOING) {
        callState.session.calleeName
    } else {
        callState.session.callerName
    }
    val peerPhoto = if (callState.direction == CallDirection.OUTGOING) {
        callState.session.calleePhotoUrl
    } else {
        callState.session.callerPhotoUrl
    }

    val subtitle = when {
        callState.session.status == CallStatus.RINGING &&
            callState.direction == CallDirection.OUTGOING -> "Memanggil..."
        callState.connectionState == "connected" ->
            formatCallDuration(callState.durationSec)
        callState.connectionState == "failed" -> "Koneksi terputus"
        else -> "Menghubungkan suara..."
    }

    Dialog(onDismissRequest = {}) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .testTag("active_call_dialog"),
            shape = RoundedCornerShape(24.dp),
            color = StageSurface,
            border = BorderStroke(1.dp, StageBorderStrong)
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(88.dp)
                        .clip(CircleShape)
                        .background(StageIndigo.copy(alpha = 0.16f)),
                    contentAlignment = Alignment.Center
                ) {
                    UserAvatar(
                        name = peerName,
                        photoUrl = peerPhoto,
                        size = 76.dp,
                        accentFallback = true
                    )
                }

                Text(
                    text = peerName,
                    style = MaterialTheme.typography.headlineSmall,
                    color = StageTextPrimary,
                    fontWeight = FontWeight.SemiBold
                )

                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodyMedium,
                    fontFamily = if (callState.connectionState == "connected") MonoFontFamily else MaterialTheme.typography.bodyMedium.fontFamily,
                    color = if (callState.connectionState == "connected") StageEmerald else StageIndigoSoft
                )

                Spacer(modifier = Modifier.height(6.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        IconButton(
                            onClick = onToggleMute,
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = if (callState.isMuted) StageIndigo else StageSurfaceVariant,
                                contentColor = Color.White
                            ),
                            modifier = Modifier
                                .size(54.dp)
                                .testTag("call_mute_button")
                        ) {
                            Icon(
                                imageVector = if (callState.isMuted) Icons.Rounded.MicOff else Icons.Rounded.Mic,
                                contentDescription = if (callState.isMuted) "Aktifkan mikrofon" else "Bisukan mikrofon"
                            )
                        }
                        Text(
                            text = if (callState.isMuted) "Dibisukan" else "Mikrofon",
                            style = MaterialTheme.typography.labelSmall,
                            color = StageTextSecondary,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }

                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        IconButton(
                            onClick = onToggleSpeaker,
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = if (callState.isSpeakerOn) StageIndigo else StageSurfaceVariant,
                                contentColor = Color.White
                            ),
                            modifier = Modifier
                                .size(54.dp)
                                .testTag("call_speaker_button")
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.VolumeUp,
                                contentDescription = "Alihkan speaker"
                            )
                        }
                        Text(
                            text = if (callState.isSpeakerOn) "Speaker" else "Earpiece",
                            style = MaterialTheme.typography.labelSmall,
                            color = StageTextSecondary,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }
                }

                Spacer(modifier = Modifier.height(4.dp))

                Button(
                    onClick = onHangup,
                    colors = ButtonDefaults.buttonColors(containerColor = StageDanger),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 50.dp)
                        .testTag("hangup_call_button")
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CallEnd,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = "  Akhiri Panggilan",
                        color = Color.White,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }
}
