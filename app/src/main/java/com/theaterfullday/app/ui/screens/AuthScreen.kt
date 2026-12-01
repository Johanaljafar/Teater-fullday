package com.theaterfullday.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Login
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.theaterfullday.app.R
import com.theaterfullday.app.model.LegalTab
import com.theaterfullday.app.ui.components.LegalModalDialog
import com.theaterfullday.app.ui.theme.StageAmber
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageError
import com.theaterfullday.app.ui.theme.StageErrorSoft
import com.theaterfullday.app.ui.theme.StageErrorSurface
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageObsidian
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageTextBody
import com.theaterfullday.app.ui.theme.StageTextMuted
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary

@Composable
fun AuthScreen(
    isSigningIn: Boolean,
    errorMessage: String?,
    onGoogleSignInClick: (android.content.Context) -> Unit,
    onDismissError: () -> Unit
) {
    val context = LocalContext.current
    var legalTab by remember { mutableStateOf<LegalTab?>(null) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(StageObsidian)
            .statusBarsPadding()
            .padding(horizontal = 20.dp, vertical = 24.dp),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 480.dp)
                .verticalScroll(rememberScrollState()),
            shape = RoundedCornerShape(24.dp),
            color = StageSurface,
            border = BorderStroke(1.dp, StageBorderStrong)
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(210.dp)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.theater_stage_banner),
                        contentDescription = "Latar panggung Theater Fullday",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(
                                Brush.verticalGradient(
                                    colors = listOf(
                                        StageObsidian.copy(alpha = 0.25f),
                                        StageObsidian.copy(alpha = 0.65f),
                                        StageSurface
                                    )
                                )
                            )
                    )

                    Column(
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Image(
                                painter = painterResource(id = R.drawable.theater_app_emblem),
                                contentDescription = "Logo Theater Fullday",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(54.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .border(1.dp, StageBorderStrong, RoundedCornerShape(14.dp))
                            )
                            Column {
                                Surface(
                                    color = StageAmber.copy(alpha = 0.16f),
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, StageAmber.copy(alpha = 0.4f))
                                ) {
                                    Text(
                                        text = "THEATER FULLDAY",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = StageAmber,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Panggung Obrolan & Status",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = StageTextPrimary
                                )
                            }
                        }
                    }
                }

                Column(
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Text(
                        text = "Bergabunglah di Panggung Utama, bagikan klip video pertunjukan, tambahkan teman dengan PIN 8 karakter, dan telepon suara langsung.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = StageTextBody
                    )

                    if (!errorMessage.isNullOrBlank()) {
                        Surface(
                            color = StageErrorSurface,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, StageError.copy(alpha = 0.4f))
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = errorMessage,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = StageErrorSoft
                                )
                                TextButton(
                                    onClick = onDismissError,
                                    modifier = Modifier.align(Alignment.End)
                                ) {
                                    Text("Tutup", color = StageTextPrimary)
                                }
                            }
                        }
                    }

                    Button(
                        onClick = { onGoogleSignInClick(context) },
                        enabled = !isSigningIn,
                        colors = ButtonDefaults.buttonColors(containerColor = StageIndigo),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .testTag("google_sign_in_button")
                    ) {
                        if (isSigningIn) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                strokeWidth = 2.dp,
                                color = Color.White
                            )
                            Text(
                                text = "  Menghubungkan ke Google...",
                                color = Color.White,
                                fontWeight = FontWeight.SemiBold
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Rounded.Login,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = "  Masuk dengan Google",
                                color = Color.White,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }

                    HorizontalDivider(color = StageBorder)

                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "Dengan masuk, Anda menyetujui ketentuan komunitas panggung.",
                            style = MaterialTheme.typography.labelSmall,
                            color = StageTextMuted,
                            textAlign = TextAlign.Center
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            TextButton(
                                onClick = { legalTab = LegalTab.PRIVACY },
                                modifier = Modifier.testTag("auth_privacy_button")
                            ) {
                                Text("Privasi", style = MaterialTheme.typography.labelSmall)
                            }
                            Text("·", color = StageTextSecondary)
                            TextButton(
                                onClick = { legalTab = LegalTab.TERMS },
                                modifier = Modifier.testTag("auth_terms_button")
                            ) {
                                Text("Ketentuan", style = MaterialTheme.typography.labelSmall)
                            }
                            Text("·", color = StageTextSecondary)
                            TextButton(
                                onClick = { legalTab = LegalTab.DELETION },
                                modifier = Modifier.testTag("auth_deletion_button")
                            ) {
                                Text("Hapus Akun", style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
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
