import type {
  AudioStreamInfo,
  VideoContainerFormat,
  VideoMetadataSummary,
  VideoStreamInfo
} from './types.ts';
import { computeAspectRatio } from './format-detect.ts';

const MAC_EPOCH_OFFSET_SEC = 2082844800; // Seconds between 1904-01-01 and 1970-01-01
const XMP_UUID_HEX = 'be7acfcb97a942e89c71999491e3afac';

const STRIP_BOX_TYPES = new Set([
  'udta',
  'meta',
  'XMP_'
]);

const CONTAINER_BOX_TYPES = new Set([
  'moov',
  'trak',
  'mdia',
  'minf',
  'stbl',
  'edts',
  'dinf'
]);

interface BoxHeader {
  type: string;
  start: number;
  headerSize: number;
  size: number;
  end: number;
}

function readFourCC(view: DataView, offset: number): string {
  return (
    String.fromCharCode(view.getUint8(offset)) +
    String.fromCharCode(view.getUint8(offset + 1)) +
    String.fromCharCode(view.getUint8(offset + 2)) +
    String.fromCharCode(view.getUint8(offset + 3))
  );
}

function readUuidHex(bytes: Uint8Array, offset: number): string {
  let hex = '';
  for (let i = 0; i < 16 && offset + i < bytes.length; i++) {
    hex += bytes[offset + i].toString(16).padStart(2, '0');
  }
  return hex;
}

function formatMacTimestamp(macSeconds: number): string | undefined {
  if (!macSeconds || macSeconds <= 0) return undefined;
  const unixMs = (macSeconds - MAC_EPOCH_OFFSET_SEC) * 1000;
  // Sanity check range: 1980 to 2100
  if (unixMs < 315532800000 || unixMs > 4102444800000) return undefined;
  const d = new Date(unixMs);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
}

function decodeIso639(packed: number): string | undefined {
  const c1 = ((packed >> 10) & 0x1f) + 0x60;
  const c2 = ((packed >> 5) & 0x1f) + 0x60;
  const c3 = (packed & 0x1f) + 0x60;
  if (c1 < 97 || c1 > 122 || c2 < 97 || c2 > 122 || c3 < 97 || c3 > 122) {
    return undefined;
  }
  const code = String.fromCharCode(c1, c2, c3);
  return code === 'und' ? undefined : code;
}

function mapVideoCodecName(fourcc: string): string {
  const map: Record<string, string> = {
    avc1: 'H.264 / AVC (avc1)',
    avc3: 'H.264 / AVC (avc3)',
    hvc1: 'H.265 / HEVC (hvc1)',
    hev1: 'H.265 / HEVC (hev1)',
    vp09: 'VP9 (vp09)',
    vp08: 'VP8 (vp08)',
    av01: 'AV1 (av01)',
    mp4v: 'MPEG-4 Part 2 (mp4v)',
    apcn: 'Apple ProRes 422 (apcn)',
    apch: 'Apple ProRes 422 HQ (apch)',
    ap4h: 'Apple ProRes 4444 (ap4h)',
    jpeg: 'Motion JPEG'
  };
  return map[fourcc] || fourcc;
}

function mapAudioCodecName(fourcc: string): string {
  const map: Record<string, string> = {
    mp4a: 'AAC (mp4a)',
    'ac-3': 'Dolby Digital AC-3',
    'ec-3': 'Dolby Digital Plus E-AC-3',
    Opus: 'Opus',
    alac: 'Apple Lossless (ALAC)',
    lpcm: 'Linear PCM',
    sowt: 'PCM Little-Endian (sowt)',
    twos: 'PCM Big-Endian (twos)',
    fLaC: 'FLAC'
  };
  return map[fourcc] || fourcc;
}

function parseChildBoxes(bytes: Uint8Array, start: number, end: number): BoxHeader[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const boxes: BoxHeader[] = [];
  let offset = start;

  while (offset + 8 <= end) {
    const size32 = view.getUint32(offset, false);
    const type = readFourCC(view, offset + 4);
    let headerSize = 8;
    let size = size32;

    if (size32 === 1) {
      if (offset + 16 > end) break;
      const hi = view.getUint32(offset + 8, false);
      const lo = view.getUint32(offset + 12, false);
      size = hi * 4294967296 + lo;
      headerSize = 16;
    } else if (size32 === 0) {
      size = end - offset;
    }

    if (size < headerSize || offset + size > end) break;
    boxes.push({
      type,
      start: offset,
      headerSize,
      size,
      end: offset + size
    });
    offset += size;
  }

  return boxes;
}

async function scanTopLevelBoxes(blob: Blob): Promise<BoxHeader[]> {
  const boxes: BoxHeader[] = [];
  let offset = 0;
  const totalSize = blob.size;

  while (offset + 8 <= totalSize) {
    const hdrBuf = await blob.slice(offset, Math.min(offset + 16, totalSize)).arrayBuffer();
    const view = new DataView(hdrBuf);
    const size32 = view.getUint32(0, false);
    const type = readFourCC(view, 4);
    let headerSize = 8;
    let size = size32;

    if (size32 === 1) {
      if (hdrBuf.byteLength < 16) break;
      const hi = view.getUint32(8, false);
      const lo = view.getUint32(12, false);
      size = hi * 4294967296 + lo;
      headerSize = 16;
    } else if (size32 === 0) {
      size = totalSize - offset;
    }

    if (size < headerSize || offset + size > totalSize) break;
    boxes.push({
      type,
      start: offset,
      headerSize,
      size,
      end: offset + size
    });
    offset += size;
  }

  return boxes;
}

function decodeTextPayload(bytes: Uint8Array, start: number, end: number): string {
  const raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(start, end));
  return raw.replace(/\0/g, '').trim();
}

function extractMetaTags(
  bytes: Uint8Array,
  metaBox: BoxHeader,
  summary: VideoMetadataSummary
) {
  // QuickTime 'meta' may be a FullBox (4 bytes version+flags) or plain container
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let childStart = metaBox.start + metaBox.headerSize;

  // Check if first 4 bytes are version/flags (followed by valid box like 'hdlr' or 'keys' or 'ilst')
  if (childStart + 12 <= metaBox.end) {
    const potentialSizeNoSkip = view.getUint32(childStart, false);
    const potentialTypeNoSkip = readFourCC(view, childStart + 4);
    const knownMetaChildren = new Set(['hdlr', 'keys', 'ilst', 'free', 'mhdr']);
    if (!knownMetaChildren.has(potentialTypeNoSkip) && childStart + 16 <= metaBox.end) {
      const potentialTypeSkip4 = readFourCC(view, childStart + 8);
      if (knownMetaChildren.has(potentialTypeSkip4) || potentialSizeNoSkip === 0) {
        childStart += 4;
      }
    }
  }

  const children = parseChildBoxes(bytes, childStart, metaBox.end);
  const keyTable: string[] = [];

  // 1. Read 'keys' box (QuickTime MDTA keys)
  const keysBox = children.find((b) => b.type === 'keys');
  if (keysBox && keysBox.start + 16 <= keysBox.end) {
    const entryCount = view.getUint32(keysBox.start + keysBox.headerSize + 4, false);
    let pos = keysBox.start + keysBox.headerSize + 8;
    for (let i = 0; i < entryCount && pos + 8 <= keysBox.end; i++) {
      const keySize = view.getUint32(pos, false);
      if (keySize < 8 || pos + keySize > keysBox.end) break;
      const keyName = decodeTextPayload(bytes, pos + 8, pos + keySize);
      keyTable.push(keyName);
      pos += keySize;
    }
  }

  // 2. Read 'ilst' items
  const ilstBox = children.find((b) => b.type === 'ilst');
  if (ilstBox) {
    const items = parseChildBoxes(bytes, ilstBox.start + ilstBox.headerSize, ilstBox.end);
    for (const item of items) {
      let tagName = item.type;
      // Numeric index (1-based) into keyTable when using mdta keys
      const itemIndex = view.getUint32(item.start + 4, false);
      if (keyTable.length > 0 && itemIndex >= 1 && itemIndex <= keyTable.length) {
        tagName = keyTable[itemIndex - 1];
      }

      // Extract 'data' sub-box value
      const subBoxes = parseChildBoxes(bytes, item.start + item.headerSize, item.end);
      const dataBox = subBoxes.find((b) => b.type === 'data');
      let value = '';
      if (dataBox && dataBox.start + dataBox.headerSize + 8 <= dataBox.end) {
        value = decodeTextPayload(bytes, dataBox.start + dataBox.headerSize + 8, dataBox.end);
      } else {
        value = decodeTextPayload(bytes, item.start + item.headerSize, item.end);
      }

      if (!value) continue;
      summary.rawTags[tagName] = value;
      summary.hasDescriptiveMetadata = true;

      const lowerKey = tagName.toLowerCase();
      if (lowerKey.includes('location') || tagName === '©xyz') {
        summary.gpsLocation = value;
      } else if (tagName === '©nam' || lowerKey.endsWith('.title')) {
        summary.title = summary.title || value;
      } else if (tagName === '©des' || tagName === 'desc' || lowerKey.includes('description')) {
        summary.description = summary.description || value;
      } else if (tagName === '©cmt' || lowerKey.includes('comment')) {
        summary.comment = summary.comment || value;
      } else if (tagName === '©cpy' || lowerKey.includes('copyright')) {
        summary.copyright = summary.copyright || value;
      } else if (tagName === '©too' || lowerKey.includes('encoder')) {
        summary.encoder = summary.encoder || value;
      } else if (lowerKey.includes('software')) {
        summary.software = summary.software || value;
      } else if (lowerKey.includes('make') || lowerKey.includes('model')) {
        summary.deviceInfo = summary.deviceInfo ? `${summary.deviceInfo} ${value}` : value;
      } else if (tagName === '©day' || lowerKey.includes('creationdate')) {
        summary.creationDate = summary.creationDate || value;
      }
    }
  }
}

function extractUdtaTags(
  bytes: Uint8Array,
  udtaBox: BoxHeader,
  summary: VideoMetadataSummary
) {
  const children = parseChildBoxes(bytes, udtaBox.start + udtaBox.headerSize, udtaBox.end);
  for (const child of children) {
    if (child.type === 'meta') {
      summary.detectedMetadataAtoms.push('udta.meta');
      extractMetaTags(bytes, child, summary);
      continue;
    }

    if (child.type === 'XMP_' || child.type === 'uuid') {
      summary.detectedMetadataAtoms.push(`udta.${child.type}`);
      summary.hasDescriptiveMetadata = true;
      continue;
    }

    // Standard Apple / QuickTime ©-prefixed atoms in udta (©xyz, ©nam, ©too, ©day, ©cmt, ©cpy)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let val = '';
    if (child.size >= 12) {
      // QuickTime udta strings often have 2-byte length + 2-byte language before UTF-8 string
      const strLen = view.getUint16(child.start + child.headerSize, false);
      if (strLen > 0 && child.start + child.headerSize + 4 + strLen <= child.end) {
        val = decodeTextPayload(
          bytes,
          child.start + child.headerSize + 4,
          child.start + child.headerSize + 4 + strLen
        );
      } else {
        val = decodeTextPayload(bytes, child.start + child.headerSize, child.end);
      }
    }

    if (val) {
      summary.rawTags[child.type] = val;
      summary.hasDescriptiveMetadata = true;

      if (child.type === '©xyz' || child.type === 'loci') {
        summary.gpsLocation = summary.gpsLocation || val;
      } else if (child.type === '©nam') {
        summary.title = summary.title || val;
      } else if (child.type === '©too') {
        summary.encoder = summary.encoder || val;
      } else if (child.type === '©cmt') {
        summary.comment = summary.comment || val;
      } else if (child.type === '©cpy') {
        summary.copyright = summary.copyright || val;
      } else if (child.type === '©day') {
        summary.creationDate = summary.creationDate || val;
      }
    }
  }
}

function getRotationFromMatrix(view: DataView, matrixOffset: number): number {
  // 3x3 matrix of 32-bit values; a, b, u, c, d, v, tx, ty, w (16.16 for a,b,c,d)
  const a = view.getInt32(matrixOffset, false) / 65536;
  const b = view.getInt32(matrixOffset + 4, false) / 65536;
  const angle = Math.round((Math.atan2(b, a) * 180) / Math.PI);
  return ((angle % 360) + 360) % 360;
}

function inspectMoovBuffer(bytes: Uint8Array, summary: VideoMetadataSummary) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const moovChildren = parseChildBoxes(bytes, 8, bytes.byteLength);

  for (const box of moovChildren) {
    if (box.type === 'mvhd') {
      const version = bytes[box.start + 8];
      let creationTime = 0;
      let modTime = 0;
      let timescale = 1;
      let duration = 0;

      if (version === 1 && box.size >= 40) {
        creationTime = Number(view.getBigUint64(box.start + 12, false));
        modTime = Number(view.getBigUint64(box.start + 20, false));
        timescale = view.getUint32(box.start + 28, false);
        duration = Number(view.getBigUint64(box.start + 32, false));
      } else if (box.size >= 32) {
        creationTime = view.getUint32(box.start + 12, false);
        modTime = view.getUint32(box.start + 16, false);
        timescale = view.getUint32(box.start + 20, false);
        duration = view.getUint32(box.start + 24, false);
      }

      if (timescale > 0 && duration > 0) {
        summary.durationSeconds = Number((duration / timescale).toFixed(2));
      }
      const cDate = formatMacTimestamp(creationTime);
      const mDate = formatMacTimestamp(modTime);
      if (cDate) {
        summary.creationDate = summary.creationDate || cDate;
        summary.detectedMetadataAtoms.push('mvhd.creation_time');
      }
      if (mDate) {
        summary.modificationDate = summary.modificationDate || mDate;
        summary.detectedMetadataAtoms.push('mvhd.modification_time');
      }
    } else if (box.type === 'udta') {
      summary.detectedMetadataAtoms.push('moov.udta');
      summary.hasDescriptiveMetadata = true;
      extractUdtaTags(bytes, box, summary);
    } else if (box.type === 'meta') {
      summary.detectedMetadataAtoms.push('moov.meta');
      summary.hasDescriptiveMetadata = true;
      extractMetaTags(bytes, box, summary);
    } else if (box.type === 'uuid') {
      const uuidHex = readUuidHex(bytes, box.start + box.headerSize);
      if (uuidHex === XMP_UUID_HEX) {
        summary.detectedMetadataAtoms.push('moov.uuid(XMP)');
        summary.hasDescriptiveMetadata = true;
      }
    } else if (box.type === 'trak') {
      inspectTrakBox(bytes, view, box, summary);
    }
  }
}

function inspectTrakBox(
  bytes: Uint8Array,
  view: DataView,
  trakBox: BoxHeader,
  summary: VideoMetadataSummary
) {
  const trakChildren = parseChildBoxes(bytes, trakBox.start + trakBox.headerSize, trakBox.end);

  let width = 0;
  let height = 0;
  let rotation = 0;
  let handlerType = '';
  let language: string | undefined;
  let trackDurationSec = summary.durationSeconds || 0;

  for (const child of trakChildren) {
    if (child.type === 'udta') {
      summary.detectedMetadataAtoms.push('trak.udta');
      summary.hasDescriptiveMetadata = true;
      extractUdtaTags(bytes, child, summary);
    } else if (child.type === 'meta') {
      summary.detectedMetadataAtoms.push('trak.meta');
      summary.hasDescriptiveMetadata = true;
      extractMetaTags(bytes, child, summary);
    } else if (child.type === 'tkhd' && child.size >= 84) {
      const version = bytes[child.start + 8];
      const matrixOffset = version === 1 ? child.start + 52 : child.start + 40;
      const dimOffset = version === 1 ? child.start + 88 : child.start + 76;

      if (dimOffset + 8 <= child.end) {
        width = Math.round(view.getUint32(dimOffset, false) / 65536);
        height = Math.round(view.getUint32(dimOffset + 4, false) / 65536);
        rotation = getRotationFromMatrix(view, matrixOffset);
      }

      const cTime =
        version === 1
          ? Number(view.getBigUint64(child.start + 12, false))
          : view.getUint32(child.start + 12, false);
      if (cTime > 0 && !summary.detectedMetadataAtoms.includes('tkhd.creation_time')) {
        summary.detectedMetadataAtoms.push('tkhd.creation_time');
      }
    } else if (child.type === 'mdia') {
      const mdiaChildren = parseChildBoxes(bytes, child.start + child.headerSize, child.end);
      for (const mc of mdiaChildren) {
        if (mc.type === 'udta') {
          summary.detectedMetadataAtoms.push('mdia.udta');
          summary.hasDescriptiveMetadata = true;
        } else if (mc.type === 'mdhd' && mc.size >= 32) {
          const ver = bytes[mc.start + 8];
          const tsOffset = ver === 1 ? mc.start + 28 : mc.start + 20;
          const durOffset = ver === 1 ? mc.start + 32 : mc.start + 24;
          const langOffset = ver === 1 ? mc.start + 40 : mc.start + 28;
          if (langOffset + 2 <= mc.end) {
            const timescale = view.getUint32(tsOffset, false);
            const dur =
              ver === 1
                ? Number(view.getBigUint64(durOffset, false))
                : view.getUint32(durOffset, false);
            if (timescale > 0 && dur > 0) {
              trackDurationSec = dur / timescale;
            }
            language = decodeIso639(view.getUint16(langOffset, false));
          }
        } else if (mc.type === 'hdlr' && mc.size >= 24) {
          handlerType = readFourCC(view, mc.start + 16);
          if (handlerType === 'tmcd' || handlerType === 'meta') {
            summary.telemetryTrackDetected = true;
          } else if (handlerType === 'sbtl' || handlerType === 'text' || handlerType === 'subp') {
            summary.subtitleTrackCount++;
          }
        } else if (mc.type === 'minf') {
          const minfChildren = parseChildBoxes(bytes, mc.start + mc.headerSize, mc.end);
          const stblBox = minfChildren.find((b) => b.type === 'stbl');
          if (stblBox) {
            inspectStblBox(bytes, view, stblBox, handlerType, {
              width,
              height,
              rotation,
              language,
              trackDurationSec
            }, summary);
          }
        }
      }
    }
  }
}

function inspectStblBox(
  bytes: Uint8Array,
  view: DataView,
  stblBox: BoxHeader,
  handlerType: string,
  trackMeta: {
    width: number;
    height: number;
    rotation: number;
    language?: string;
    trackDurationSec: number;
  },
  summary: VideoMetadataSummary
) {
  const stblChildren = parseChildBoxes(bytes, stblBox.start + stblBox.headerSize, stblBox.end);
  const stsdBox = stblChildren.find((b) => b.type === 'stsd');
  const sttsBox = stblChildren.find((b) => b.type === 'stts');
  const stszBox = stblChildren.find((b) => b.type === 'stsz');

  let sampleCount = 0;
  if (sttsBox && sttsBox.size >= 16) {
    const entryCount = view.getUint32(sttsBox.start + 12, false);
    let pos = sttsBox.start + 16;
    for (let i = 0; i < entryCount && pos + 8 <= sttsBox.end; i++) {
      sampleCount += view.getUint32(pos, false);
      pos += 8;
    }
  }

  let totalTrackBytes = 0;
  if (stszBox && stszBox.size >= 20) {
    const constantSize = view.getUint32(stszBox.start + 12, false);
    const szCount = view.getUint32(stszBox.start + 16, false);
    if (constantSize > 0) {
      totalTrackBytes = constantSize * szCount;
    } else {
      let pos = stszBox.start + 20;
      for (let i = 0; i < szCount && pos + 4 <= stszBox.end; i++) {
        totalTrackBytes += view.getUint32(pos, false);
        pos += 4;
      }
    }
  }

  if (!stsdBox || stsdBox.size < 24) return;
  const entryStart = stsdBox.start + 16;
  const codecFourCC = readFourCC(view, entryStart + 4);

  if (codecFourCC === 'gpmd' || codecFourCC === 'camm') {
    summary.telemetryTrackDetected = true;
  }

  if (handlerType === 'vide') {
    let w = trackMeta.width;
    let h = trackMeta.height;
    if (entryStart + 36 <= stsdBox.end) {
      const codedW = view.getUint16(entryStart + 32, false);
      const codedH = view.getUint16(entryStart + 34, false);
      if (codedW > 0 && codedH > 0 && (w === 0 || h === 0)) {
        w = codedW;
        h = codedH;
      }
    }

    let colourInfo: string | undefined;
    // Scan visual sample entry child boxes for 'colr'
    if (entryStart + 86 < stsdBox.end) {
      const entryEnd = Math.min(stsdBox.end, entryStart + view.getUint32(entryStart, false));
      const subBoxes = parseChildBoxes(bytes, entryStart + 86, entryEnd);
      const colr = subBoxes.find((b) => b.type === 'colr');
      if (colr && colr.size >= 16) {
        const colType = readFourCC(view, colr.start + 8);
        if (colType === 'nclx' || colType === 'nclc') {
          const primaries = view.getUint16(colr.start + 12, false);
          colourInfo = primaries === 1 ? 'BT.709' : primaries === 9 ? 'BT.2020 (HDR)' : `nclx (${primaries})`;
        } else {
          colourInfo = colType;
        }
      }
    }

    const fps =
      trackMeta.trackDurationSec > 0 && sampleCount > 0
        ? Number((sampleCount / trackMeta.trackDurationSec).toFixed(2))
        : undefined;
    const bitrateKbps =
      trackMeta.trackDurationSec > 0 && totalTrackBytes > 0
        ? Math.round((totalTrackBytes * 8) / trackMeta.trackDurationSec / 1000)
        : undefined;

    const vInfo: VideoStreamInfo = {
      codec: mapVideoCodecName(codecFourCC),
      width: w || undefined,
      height: h || undefined,
      frameRate: fps,
      bitrateKbps,
      aspectRatio: computeAspectRatio(w, h),
      rotation: trackMeta.rotation,
      colourInfo
    };
    summary.videoStreams.push(vInfo);
  } else if (handlerType === 'soun') {
    let channels: number | undefined;
    let sampleRate: number | undefined;
    if (entryStart + 36 <= stsdBox.end) {
      channels = view.getUint16(entryStart + 24, false) || undefined;
      sampleRate = Math.round(view.getUint32(entryStart + 32, false) / 65536) || undefined;
    }
    const aInfo: AudioStreamInfo = {
      codec: mapAudioCodecName(codecFourCC),
      sampleRate,
      channels,
      language: trackMeta.language
    };
    summary.audioStreams.push(aInfo);
  }
}

export async function inspectIsoBmff(
  blob: Blob,
  format: VideoContainerFormat
): Promise<VideoMetadataSummary> {
  const summary: VideoMetadataSummary = {
    format,
    containerLabel: format === 'mov' ? 'Apple QuickTime (.mov)' : 'MPEG-4 Part 14 (.mp4)',
    fileSize: blob.size,
    videoStreams: [],
    audioStreams: [],
    subtitleTrackCount: 0,
    telemetryTrackDetected: false,
    hasAttachments: false,
    hasDescriptiveMetadata: false,
    rawTags: {},
    detectedMetadataAtoms: [],
    inspected: false
  };

  try {
    const topBoxes = await scanTopLevelBoxes(blob);
    if (topBoxes.length === 0) {
      summary.inspectionError = 'Invalid or truncated MP4/MOV box structure.';
      return summary;
    }

    const moovBox = topBoxes.find((b) => b.type === 'moov');
    if (!moovBox) {
      summary.inspectionError = 'Missing moov atom. Video file may be incomplete or corrupted.';
      return summary;
    }

    summary.inspected = true;

    // Inspect top-level metadata atoms (e.g., udta, meta, XMP_, uuid)
    for (const tb of topBoxes) {
      if (tb.type === 'udta' || tb.type === 'meta' || tb.type === 'XMP_' || tb.type === 'uuid') {
        const buf = await blob.slice(tb.start, tb.end).arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (tb.type === 'udta') {
          summary.detectedMetadataAtoms.push('top.udta');
          summary.hasDescriptiveMetadata = true;
          extractUdtaTags(bytes, { ...tb, start: 0, end: bytes.byteLength }, summary);
        } else if (tb.type === 'meta') {
          summary.detectedMetadataAtoms.push('top.meta');
          summary.hasDescriptiveMetadata = true;
          extractMetaTags(bytes, { ...tb, start: 0, end: bytes.byteLength }, summary);
        } else if (tb.type === 'XMP_') {
          summary.detectedMetadataAtoms.push('top.XMP_');
          summary.hasDescriptiveMetadata = true;
        } else if (tb.type === 'uuid') {
          const uuidHex = readUuidHex(bytes, tb.headerSize);
          if (uuidHex === XMP_UUID_HEX) {
            summary.detectedMetadataAtoms.push('top.uuid(XMP)');
            summary.hasDescriptiveMetadata = true;
          }
        }
      }
    }

    // Read ONLY the moov atom into memory (never mdat)
    const moovBuf = await blob.slice(moovBox.start, moovBox.end).arrayBuffer();
    inspectMoovBuffer(new Uint8Array(moovBuf), summary);

    return summary;
  } catch (err: any) {
    summary.inspectionError = err?.message || 'Failed to parse MP4/MOV container.';
    return summary;
  }
}

/**
 * Rebuilds a container box inside moov cleanly.
 * If replaceWithFree is true, metadata boxes are replaced in-place with zero-filled 'free' boxes
 * of identical byte size so all stco/co64/sidx/moof offsets remain invariant.
 */
function transformMoovNode(
  bytes: Uint8Array,
  start: number,
  end: number,
  replaceWithFree: boolean
): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = readFourCC(view, start + 4);
  const size32 = view.getUint32(start, false);
  const headerSize = size32 === 1 ? 16 : 8;

  // Check if this box itself should be stripped
  const isUuidXmp =
    type === 'uuid' &&
    start + headerSize + 16 <= end &&
    readUuidHex(bytes, start + headerSize) === XMP_UUID_HEX;

  if (type === 'udta' || type === 'meta' || type === 'XMP_' || isUuidXmp) {
    if (!replaceWithFree) {
      return new Uint8Array(0);
    }
    const freeBox = new Uint8Array(end - start); // already zeroed!
    const fv = new DataView(freeBox.buffer);
    fv.setUint32(0, freeBox.byteLength, false);
    freeBox[4] = 0x66; // 'f'
    freeBox[5] = 0x72; // 'r'
    freeBox[6] = 0x65; // 'e'
    freeBox[7] = 0x65; // 'e'
    return freeBox;
  }

  // Zero out creation_time & modification_time in mvhd, tkhd, mdhd while preserving duration/matrix/language
  if (type === 'mvhd' || type === 'tkhd' || type === 'mdhd') {
    const copy = bytes.slice(start, end);
    const cv = new DataView(copy.buffer);
    const version = copy[8];
    if (version === 1 && copy.byteLength >= 28) {
      cv.setBigUint64(12, 0n, false);
      cv.setBigUint64(20, 0n, false);
    } else if (copy.byteLength >= 20) {
      cv.setUint32(12, 0, false);
      cv.setUint32(16, 0, false);
    }
    return copy;
  }

  // Recurse into container boxes
  if (CONTAINER_BOX_TYPES.has(type)) {
    const children = parseChildBoxes(bytes, start + headerSize, end);
    const rebuiltChildren = children.map((c) =>
      transformMoovNode(bytes, c.start, c.end, replaceWithFree)
    );
    const payloadLen = rebuiltChildren.reduce((acc, ch) => acc + ch.byteLength, 0);
    const newTotalSize = 8 + payloadLen;
    const out = new Uint8Array(newTotalSize);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, newTotalSize, false);
    out.set(bytes.subarray(start + 4, start + 8), 4);
    let pos = 8;
    for (const ch of rebuiltChildren) {
      if (ch.byteLength > 0) {
        out.set(ch, pos);
        pos += ch.byteLength;
      }
    }
    return out;
  }

  // Leaf box: copy verbatim
  return bytes.slice(start, end);
}

/**
 * Adjusts all stco (32-bit) and co64 (64-bit) chunk offset entries inside a rebuilt moov buffer
 * when boxes before mdat changed byte length.
 */
function adjustChunkOffsetsInMoov(moovBytes: Uint8Array, delta: number) {
  if (delta === 0) return;
  const view = new DataView(moovBytes.buffer, moovBytes.byteOffset, moovBytes.byteLength);

  function walk(start: number, end: number) {
    const boxes = parseChildBoxes(moovBytes, start, end);
    for (const b of boxes) {
      if (b.type === 'stco' && b.size >= 16) {
        const count = view.getUint32(b.start + 12, false);
        let pos = b.start + 16;
        for (let i = 0; i < count && pos + 4 <= b.end; i++) {
          const orig = view.getUint32(pos, false);
          view.setUint32(pos, Math.max(0, orig + delta), false);
          pos += 4;
        }
      } else if (b.type === 'co64' && b.size >= 16) {
        const count = view.getUint32(b.start + 12, false);
        let pos = b.start + 16;
        for (let i = 0; i < count && pos + 8 <= b.end; i++) {
          const orig = view.getBigUint64(pos, false);
          const updated = orig + BigInt(delta);
          view.setBigUint64(pos, updated >= 0n ? updated : 0n, false);
          pos += 8;
        }
      } else if (CONTAINER_BOX_TYPES.has(b.type)) {
        walk(b.start + b.headerSize, b.end);
      }
    }
  }

  walk(8, moovBytes.byteLength);
}

/**
 * Performs lossless streaming container metadata stripping on MP4 and MOV videos.
 * Media streams (mdat) are sliced directly via Blob.slice() with zero RAM duplication or re-encoding.
 */
export async function stripIsoBmffLossless(
  blob: Blob,
  format: VideoContainerFormat
): Promise<Blob> {
  const topBoxes = await scanTopLevelBoxes(blob);
  const moovBox = topBoxes.find((b) => b.type === 'moov');
  const mdatBox = topBoxes.find((b) => b.type === 'mdat');

  if (!moovBox) {
    throw new Error('Cannot strip MP4/MOV: missing moov container box.');
  }

  const isFragmented = topBoxes.some((b) => b.type === 'moof' || b.type === 'sidx');
  const moovBeforeMdat = mdatBox ? moovBox.start < mdatBox.start : true;

  // Read ONLY moov box
  const moovBuf = await blob.slice(moovBox.start, moovBox.end).arrayBuffer();
  const moovBytes = new Uint8Array(moovBuf);

  // Use zeroed 'free' replacement for fragmented files; full box removal + offset adjustment for standard MP4/MOV
  const replaceWithFree = isFragmented;
  const cleanedMoov = transformMoovNode(moovBytes, 0, moovBytes.byteLength, replaceWithFree);

  // Calculate pre-mdat byte shift if standard non-fragmented file with moov before mdat
  let preMdatDelta = 0;
  if (!isFragmented && moovBeforeMdat) {
    preMdatDelta = cleanedMoov.byteLength - moovBox.size;
    for (const tb of topBoxes) {
      if (mdatBox && tb.start >= mdatBox.start) break;
      if (STRIP_BOX_TYPES.has(tb.type) || tb.type === 'uuid') {
        if (tb.type === 'uuid') {
          const uuidBuf = await blob.slice(tb.start + tb.headerSize, tb.start + tb.headerSize + 16).arrayBuffer();
          if (readUuidHex(new Uint8Array(uuidBuf), 0) === XMP_UUID_HEX) {
            preMdatDelta -= tb.size;
          }
        } else if (tb.type === 'udta' || tb.type === 'meta' || tb.type === 'XMP_') {
          preMdatDelta -= tb.size;
        }
      }
    }
    if (preMdatDelta !== 0) {
      adjustChunkOffsetsInMoov(cleanedMoov, preMdatDelta);
    }
  }

  // Assemble Blob parts cleanly using zero-copy Blob slices for mdat
  const blobParts: BlobPart[] = [];
  for (const tb of topBoxes) {
    if (tb.type === 'moov') {
      blobParts.push(cleanedMoov as BlobPart);
      continue;
    }

    if (tb.type === 'udta' || tb.type === 'meta' || tb.type === 'XMP_') {
      if (isFragmented && mdatBox && tb.start < mdatBox.start) {
        // Keep offset invariant with zeroed free box
        const freeBox = new Uint8Array(tb.size);
        new DataView(freeBox.buffer).setUint32(0, tb.size, false);
        freeBox.set([0x66, 0x72, 0x65, 0x65], 4);
        blobParts.push(freeBox as BlobPart);
      }
      // Otherwise drop completely!
      continue;
    }

    if (tb.type === 'uuid') {
      const uuidBuf = await blob.slice(tb.start + tb.headerSize, tb.start + tb.headerSize + 16).arrayBuffer();
      if (readUuidHex(new Uint8Array(uuidBuf), 0) === XMP_UUID_HEX) {
        if (isFragmented && mdatBox && tb.start < mdatBox.start) {
          const freeBox = new Uint8Array(tb.size);
          new DataView(freeBox.buffer).setUint32(0, tb.size, false);
          freeBox.set([0x66, 0x72, 0x65, 0x65], 4);
          blobParts.push(freeBox as BlobPart);
        }
        continue;
      }
    }

    // Pass mdat, ftyp, free, moof, etc. directly via Blob.slice without loading into RAM
    blobParts.push(blob.slice(tb.start, tb.end));
  }

  const mimeType = format === 'mov' ? 'video/quicktime' : 'video/mp4';
  return new Blob(blobParts, { type: mimeType });
}
