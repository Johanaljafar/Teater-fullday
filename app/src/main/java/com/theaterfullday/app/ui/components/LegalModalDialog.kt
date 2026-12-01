package com.theaterfullday.app.ui.components

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.theaterfullday.app.model.LegalTab
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageBorderStrong
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageIndigoSoft
import com.theaterfullday.app.ui.theme.StageInputBg
import com.theaterfullday.app.ui.theme.StageSurface
import com.theaterfullday.app.ui.theme.StageSurfaceDark
import com.theaterfullday.app.ui.theme.StageTextBody
import com.theaterfullday.app.ui.theme.StageTextPrimary
import com.theaterfullday.app.ui.theme.StageTextSecondary

@Composable
fun LegalModalDialog(
    initialTab: LegalTab,
    onDismiss: () -> Unit
) {
    var activeTab by remember(initialTab) { mutableStateOf(initialTab) }
    val context = LocalContext.current

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 560.dp)
                .testTag("legal_info_modal"),
            shape = RoundedCornerShape(20.dp),
            color = StageSurface,
            border = androidx.compose.foundation.BorderStroke(1.dp, StageBorderStrong)
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(StageIndigo.copy(alpha = 0.2f))
                            .border(1.dp, StageIndigo.copy(alpha = 0.4f), RoundedCornerShape(10.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = when (activeTab) {
                                LegalTab.PRIVACY -> Icons.Rounded.Shield
                                LegalTab.TERMS -> Icons.Rounded.Description
                                LegalTab.DELETION -> Icons.Rounded.DeleteOutline
                            },
                            contentDescription = null,
                            tint = StageIndigoSoft,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    Text(
                        text = "Informasi Privasi & Kepatuhan",
                        style = MaterialTheme.typography.titleMedium,
                        color = StageTextPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("close_legal_modal_button")
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Tutup informasi legal",
                            tint = StageTextSecondary
                        )
                    }
                }

                HorizontalDivider(color = StageBorder)

                Row(
                    modifier = Modifier
                        .padding(horizontal = 16.dp, vertical = 10.dp)
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(StageInputBg)
                        .border(1.dp, StageBorder, RoundedCornerShape(12.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    LegalTab.entries.forEach { tab ->
                        val selected = activeTab == tab
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 40.dp)
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (selected) StageIndigo else Color.Transparent)
                                .clickable { activeTab = tab }
                                .testTag("legal_tab_${tab.name.lowercase()}"),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = tab.label,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                color = if (selected) Color.White else StageTextSecondary,
                                maxLines = 1
                            )
                        }
                    }
                }

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    when (activeTab) {
                        LegalTab.PRIVACY -> {
                            Text(
                                text = "Kebijakan Privasi Theater Fullday",
                                style = MaterialTheme.typography.titleSmall,
                                color = StageTextPrimary
                            )
                            Text(
                                text = "Theater Fullday mengumpulkan data minimal yang diperlukan untuk menjalankan obrolan real-time: alamat email autentikasi Google, nama tampilan, status, PIN pertemanan 8 karakter, pesan, foto terkompresi, dan lampiran file.",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextBody
                            )
                            Text(
                                text = "• Autentikasi dan penyimpanan data menggunakan layanan Google Firebase dengan koneksi terenkripsi (HTTPS/TLS).\n• Data profil tidak dijual kepada pihak ketiga dan hanya dibagikan ke kontak teman yang Anda tambahkan melalui PIN.\n• Anda dapat memperbarui profil, memblokir pengguna, atau menghapus akun permanen kapan saja.",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextBody
                            )
                        }

                        LegalTab.TERMS -> {
                            Text(
                                text = "Syarat & Ketentuan Komunitas",
                                style = MaterialTheme.typography.titleSmall,
                                color = StageTextPrimary
                            )
                            Text(
                                text = "Panggung Utama adalah ruang obrolan terbuka bagi pengguna terdaftar. Demi kenyamanan bersama, setiap pengguna wajib menjaga etika berkomunikasi:",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextBody
                            )
                            Text(
                                text = "• Dilarang mengirim spam, pelecehan, ujaran kebencian, konten eksplisit, atau file berbahaya.\n• Gunakan tombol Laporkan pada pesan pengguna lain apabila menemukan pelanggaran aturan.\n• Pemblokiran langsung menyembunyikan pesan dari akun tersebut dan dapat dikelola ulang di menu Profil.",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextBody
                            )
                        }

                        LegalTab.DELETION -> {
                            Text(
                                text = "Penghapusan Akun & Data Pengguna",
                                style = MaterialTheme.typography.titleSmall,
                                color = StageTextPrimary
                            )
                            Text(
                                text = "Sesuai kebijakan Google Play Console, pengguna Theater Fullday dapat menghapus akun secara langsung dari dalam aplikasi:",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextBody
                            )
                            Text(
                                text = "1. Masuk ke akun Anda, lalu buka tab Profil & PIN.\n2. Pilih bagian Hapus Akun Permanen.\n3. Ketik HAPUS dan selesaikan verifikasi ulang Google jika diminta.\n\nTindakan ini menghapus akun Firebase Auth, profil, email privat, PIN, daftar teman, daftar blokir, dan postingan status Anda.",
                                style = MaterialTheme.typography.bodySmall,
                                color = StageTextBody
                            )
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(StageInputBg)
                            .clickable {
                                runCatching {
                                    val intent = Intent(Intent.ACTION_SENDTO).apply {
                                        data = Uri.parse("mailto:fulldaytheater@gmail.com")
                                    }
                                    context.startActivity(intent)
                                }
                            }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Email,
                            contentDescription = null,
                            tint = StageIndigoSoft,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Kontak privasi: fulldaytheater@gmail.com",
                            style = MaterialTheme.typography.bodySmall,
                            color = StageIndigoSoft
                        )
                    }
                    Spacer(modifier = Modifier.height(4.dp))
                }

                HorizontalDivider(color = StageBorder)

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(StageSurfaceDark)
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.End
                ) {
                    Button(
                        onClick = onDismiss,
                        colors = ButtonDefaults.buttonColors(containerColor = StageIndigo),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .heightIn(min = 44.dp)
                            .testTag("legal_modal_ok_button")
                    ) {
                        Text("Mengerti", color = Color.White)
                    }
                }
            }
        }
    }
}
