package com.theaterfullday.app.util

enum class StageEmojiCategory(val label: String) {
    ALL("Semua"),
    PANGGUNG("Panggung"),
    REAKSI("Reaksi"),
    BACKSTAGE("Backstage")
}

data class StageEmojiItem(
    val emoji: String,
    val label: String,
    val category: StageEmojiCategory
)

object StageEmojis {
    val items: List<StageEmojiItem> = listOf(
        // Panggung
        StageEmojiItem("🎭", "Teater", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("🎬", "Action", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("🎤", "Cek Sound", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("📜", "Naskah", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("💡", "Lighting", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("🎶", "Cue Audio", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("🎟️", "Tiket", StageEmojiCategory.PANGGUNG),
        StageEmojiItem("🎪", "Pentas", StageEmojiCategory.PANGGUNG),
        // Reaksi
        StageEmojiItem("👏", "Bravo", StageEmojiCategory.REAKSI),
        StageEmojiItem("🔥", "Pecah", StageEmojiCategory.REAKSI),
        StageEmojiItem("✨", "Magis", StageEmojiCategory.REAKSI),
        StageEmojiItem("🌹", "Apresiasi", StageEmojiCategory.REAKSI),
        StageEmojiItem("🤩", "Terpukau", StageEmojiCategory.REAKSI),
        StageEmojiItem("🥹", "Terharu", StageEmojiCategory.REAKSI),
        StageEmojiItem("🙌", "Ovation", StageEmojiCategory.REAKSI),
        StageEmojiItem("🫣", "Grogi", StageEmojiCategory.REAKSI),
        // Backstage
        StageEmojiItem("⏰", "On Stage", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("☕", "Kopi Latihan", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("🎧", "Monitor", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("📣", "Panggilan", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("🪞", "Rias", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("🧵", "Kostum", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("📷", "Dokumentasi", StageEmojiCategory.BACKSTAGE),
        StageEmojiItem("🫡", "Siap Crew", StageEmojiCategory.BACKSTAGE)
    )
}
