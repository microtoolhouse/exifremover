/**
 * WebP binary metadata parser and lossless stripper
 * Handles RIFF container, VP8X flags, and EXIF/XMP chunks
 * Preserves VP8, VP8L, ALPH, ANIM, ANMF, and ICCP chunks.
 */

export interface WebpAnalysis {
  isExtended: boolean;
  hasExifChunk: boolean;
  hasXmpChunk: boolean;
  hasIccProfile: boolean;
  hasAlpha: boolean;
  isAnimated: boolean;
}

export function isWebp(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const u8 = new Uint8Array(buffer);
  // 'RIFF'
  const isRiff = u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46;
  // 'WEBP'
  const isWebp = u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50;
  return isRiff && isWebp;
}

export function analyzeWebp(buffer: ArrayBuffer): WebpAnalysis {
  const result: WebpAnalysis = {
    isExtended: false,
    hasExifChunk: false,
    hasXmpChunk: false,
    hasIccProfile: false,
    hasAlpha: false,
    isAnimated: false
  };

  if (!isWebp(buffer)) return result;

  const dataView = new DataView(buffer);
  let offset = 12;
  const length = buffer.byteLength;

  while (offset + 8 <= length) {
    const fourCC = String.fromCharCode(
      dataView.getUint8(offset),
      dataView.getUint8(offset + 1),
      dataView.getUint8(offset + 2),
      dataView.getUint8(offset + 3)
    );

    const chunkSize = dataView.getUint32(offset + 4, true); // Little-endian
    const paddedSize = chunkSize + (chunkSize & 1); // Padded to even byte

    if (fourCC === 'VP8X') {
      result.isExtended = true;
      if (chunkSize >= 10 && offset + 8 + 4 <= length) {
        const flags = dataView.getUint32(offset + 8, true);
        if (flags & 0x08) result.hasExifChunk = true;
        if (flags & 0x04) result.hasXmpChunk = true;
        if (flags & 0x20) result.hasIccProfile = true;
        if (flags & 0x10) result.hasAlpha = true;
        if (flags & 0x02) result.isAnimated = true;
      }
    } else if (fourCC === 'EXIF') {
      result.hasExifChunk = true;
    } else if (fourCC === 'XMP ') {
      result.hasXmpChunk = true;
    } else if (fourCC === 'ICCP') {
      result.hasIccProfile = true;
    } else if (fourCC === 'ALPH') {
      result.hasAlpha = true;
    } else if (fourCC === 'ANIM') {
      result.isAnimated = true;
    }

    offset += 8 + paddedSize;
  }

  return result;
}

/**
 * Strips EXIF and XMP chunks from WebP losslessly, updates VP8X flags,
 * and fixes the RIFF length header.
 */
export function stripWebpLossless(buffer: ArrayBuffer): Uint8Array {
  if (!isWebp(buffer)) {
    throw new Error('Invalid WebP buffer');
  }

  const dataView = new DataView(buffer);
  const length = buffer.byteLength;

  const keepChunks: { start: number; end: number; isVp8x?: boolean }[] = [];
  let vp8xOffset = -1;

  let offset = 12;

  while (offset + 8 <= length) {
    const fourCC = String.fromCharCode(
      dataView.getUint8(offset),
      dataView.getUint8(offset + 1),
      dataView.getUint8(offset + 2),
      dataView.getUint8(offset + 3)
    );

    const chunkSize = dataView.getUint32(offset + 4, true);
    const paddedSize = chunkSize + (chunkSize & 1);
    const chunkEnd = Math.min(offset + 8 + paddedSize, length);

    if (fourCC === 'VP8X') {
      vp8xOffset = offset;
      keepChunks.push({ start: offset, end: chunkEnd, isVp8x: true });
    } else if (fourCC === 'EXIF' || fourCC === 'XMP ') {
      // Strip metadata chunks!
    } else {
      keepChunks.push({ start: offset, end: chunkEnd });
    }

    offset = chunkEnd;
  }

  // Calculate new total size
  let payloadBytes = 0;
  for (const chunk of keepChunks) {
    payloadBytes += (chunk.end - chunk.start);
  }

  const totalLength = 12 + payloadBytes;
  const cleanBytes = new Uint8Array(totalLength);
  const sourceBytes = new Uint8Array(buffer);

  // Copy RIFF header (12 bytes)
  cleanBytes.set(sourceBytes.subarray(0, 12), 0);

  // Set new RIFF file size (totalLength - 8)
  const cleanDataView = new DataView(cleanBytes.buffer);
  cleanDataView.setUint32(4, totalLength - 8, true);

  // Copy retained chunks
  let writePos = 12;
  for (const chunk of keepChunks) {
    const chunkLen = chunk.end - chunk.start;
    cleanBytes.set(sourceBytes.subarray(chunk.start, chunk.end), writePos);

    // If this was the VP8X chunk, clear EXIF and XMP flags in the copy
    if (chunk.isVp8x && writePos + 8 + 4 <= totalLength) {
      const currentFlags = cleanDataView.getUint32(writePos + 8, true);
      // Mask out EXIF (0x08) and XMP (0x04)
      const newFlags = currentFlags & ~0x0C;
      cleanDataView.setUint32(writePos + 8, newFlags, true);
    }

    writePos += chunkLen;
  }

  return cleanBytes;
}
