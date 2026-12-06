/**
 * JPEG binary metadata parser and lossless stripper
 * Handles SOI, APP markers, EXIF, XMP, IPTC, and ICC Profile preservation
 */

export interface JpegAnalysis {
  hasApp1Exif: boolean;
  hasApp1Xmp: boolean;
  hasApp13Iptc: boolean;
  hasComments: boolean;
  orientation: number; // 1 = Normal, > 1 = Rotated
}

/**
 * Extracts EXIF orientation tag (0x0112) from APP1 TIFF header
 */
function extractOrientationFromApp1(dataView: DataView, offset: number, length: number): number {
  try {
    // Check "Exif\0\0"
    if (length < 14) return 1;
    const exifHeader = 
      String.fromCharCode(dataView.getUint8(offset)) +
      String.fromCharCode(dataView.getUint8(offset + 1)) +
      String.fromCharCode(dataView.getUint8(offset + 2)) +
      String.fromCharCode(dataView.getUint8(offset + 3));

    if (exifHeader !== 'Exif') return 1;

    // TIFF Header starts at offset + 6
    const tiffStart = offset + 6;
    const byteOrderMarker = dataView.getUint16(tiffStart);
    let littleEndian = false;

    if (byteOrderMarker === 0x4949) {
      littleEndian = true; // "II" Intel
    } else if (byteOrderMarker === 0x4D4D) {
      littleEndian = false; // "MM" Motorola
    } else {
      return 1;
    }

    const fortyTwo = dataView.getUint16(tiffStart + 2, littleEndian);
    if (fortyTwo !== 42) return 1;

    const firstIfdOffset = dataView.getUint32(tiffStart + 4, littleEndian);
    if (firstIfdOffset < 8 || tiffStart + firstIfdOffset + 2 > offset + length) return 1;

    const ifdOffset = tiffStart + firstIfdOffset;
    const tagCount = dataView.getUint16(ifdOffset, littleEndian);

    for (let i = 0; i < tagCount; i++) {
      const entryOffset = ifdOffset + 2 + i * 12;
      if (entryOffset + 12 > offset + length) break;

      const tagId = dataView.getUint16(entryOffset, littleEndian);
      if (tagId === 0x0112) { // Orientation tag
        const orientation = dataView.getUint16(entryOffset + 8, littleEndian);
        return orientation >= 1 && orientation <= 8 ? orientation : 1;
      }
    }
  } catch {
    // If parsing fails, default to 1 (normal)
    return 1;
  }
  return 1;
}

/**
 * Inspects a JPEG file and detects metadata segments and orientation
 */
export function analyzeJpeg(buffer: ArrayBuffer): JpegAnalysis {
  const dataView = new DataView(buffer);
  const result: JpegAnalysis = {
    hasApp1Exif: false,
    hasApp1Xmp: false,
    hasApp13Iptc: false,
    hasComments: false,
    orientation: 1
  };

  if (buffer.byteLength < 4) return result;
  if (dataView.getUint16(0) !== 0xFFD8) return result; // Not a valid JPEG

  let offset = 2;
  const length = buffer.byteLength;

  while (offset < length) {
    if (dataView.getUint8(offset) !== 0xFF) {
      break;
    }

    const marker = dataView.getUint8(offset + 1);

    // Skip fill bytes (0xFF 0xFF)
    if (marker === 0xFF) {
      offset++;
      continue;
    }

    // Standalone markers without length
    if (marker === 0xD8 || marker === 0xD9 || (marker >= 0xD0 && marker <= 0xD7)) {
      offset += 2;
      continue;
    }

    // Start of Scan (SOS): image data starts, no more headers
    if (marker === 0xDA) {
      break;
    }

    if (offset + 4 > length) break;
    const segmentLength = dataView.getUint16(offset + 2);
    if (segmentLength < 2) break;

    const segmentPayloadOffset = offset + 4;
    const segmentPayloadLength = segmentLength - 2;

    // Check APP1 (0xE1): EXIF / XMP
    if (marker === 0xE1) {
      if (segmentPayloadLength >= 6) {
        const headerStr = String.fromCharCode(
          dataView.getUint8(segmentPayloadOffset),
          dataView.getUint8(segmentPayloadOffset + 1),
          dataView.getUint8(segmentPayloadOffset + 2),
          dataView.getUint8(segmentPayloadOffset + 3)
        );
        if (headerStr === 'Exif') {
          result.hasApp1Exif = true;
          result.orientation = extractOrientationFromApp1(dataView, segmentPayloadOffset, segmentPayloadLength);
        } else if (headerStr.startsWith('http')) {
          result.hasApp1Xmp = true;
        }
      }
    }
    // Check APP13 (0xED): Photoshop 8BIM / IPTC
    else if (marker === 0xED) {
      result.hasApp13Iptc = true;
    }
    // Check COM (0xFE): Comment
    else if (marker === 0xFE) {
      result.hasComments = true;
    }

    offset += 2 + segmentLength;
  }

  return result;
}

/**
 * Performs 100% LOSSLESS binary removal of EXIF, XMP, IPTC, and Comments from JPEG.
 * Preserves:
 * - APP0 (JFIF standard)
 * - APP2 (ICC Profile for exact color gamut fidelity)
 * - APP14 (Adobe color transform for YCbCr/RGB)
 * - DQT, SOF, DHT, DRI, and all SOS pixel data.
 */
export function stripJpegLossless(buffer: ArrayBuffer): Uint8Array {
  const dataView = new DataView(buffer);
  const length = buffer.byteLength;

  if (length < 4 || dataView.getUint16(0) !== 0xFFD8) {
    throw new Error('Invalid JPEG buffer');
  }

  // Pre-calculate segments to keep
  const keepChunks: { start: number; end: number }[] = [];
  
  // Keep SOI marker (0xFF, 0xD8)
  keepChunks.push({ start: 0, end: 2 });

  let offset = 2;
  let sosOffset = -1;

  while (offset < length) {
    if (dataView.getUint8(offset) !== 0xFF) {
      break;
    }

    const marker = dataView.getUint8(offset + 1);

    // Padding byte
    if (marker === 0xFF) {
      offset++;
      continue;
    }

    // Standalone markers
    if (marker === 0xD8 || marker === 0xD9 || (marker >= 0xD0 && marker <= 0xD7)) {
      keepChunks.push({ start: offset, end: offset + 2 });
      offset += 2;
      continue;
    }

    // Start of Scan marker: from here to the end is image scan payload
    if (marker === 0xDA) {
      sosOffset = offset;
      break;
    }

    if (offset + 4 > length) break;
    const segmentLength = dataView.getUint16(offset + 2);
    if (segmentLength < 2) break;

    const segmentEnd = offset + 2 + segmentLength;
    const payloadOffset = offset + 4;
    const payloadLength = segmentLength - 2;

    let shouldStrip = false;

    // APP1 (EXIF / XMP) -> STRIP
    if (marker === 0xE1) {
      shouldStrip = true;
    }
    // APP13 (IPTC / Photoshop 8BIM) -> STRIP
    else if (marker === 0xED) {
      shouldStrip = true;
    }
    // COM (Comment) -> STRIP
    else if (marker === 0xFE) {
      shouldStrip = true;
    }
    // Other APP markers (0xE3-0xEC, 0xEF) -> STRIP if not essential
    else if (marker >= 0xE3 && marker <= 0xEF && marker !== 0xEE) {
      // Keep 0xEE (Adobe color transform), strip arbitrary other APP segments
      shouldStrip = true;
    }
    // APP2 (ICC Profile): KEEP only if it is indeed an ICC profile!
    else if (marker === 0xE2) {
      if (payloadLength >= 12) {
        const iccHeader = String.fromCharCode(
          dataView.getUint8(payloadOffset),
          dataView.getUint8(payloadOffset + 1),
          dataView.getUint8(payloadOffset + 2),
          dataView.getUint8(payloadOffset + 3),
          dataView.getUint8(payloadOffset + 4),
          dataView.getUint8(payloadOffset + 5),
          dataView.getUint8(payloadOffset + 6),
          dataView.getUint8(payloadOffset + 7),
          dataView.getUint8(payloadOffset + 8),
          dataView.getUint8(payloadOffset + 9),
          dataView.getUint8(payloadOffset + 10)
        );
        if (iccHeader.startsWith('ICC_PROFILE')) {
          shouldStrip = false; // Preserve color profile!
        } else {
          shouldStrip = true;
        }
      } else {
        shouldStrip = true;
      }
    }

    if (!shouldStrip) {
      keepChunks.push({ start: offset, end: segmentEnd });
    }

    offset = segmentEnd;
  }

  // If SOS was reached, everything from SOS to end of file is image data
  if (sosOffset !== -1) {
    keepChunks.push({ start: sosOffset, end: length });
  }

  // Calculate total cleaned buffer size
  let totalBytes = 0;
  for (const chunk of keepChunks) {
    totalBytes += (chunk.end - chunk.start);
  }

  // Reassemble clean binary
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
