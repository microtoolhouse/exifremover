/**
 * PNG binary metadata parser and lossless stripper
 * Handles eXIf, tEXt, zTXt, iTXt, while strictly preserving
 * IHDR, IDAT, PLTE, tRNS (transparency), iCCP/sRGB (color fidelity),
 * and APNG animation chunks (acTL, fcTL, fdAT).
 */

export interface PngAnalysis {
  hasExifChunk: boolean;
  hasTextChunks: boolean;
  hasItxtChunks: boolean;
  hasZtxtChunks: boolean;
  hasTimeChunk: boolean;
  hasTransparency: boolean;
  isAnimated: boolean;
  textTags: Record<string, string>;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

export function isPng(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 8) return false;
  const u8 = new Uint8Array(buffer, 0, 8);
  for (let i = 0; i < 8; i++) {
    if (u8[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

export function analyzePng(buffer: ArrayBuffer): PngAnalysis {
  const result: PngAnalysis = {
    hasExifChunk: false,
    hasTextChunks: false,
    hasItxtChunks: false,
    hasZtxtChunks: false,
    hasTimeChunk: false,
    hasTransparency: false,
    isAnimated: false,
    textTags: {}
  };

  if (!isPng(buffer)) return result;

  const dataView = new DataView(buffer);
  let offset = 8;
  const length = buffer.byteLength;

  while (offset + 12 <= length) {
    const chunkLength = dataView.getUint32(offset);
    const chunkType = String.fromCharCode(
      dataView.getUint8(offset + 4),
      dataView.getUint8(offset + 5),
      dataView.getUint8(offset + 6),
      dataView.getUint8(offset + 7)
    );

    const chunkTotalSize = 12 + chunkLength;
    if (offset + chunkTotalSize > length) break;

    const dataOffset = offset + 8;

    if (chunkType === 'eXIf') {
      result.hasExifChunk = true;
    } else if (chunkType === 'tIME') {
      result.hasTimeChunk = true;
    } else if (chunkType === 'tEXt') {
      result.hasTextChunks = true;
      // Read keyword (null-terminated)
      let nullIndex = -1;
      for (let i = 0; i < chunkLength; i++) {
        if (dataView.getUint8(dataOffset + i) === 0) {
          nullIndex = i;
          break;
        }
      }
      if (nullIndex > 0) {
        let key = '';
        for (let i = 0; i < nullIndex; i++) {
          key += String.fromCharCode(dataView.getUint8(dataOffset + i));
        }
        let val = '';
        for (let i = nullIndex + 1; i < chunkLength; i++) {
          val += String.fromCharCode(dataView.getUint8(dataOffset + i));
        }
        result.textTags[key] = val;
      }
    } else if (chunkType === 'iTXt') {
      result.hasItxtChunks = true;
    } else if (chunkType === 'zTXt') {
      result.hasZtxtChunks = true;
    } else if (chunkType === 'tRNS') {
      result.hasTransparency = true;
    } else if (chunkType === 'acTL') {
      result.isAnimated = true;
    }

    offset += chunkTotalSize;
  }

  return result;
}

/**
 * Strips all metadata chunks (eXIf, tEXt, zTXt, iTXt, dSIG) from PNG losslessly
 */
export function stripPngLossless(buffer: ArrayBuffer): Uint8Array {
  if (!isPng(buffer)) {
    throw new Error('Invalid PNG buffer');
  }

  const dataView = new DataView(buffer);
  const length = buffer.byteLength;
  const keepChunks: { start: number; end: number }[] = [];

  // Keep PNG 8-byte signature
  keepChunks.push({ start: 0, end: 8 });

  let offset = 8;

  while (offset + 12 <= length) {
    const chunkLength = dataView.getUint32(offset);
    const chunkType = String.fromCharCode(
      dataView.getUint8(offset + 4),
      dataView.getUint8(offset + 5),
      dataView.getUint8(offset + 6),
      dataView.getUint8(offset + 7)
    );

    const chunkTotalSize = 12 + chunkLength;
    const chunkEnd = offset + chunkTotalSize;
    if (chunkEnd > length) break;

    // Filter out metadata chunks
    const isMetadata = 
      chunkType === 'eXIf' || 
      chunkType === 'tEXt' || 
      chunkType === 'zTXt' || 
      chunkType === 'iTXt' || 
      chunkType === 'tIME' || 
      chunkType === 'dSIG';

    if (!isMetadata) {
      keepChunks.push({ start: offset, end: chunkEnd });
    }

    offset = chunkEnd;
  }

  // Calculate total cleaned buffer size
  let totalBytes = 0;
  for (const chunk of keepChunks) {
    totalBytes += (chunk.end - chunk.start);
  }

  const cleanBytes = new Uint8Array(totalBytes);
  const sourceBytes = new Uint8Array(buffer);
  let writePos = 0;

  for (const chunk of keepChunks) {
    const chunkLen = chunk.end - chunk.start;
    cleanBytes.set(sourceBytes.subarray(chunk.start, chunk.end), writePos);
    writePos += chunkLen;
  }

  return cleanBytes;
}
