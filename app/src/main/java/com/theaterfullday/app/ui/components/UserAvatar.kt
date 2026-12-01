package com.theaterfullday.app.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageEmeraldBright
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceVariant
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.util.ImageCompressor

@Composable
fun UserAvatar(
    name: String,
    photoUrl: String?,
    modifier: Modifier = Modifier,
    size: Dp = 42.dp,
    accentFallback: Boolean = false,
    showOnlineDot: Boolean = false,
    online: Boolean = false
) {
    val initial = remember(name) {
        name.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "T"
    }
    val decodedBitmap = remember(photoUrl) {
        if (photoUrl != null && photoUrl.startsWith("data:image/")) {
            ImageCompressor.decodeDataUrlBitmap(photoUrl)?.asImageBitmap()
        } else {
            null
        }
    }

    Box(modifier = modifier.size(size)) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(CircleShape)
                .background(
                    if (accentFallback) StageIndigo.copy(alpha = 0.28f) else StageSurfaceVariant
                )
                .border(1.dp, StageBorder, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            when {
                decodedBitmap != null -> {
                    Image(
                        bitmap = decodedBitmap,
                        contentDescription = "Foto profil $name",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                !photoUrl.isNullOrBlank() && photoUrl.startsWith("https://") -> {
                    AsyncImage(
                        model = photoUrl,
                        contentDescription = "Foto profil $name",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                else -> {
                    Text(
                        text = initial,
                        color = if (accentFallback) StageIndigoSoft else StageTextPrimary,
                        fontSize = (size.value * 0.4f).sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }

        if (showOnlineDot) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .size((size.value * 0.28f).dp.coerceAtLeast(10.dp))
                    .clip(CircleShape)
                    .background(if (online) StageEmeraldBright else Color(0xFF56596B))
                    .border(2.dp, StageSurface, CircleShape)
            )
        }
    }
}
