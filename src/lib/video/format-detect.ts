import type { VideoContainerFormat } from './types.ts';

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = start; i < start + len && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

/**
 * Detects video container format purely from binary magic signatures and headers.
 */
export async function detectVideoFormat(blob: Blob): Promise<VideoContainerFormat> {
  if (blob.size < 12) return 'unknown';

  const headerBuf = await blob.slice(0, Math.min(256, blob.size)).arrayBuffer();
  const bytes = new Uint8Array(headerBuf);

  // 1. RIFF AVI: "RIFF" .... "AVI "
  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'AVI ') {
    return 'avi';
  }

  // 2. EBML (Matroska MKV or WebM): 0x1A 0x45 0xDF 0xA3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    // Search header for DocType string ("webm" or "matroska")
    const text = new TextDecoder('latin1').decode(bytes);
    if (text.includes('webm')) return 'webm';
    if (text.includes('matroska')) return 'mkv';
    return 'mkv';
  }

  // 3. ISO BMFF (MP4 / MOV)
  const boxType = readAscii(bytes, 4, 4);
  if (boxType === 'ftyp') {
    const majorBrand = readAscii(bytes, 8, 4);
    if (majorBrand === 'qt  ') {
      return 'mov';
    }
    // Check compatible brands if major brand is generic
    const headerStr = readAscii(bytes, 8, Math.min(bytes.length - 8, 48));
    if (
      majorBrand === 'mp41' ||
      majorBrand === 'mp42' ||
      majorBrand === 'isom' ||
      majorBrand === 'iso2' ||
      majorBrand === 'avc1' ||
      majorBrand === 'M4V ' ||
      majorBrand === 'M4VP' ||
      majorBrand === 'mp4v' ||
      majorBrand === '3gp4' ||
      majorBrand === '3gp5' ||
      headerStr.includes('mp4') ||
      headerStr.includes('isom')
    ) {
      return 'mp4';
    }
    if (headerStr.includes('qt  ')) {
      return 'mov';
    }
    return 'mp4';
  }

  // Older QuickTime MOV files without ftyp (start with wide/mdat/moov/free/skip)
  if (
    boxType === 'moov' ||
    boxType === 'mdat' ||
    boxType === 'wide' ||
    boxType === 'free' ||
    boxType === 'skip'
  ) {
    return 'mov';
  }

  return 'unknown';
}

export function computeAspectRatio(width?: number, height?: number): string | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(width), Math.round(height));
  const rw = Math.round(width / divisor);
  const rh = Math.round(height / divisor);
  if (rw > 40 || rh > 40) {
    // Normalize common ratios roughly if non-integer gcd
    const ratio = width / height;
    if (Math.abs(ratio - 16 / 9) < 0.03) return '16:9';
    if (Math.abs(ratio - 9 / 16) < 0.03) return '9:16';
    if (Math.abs(ratio - 4 / 3) < 0.03) return '4:3';
    if (Math.abs(ratio - 1) < 0.02) return '1:1';
    return `${ratio.toFixed(2)}:1`;
  }
  return `${rw}:${rh}`;
}
