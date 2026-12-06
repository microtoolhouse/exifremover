import type { SupportedFormat } from '../metadata/types';

/**
 * Formats bytes to human readable string (KB, MB)
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Detects format accurately by inspecting initial magic bytes of an ArrayBuffer
 */
export function detectFormatFromBuffer(buffer: ArrayBuffer): SupportedFormat {
  if (buffer.byteLength < 12) return 'unknown';
  const u8 = new Uint8Array(buffer);

  // JPEG: FF D8 FF
  if (u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47 &&
    u8[4] === 0x0D && u8[5] === 0x0A && u8[6] === 0x1A && u8[7] === 0x0A
  ) {
    return 'png';
  }

  // WebP: RIFF .... WEBP
  if (
    u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && // RIFF
    u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50 // WEBP
  ) {
    return 'webp';
  }

  // GIF: GIF87a or GIF89a
  if (
    u8[0] === 0x47 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x38 &&
    (u8[4] === 0x37 || u8[4] === 0x39) && u8[5] === 0x61
  ) {
    return 'gif';
  }

  return 'unknown';
}

/**
 * Creates a clean safe output filename preserving extension
 */
export function getCleanedFilename(originalName: string): string {
  const lastDot = originalName.lastIndexOf('.');
  if (lastDot === -1) {
    return `${originalName}-clean`;
  }
  const base = originalName.substring(0, lastDot);
  const ext = originalName.substring(lastDot);
  return `${base}-clean${ext}`;
}
