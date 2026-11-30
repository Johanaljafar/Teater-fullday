import { validateSharedFileMeta } from './chatLogic';

export const MAX_INLINE_FILE_BYTES = 550 * 1024;
export const FIRESTORE_CHUNK_RAW_BYTES = 450 * 1024;
export const MAX_FIRESTORE_FALLBACK_BYTES = 5 * 1024 * 1024;

export interface LocalFileAttachment {
  fileName: string;
  fileMime: string;
  fileSize: number;
  fileUrl: string;
}

export async function readLocalFilePreviewUrl(
  file: File
): Promise<LocalFileAttachment> {
  const check = validateSharedFileMeta({
    name: file.name,
    size: file.size,
    type: file.type,
  });

  if (!check.valid) {
    throw new Error(check.error || 'File tidak valid.');
  }

  const fileUrl = URL.createObjectURL(file);
  return {
    fileName: check.fileName,
    fileMime: check.fileMime,
    fileSize: file.size,
    fileUrl,
  };
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function splitFileBytesIntoBase64Chunks(
  bytes: Uint8Array,
  chunkSizeBytes: number = FIRESTORE_CHUNK_RAW_BYTES
): string[] {
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSizeBytes) {
    const slice = bytes.subarray(
      offset,
      Math.min(offset + chunkSizeBytes, bytes.length)
    );
    chunks.push(uint8ArrayToBase64(slice));
  }
  return chunks;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName || 'lampiran';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 15_000);
}
