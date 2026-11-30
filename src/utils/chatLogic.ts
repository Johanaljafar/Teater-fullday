const PIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const MAX_SHARED_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_AVATAR_URL_LENGTH = 150000;
export const MAX_AVATAR_HTTPS_LENGTH = 2000;

export function generatePin(length = 8): string {
  if (length < 4 || length > 16) {
    throw new Error('Panjang PIN harus antara 4 hingga 16 karakter.');
  }
  let result = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * PIN_ALPHABET.length);
    result += PIN_ALPHABET.charAt(idx);
  }
  return result;
}

export function normalizePin(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidPin(raw: string): boolean {
  const clean = raw.trim().toUpperCase();
  return /^[A-Z0-9]{8}$/.test(clean);
}

export function getPrivateChatId(uid1: string, uid2: string): string {
  const a = uid1.trim();
  const b = uid2.trim();
  if (!a || !b) {
    throw new Error('UID pengguna tidak valid.');
  }
  if (a === b) {
    throw new Error('Tidak dapat membuat chat pribadi dengan diri sendiri.');
  }
  return [a, b].sort().join('_');
}

export interface SharedFileValidation {
  valid: boolean;
  fileName: string;
  fileMime: string;
  error?: string;
}

export function validateSharedFileMeta(input: {
  name: string;
  size: number;
  type: string;
}): SharedFileValidation {
  const cleanName = input.name.trim().slice(0, 160);
  const cleanMime =
    (input.type || 'application/octet-stream').trim().slice(0, 120) ||
    'application/octet-stream';

  if (!cleanName) {
    return {
      valid: false,
      fileName: '',
      fileMime: cleanMime,
      error: 'Nama file tidak valid.',
    };
  }
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return {
      valid: false,
      fileName: cleanName,
      fileMime: cleanMime,
      error: 'File kosong tidak dapat dikirim.',
    };
  }
  if (input.size > MAX_SHARED_FILE_BYTES) {
    return {
      valid: false,
      fileName: cleanName,
      fileMime: cleanMime,
      error: 'Ukuran file maksimal 10 MB untuk diunggah ke Firebase Storage.',
    };
  }
  return {
    valid: true,
    fileName: cleanName,
    fileMime: cleanMime,
  };
}

export function sanitizeStorageFileName(rawName: string): string {
  const clean = rawName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (clean || 'lampiran').slice(0, 120);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function getFileExtensionLabel(fileName: string, mime?: string): string {
  const parts = fileName.trim().split('.');
  if (parts.length > 1) {
    const ext = parts[parts.length - 1].toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (ext && ext.length <= 6) return ext;
  }
  if (mime) {
    const sub = mime.split('/')[1]?.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (sub && sub.length <= 6) return sub;
  }
  return 'FILE';
}

export interface AuthValidationInput {
  mode: 'login' | 'register';
  name: string;
  email: string;
  password: string;
}

export interface AuthValidationResult {
  valid: boolean;
  errors: {
    name?: string;
    email?: string;
    password?: string;
  };
}

export function validateAuthInput(
  input: AuthValidationInput
): AuthValidationResult {
  const errors: AuthValidationResult['errors'] = {};
  const cleanEmail = input.email.trim();
  const cleanName = input.name.trim();

  if (input.mode === 'register') {
    if (!cleanName) {
      errors.name = 'Nama tampilan wajib diisi.';
    } else if (cleanName.length > 60) {
      errors.name = 'Nama tampilan maksimal 60 karakter.';
    }
  }

  if (!cleanEmail) {
    errors.email = 'Email wajib diisi.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = 'Format email tidak valid.';
  }

  if (!input.password) {
    errors.password = 'Kata sandi wajib diisi.';
  } else if (input.password.length < 6) {
    errors.password = 'Kata sandi minimal 6 karakter.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateStatusText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length > 140) {
    return trimmed.slice(0, 140);
  }
  return trimmed;
}

export function validateMessageText(raw: string): {
  valid: boolean;
  text: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, text: '', error: 'Pesan tidak boleh kosong.' };
  }
  if (trimmed.length > 2000) {
    return {
      valid: false,
      text: trimmed.slice(0, 2000),
      error: 'Pesan maksimal 2000 karakter.',
    };
  }
  return { valid: true, text: trimmed };
}

export function formatTimeLabel(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const date = new Date(timestampMs);
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
}

export type AppScreenPhase =
  | 'auth-loading'
  | 'auth'
  | 'profile-loading'
  | 'main';

export function resolveAppScreenPhase(input: {
  authReady: boolean;
  firebaseUser: { uid: string } | null | undefined;
  hasActiveProfile: boolean;
}): AppScreenPhase {
  if (input.firebaseUser === null) {
    return 'auth';
  }
  if (!input.authReady && input.firebaseUser === undefined) {
    return 'auth-loading';
  }
  if (!input.firebaseUser) {
    return 'auth';
  }
  if (!input.hasActiveProfile) {
    return 'profile-loading';
  }
  return 'main';
}

export function getUnreadRecipientMessageIds(
  messages: ReadonlyArray<{ id: string; uid: string; read?: boolean }>,
  viewerUid: string,
  isGroup: boolean
): string[] {
  if (isGroup || !viewerUid) return [];
  return messages
    .filter((msg) => msg.uid !== viewerUid && msg.read !== true)
    .map((msg) => msg.id);
}

export function shouldTriggerReadReceipts(input: {
  isGroup: boolean;
  isTabVisible: boolean;
  desktopSection: 'chat' | 'status' | 'profile';
  mobileView: 'home' | 'chat' | 'status' | 'profile';
  isDesktopViewport: boolean;
}): boolean {
  if (input.isGroup || !input.isTabVisible) return false;
  if (input.desktopSection !== 'chat') return false;
  return input.isDesktopViewport || input.mobileView === 'chat';
}

export const TYPING_EXPIRY_MS = 6000;

export function isTypingStatusFresh(
  status: { isTyping: boolean; updatedAt: number } | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!status || !status.isTyping) return false;
  if (!Number.isFinite(status.updatedAt) || status.updatedAt <= 0) {
    return false;
  }
  return nowMs - status.updatedAt <= TYPING_EXPIRY_MS;
}

export function insertEmojiAtCursor(
  currentText: string,
  emoji: string,
  selectionStart?: number | null,
  selectionEnd?: number | null
): { nextText: string; nextCaret: number } {
  const len = currentText.length;
  const start =
    typeof selectionStart === 'number' && selectionStart >= 0
      ? Math.min(selectionStart, len)
      : len;
  const end =
    typeof selectionEnd === 'number' && selectionEnd >= start
      ? Math.min(selectionEnd, len)
      : start;
  const nextText =
    currentText.slice(0, start) + emoji + currentText.slice(end);
  return {
    nextText,
    nextCaret: start + emoji.length,
  };
}

export function hasNewIncomingMessageFromOtherUser(
  previousKnownIds: ReadonlySet<string>,
  messages: ReadonlyArray<{ id: string; uid: string }>,
  viewerUid: string
): boolean {
  if (!viewerUid) return false;
  return messages.some(
    (msg) => !previousKnownIds.has(msg.id) && msg.uid !== viewerUid
  );
}

export function filterVisibleMessages<T extends { uid: string }>(
  messages: ReadonlyArray<T>,
  blockedUids: ReadonlySet<string>
): T[] {
  if (blockedUids.size === 0) return [...messages];
  return messages.filter((msg) => !blockedUids.has(msg.uid));
}

const VALID_REPORT_REASONS = new Set([
  'spam',
  'harassment',
  'inappropriate',
  'other',
]);

export function validateReportInput(
  reason: string,
  details: string
): {
  valid: boolean;
  reason: 'spam' | 'harassment' | 'inappropriate' | 'other';
  details: string;
  error?: string;
} {
  const cleanReason = reason.trim();
  const cleanDetails = details.trim();

  if (!VALID_REPORT_REASONS.has(cleanReason)) {
    return {
      valid: false,
      reason: 'other',
      details: cleanDetails.slice(0, 500),
      error: 'Pilih alasan pelaporan yang valid.',
    };
  }

  if (cleanDetails.length > 500) {
    return {
      valid: false,
      reason: cleanReason as 'spam' | 'harassment' | 'inappropriate' | 'other',
      details: cleanDetails.slice(0, 500),
      error: 'Keterangan laporan maksimal 500 karakter.',
    };
  }

  if (cleanReason === 'other' && cleanDetails.length < 5) {
    return {
      valid: false,
      reason: 'other',
      details: cleanDetails,
      error: 'Jelaskan alasan pelaporan minimal 5 karakter.',
    };
  }

  return {
    valid: true,
    reason: cleanReason as 'spam' | 'harassment' | 'inappropriate' | 'other',
    details: cleanDetails,
  };
}

export function validateAvatarPhotoUrl(raw: string): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const clean = raw.trim();
  if (clean === '') {
    return { valid: true, value: '' };
  }

  if (clean.startsWith('https://')) {
    if (clean.length > MAX_AVATAR_HTTPS_LENGTH) {
      return {
        valid: false,
        value: '',
        error: 'URL foto profil terlalu panjang.',
      };
    }
    return { valid: true, value: clean };
  }

  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(clean)) {
    if (clean.length > MAX_AVATAR_URL_LENGTH) {
      return {
        valid: false,
        value: '',
        error: 'Ukuran foto profil melebihi batas setelah dikompresi.',
      };
    }
    return { valid: true, value: clean };
  }

  return {
    valid: false,
    value: '',
    error: 'Format foto profil tidak didukung. Gunakan gambar JPG, PNG, atau WebP.',
  };
}

export function getFriendRequestId(fromUid: string, toUid: string): string {
  const from = fromUid.trim();
  const to = toUid.trim();
  if (!from || !to) {
    throw new Error('UID permintaan pertemanan tidak valid.');
  }
  if (from === to) {
    throw new Error('Tidak dapat mengirim permintaan pertemanan ke diri sendiri.');
  }
  return `${from}_${to}`;
}

export function isIncomingFriendRequestForUser(
  request: { fromUid: string; toUid: string },
  viewerUid: string
): boolean {
  if (!viewerUid) return false;
  return request.toUid === viewerUid && request.fromUid !== viewerUid;
}

export function sortFriendRequestsNewestFirst<T extends { createdAt: number }>(
  requests: ReadonlyArray<T>
): T[] {
  return [...requests].sort((a, b) => b.createdAt - a.createdAt);
}

export const STAGE_PRESENCE_EXPIRY_MS = 75_000;

export function filterActiveStageAttendees<
  T extends {
    uid: string;
    name: string;
    online: boolean;
    lastActiveAt: number;
  },
>(
  attendees: ReadonlyArray<T>,
  input: {
    viewerUid: string;
    blockedUids?: ReadonlySet<string>;
    friendUids?: ReadonlySet<string>;
    nowMs?: number;
  }
): T[] {
  const now = input.nowMs ?? Date.now();
  return attendees
    .filter((item) => {
      if (!item.online) return false;
      if (input.blockedUids?.has(item.uid)) return false;
      if (!Number.isFinite(item.lastActiveAt) || item.lastActiveAt <= 0) {
        return false;
      }
      return now - item.lastActiveAt <= STAGE_PRESENCE_EXPIRY_MS;
    })
    .sort((a, b) => {
      if (a.uid === input.viewerUid && b.uid !== input.viewerUid) return -1;
      if (b.uid === input.viewerUid && a.uid !== input.viewerUid) return 1;
      const aFriend = Boolean(input.friendUids?.has(a.uid));
      const bFriend = Boolean(input.friendUids?.has(b.uid));
      if (aFriend && !bFriend) return -1;
      if (bFriend && !aFriend) return 1;
      return a.name.localeCompare(b.name, 'id');
    });
}



