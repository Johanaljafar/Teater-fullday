import { uint8ArrayToBase64 } from './fileShare';

export const MAX_AUDIO_DATA_URI_LENGTH = 450_000;
export const MAX_AUDIO_DURATION_SEC = 120;
export const RECOMMENDED_MAX_RECORD_SEC = 90;

const AUDIO_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

export function normalizeAudioMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() || '';
  if (/^audio\/[a-zA-Z0-9.+_-]+$/.test(base)) {
    return base;
  }
  return 'audio/webm';
}

export function validateAudioDataUri(
  dataUri: string,
  durationSec?: number
): {
  valid: boolean;
  dataUri: string;
  durationSec: number;
  error?: string;
} {
  const clean = dataUri.trim();
  const safeDuration =
    typeof durationSec === 'number' && Number.isFinite(durationSec)
      ? Math.max(0, Math.min(MAX_AUDIO_DURATION_SEC, Math.round(durationSec)))
      : 0;

  if (!clean) {
    return {
      valid: false,
      dataUri: '',
      durationSec: safeDuration,
      error: 'Rekaman suara kosong. Coba rekam ulang beberapa detik.',
    };
  }

  if (!/^data:audio\/[a-zA-Z0-9.+_-]+;base64,[A-Za-z0-9+/=]+$/.test(clean)) {
    return {
      valid: false,
      dataUri: '',
      durationSec: safeDuration,
      error: 'Format audio voice note tidak valid.',
    };
  }

  if (clean.length > MAX_AUDIO_DATA_URI_LENGTH) {
    return {
      valid: false,
      dataUri: '',
      durationSec: safeDuration,
      error: 'Durasi voice note terlalu panjang atau ukurannya melebihi batas.',
    };
  }

  return {
    valid: true,
    dataUri: clean,
    durationSec: safeDuration,
  };
}

export async function blobToAudioDataUri(
  blob: Blob,
  durationSec: number
): Promise<{ dataUri: string; durationSec: number }> {
  if (!blob || blob.size <= 0) {
    throw new Error('Rekaman suara kosong. Pastikan mikrofon aktif.');
  }

  const normalizedMime = normalizeAudioMimeType(blob.type || 'audio/webm');
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const base64 = uint8ArrayToBase64(bytes);
  const dataUri = `data:${normalizedMime};base64,${base64}`;

  const check = validateAudioDataUri(dataUri, durationSec);
  if (!check.valid) {
    throw new Error(check.error || 'Voice note tidak valid.');
  }

  return {
    dataUri: check.dataUri,
    durationSec: check.durationSec,
  };
}

export function pickSupportedAudioRecorderMime(): string | undefined {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return undefined;
  }

  for (const candidate of AUDIO_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

export function formatCallDuration(totalSeconds: number): string {
  const safe =
    Number.isFinite(totalSeconds) && totalSeconds > 0
      ? Math.floor(totalSeconds)
      : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatVoiceDuration(totalSeconds?: number): string {
  const safe =
    typeof totalSeconds === 'number' &&
    Number.isFinite(totalSeconds) &&
    totalSeconds > 0
      ? Math.floor(totalSeconds)
      : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
