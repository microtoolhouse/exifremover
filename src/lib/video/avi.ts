import type {
  AudioStreamInfo,
  VideoMetadataSummary,
  VideoStreamInfo
} from './types.ts';
import { computeAspectRatio } from './format-detect.ts';

interface RiffChunk {
  id: string;
  listType?: string;
  start: number;
  size: number;
  paddedEnd: number;
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return (
    String.fromCharCode(bytes[offset]) +
    String.fromCharCode(bytes[offset + 1]) +
    String.fromCharCode(bytes[offset + 2]) +
    String.fromCharCode(bytes[offset + 3])
  );
}

function readText(bytes: Uint8Array, start: number, end: number): string {
  return new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(start, end))
    .replace(/\0/g, '')
    .trim();
}

function parseBufferChunks(bytes: Uint8Array, start: number, end: number): RiffChunk[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: RiffChunk[] = [];
  let offset = start;

  while (offset + 8 <= end) {
    const id = readFourCC(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const paddedSize = size + (size % 2);
    const paddedEnd = Math.min(end, offset + 8 + paddedSize);

    let listType: string | undefined;
    if ((id === 'LIST' || id === 'RIFF') && offset + 12 <= end) {
      listType = readFourCC(bytes, offset + 8);
    }

    chunks.push({ id, listType, start: offset, size, paddedEnd });
    if (paddedEnd <= offset + 8) break;
    offset = paddedEnd;
  }

  return chunks;
}

async function scanTopLevelAviChunks(blob: Blob): Promise<RiffChunk[]> {
  const chunks: RiffChunk[] = [];
  let offset = 12; // skip 'RIFF' + size + 'AVI '
  const total = blob.size;

  while (offset + 8 <= total) {
    const hdrBuf = await blob.slice(offset, Math.min(offset + 12, total)).arrayBuffer();
    const hdr = new Uint8Array(hdrBuf);
    const view = new DataView(hdrBuf);
    const id = readFourCC(hdr, 0);
    const size = view.getUint32(4, true);
    const paddedSize = size + (size % 2);
    const paddedEnd = Math.min(total, offset + 8 + paddedSize);

    let listType: string | undefined;
    if ((id === 'LIST' || id === 'RIFF') && hdr.byteLength >= 12) {
      listType = readFourCC(hdr, 8);
    }

    chunks.push({ id, listType, start: offset, size, paddedEnd });
    if (paddedEnd <= offset + 8) break;
    offset = paddedEnd;
  }

  return chunks;
}

function mapAviAudioTag(tag: number): string {
  const map: Record<number, string> = {
    0x0001: 'PCM',
    0x0055: 'MP3',
    0x2000: 'AC-3',
    0x00ff: 'AAC',
    0x0161: 'WMA v2'
  };
  return map[tag] || `Audio Tag 0x${tag.toString(16)}`;
}

function parseHdrl(bytes: Uint8Array, summary: VideoMetadataSummary) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const children = parseBufferChunks(bytes, 12, bytes.byteLength);

  let avihFps: number | undefined;
  let avihWidth: number | undefined;
  let avihHeight: number | undefined;

  const avih = children.find((c) => c.id === 'avih');
  if (avih && avih.size >= 40) {
    const base = avih.start + 8;
    const microSecPerFrame = view.getUint32(base, true);
    const totalFrames = view.getUint32(base + 16, true);
    avihWidth = view.getUint32(base + 32, true);
    avihHeight = view.getUint32(base + 36, true);

    if (microSecPerFrame > 0) {
      avihFps = Number((1000000 / microSecPerFrame).toFixed(2));
      if (totalFrames > 0) {
        summary.durationSeconds = Number(((totalFrames * microSecPerFrame) / 1000000).toFixed(2));
      }
    }
  }

  const strlLists = children.filter((c) => c.id === 'LIST' && c.listType === 'strl');
  for (const strl of strlLists) {
    const sub = parseBufferChunks(bytes, strl.start + 12, strl.paddedEnd);
    const strh = sub.find((c) => c.id === 'strh');
    const strf = sub.find((c) => c.id === 'strf');

    if (!strh || strh.size < 32) continue;
    const fccType = readFourCC(bytes, strh.start + 8);
    const fccHandler = readFourCC(bytes, strh.start + 12);
    const scale = view.getUint32(strh.start + 28, true);
    const rate = view.getUint32(strh.start + 32, true);
    const streamFps = scale > 0 && rate > 0 ? Number((rate / scale).toFixed(2)) : avihFps;

    if (fccType === 'vids') {
      let w = avihWidth;
      let h = avihHeight;
      let codec = fccHandler;
      if (strf && strf.size >= 20) {
        w = view.getInt32(strf.start + 12, true) || w;
        h = Math.abs(view.getInt32(strf.start + 16, true)) || h;
        const comp = readFourCC(bytes, strf.start + 24);
        if (comp && comp !== '\0\0\0\0') codec = comp;
      }
      const vStream: VideoStreamInfo = {
        codec,
        width: w,
        height: h,
        frameRate: streamFps,
        aspectRatio: computeAspectRatio(w, h),
        rotation: 0
      };
      summary.videoStreams.push(vStream);
    } else if (fccType === 'auds' && strf && strf.size >= 16) {
      const formatTag = view.getUint16(strf.start + 8, true);
      const channels = view.getUint16(strf.start + 10, true);
      const sampleRate = view.getUint32(strf.start + 12, true);
      const aStream: AudioStreamInfo = {
        codec: mapAviAudioTag(formatTag),
        sampleRate,
        channels
      };
      summary.audioStreams.push(aStream);
    }
  }
}

function parseInfoList(bytes: Uint8Array, summary: VideoMetadataSummary) {
  const entries = parseBufferChunks(bytes, 12, bytes.byteLength);
  for (const e of entries) {
    const val = readText(bytes, e.start + 8, Math.min(bytes.byteLength, e.start + 8 + e.size));
    if (!val) continue;
    summary.rawTags[e.id] = val;
    summary.hasDescriptiveMetadata = true;

    if (e.id === 'INAM') summary.title = summary.title || val;
    else if (e.id === 'ISFT') summary.software = summary.software || val;
    else if (e.id === 'ICRD') summary.creationDate = summary.creationDate || val;
    else if (e.id === 'ICMT') summary.comment = summary.comment || val;
    else if (e.id === 'ICOP') summary.copyright = summary.copyright || val;
    else if (e.id === 'ISBJ') summary.description = summary.description || val;
  }
}

export async function inspectAvi(blob: Blob): Promise<VideoMetadataSummary> {
  const summary: VideoMetadataSummary = {
    format: 'avi',
    containerLabel: 'Audio Video Interleave (.avi)',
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
    const topChunks = await scanTopLevelAviChunks(blob);
    if (topChunks.length === 0) {
      summary.inspectionError = 'Invalid or truncated RIFF AVI structure.';
      return summary;
    }
    summary.inspected = true;

    for (const ch of topChunks) {
      if (ch.id === 'LIST' && ch.listType === 'hdrl') {
        const buf = await blob.slice(ch.start, ch.paddedEnd).arrayBuffer();
        parseHdrl(new Uint8Array(buf), summary);
      } else if (ch.id === 'LIST' && ch.listType === 'INFO') {
        summary.detectedMetadataAtoms.push('LIST.INFO');
        const buf = await blob.slice(ch.start, ch.paddedEnd).arrayBuffer();
        parseInfoList(new Uint8Array(buf), summary);
      } else if (ch.id === 'IDIT') {
        summary.detectedMetadataAtoms.push('IDIT');
        summary.hasDescriptiveMetadata = true;
        const buf = await blob.slice(ch.start, ch.paddedEnd).arrayBuffer();
        const val = readText(new Uint8Array(buf), 8, buf.byteLength);
        if (val) {
          summary.creationDate = summary.creationDate || val;
          summary.rawTags['IDIT'] = val;
        }
      } else if (ch.id === 'XMP ' || (ch.id === 'LIST' && (ch.listType === 'exif' || ch.listType === 'EXIF'))) {
        summary.detectedMetadataAtoms.push(ch.listType ? `LIST.${ch.listType}` : ch.id);
        summary.hasDescriptiveMetadata = true;
      }
    }

    return summary;
  } catch (err: any) {
    summary.inspectionError = err?.message || 'Failed to parse AVI container.';
    return summary;
  }
}

/**
 * Replaces metadata chunks (LIST INFO, IDIT, XMP , LIST exif) with zero-filled JUNK chunks
 * of exact byte length so idx1 offsets and LIST movi streams remain 100% preserved.
 */
export async function stripAviLossless(blob: Blob): Promise<Blob> {
  const topChunks = await scanTopLevelAviChunks(blob);
  const parts: BlobPart[] = [];

  // Copy 12-byte RIFF AVI header
  parts.push(blob.slice(0, 12));

  let cursor = 12;
  for (const ch of topChunks) {
    if (ch.start > cursor) {
      parts.push(blob.slice(cursor, ch.start));
    }

    const isMetadataChunk =
      (ch.id === 'LIST' && (ch.listType === 'INFO' || ch.listType === 'exif' || ch.listType === 'EXIF')) ||
      ch.id === 'IDIT' ||
      ch.id === 'XMP ';

    if (isMetadataChunk) {
      const totalSpan = ch.paddedEnd - ch.start;
      const junk = new Uint8Array(totalSpan); // all zeros
      junk.set([0x4a, 0x55, 0x4e, 0x4b], 0); // 'JUNK'
      new DataView(junk.buffer).setUint32(4, totalSpan - 8, true);
      parts.push(junk as BlobPart);
    } else {
      parts.push(blob.slice(ch.start, ch.paddedEnd));
    }

    cursor = ch.paddedEnd;
  }

  if (cursor < blob.size) {
    parts.push(blob.slice(cursor, blob.size));
  }

  return new Blob(parts, { type: 'video/x-msvideo' });
}
