export interface StageEmojiItem {
  emoji: string;
  label: string;
  category: 'panggung' | 'reaksi' | 'backstage';
}

export interface StageEmojiCategory {
  id: 'all' | StageEmojiItem['category'];
  label: string;
}

export const STAGE_EMOJI_CATEGORIES: StageEmojiCategory[] = [
  { id: 'all', label: 'Semua' },
  { id: 'panggung', label: 'Panggung' },
  { id: 'reaksi', label: 'Reaksi' },
  { id: 'backstage', label: 'Backstage' },
];

export const STAGE_EMOJIS: StageEmojiItem[] = [
  // Panggung
  { emoji: '🎭', label: 'Teater', category: 'panggung' },
  { emoji: '🎬', label: 'Action', category: 'panggung' },
  { emoji: '🎤', label: 'Cek Sound', category: 'panggung' },
  { emoji: '📜', label: 'Naskah', category: 'panggung' },
  { emoji: '💡', label: 'Lighting', category: 'panggung' },
  { emoji: '🎶', label: 'Cue Audio', category: 'panggung' },
  { emoji: '🎟️', label: 'Tiket', category: 'panggung' },
  { emoji: '🎪', label: 'Pentas', category: 'panggung' },

  // Reaksi
  { emoji: '👏', label: 'Bravo', category: 'reaksi' },
  { emoji: '🔥', label: 'Pecah', category: 'reaksi' },
  { emoji: '✨', label: 'Magis', category: 'reaksi' },
  { emoji: '🌹', label: 'Apresiasi', category: 'reaksi' },
  { emoji: '🤩', label: 'Terpukau', category: 'reaksi' },
  { emoji: '🥹', label: 'Terharu', category: 'reaksi' },
  { emoji: '🙌', label: 'Ovation', category: 'reaksi' },
  { emoji: '🫣', label: 'Grogi', category: 'reaksi' },

  // Backstage
  { emoji: '⏰', label: 'On Stage', category: 'backstage' },
  { emoji: '☕', label: 'Kopi Latihan', category: 'backstage' },
  { emoji: '🎧', label: 'Monitor', category: 'backstage' },
  { emoji: '📣', label: 'Panggilan', category: 'backstage' },
  { emoji: '🪞', label: 'Rias', category: 'backstage' },
  { emoji: '🧵', label: 'Kostum', category: 'backstage' },
  { emoji: '📷', label: 'Dokumentasi', category: 'backstage' },
  { emoji: '🫡', label: 'Siap Crew', category: 'backstage' },
];
