import type {
  AudioStreamInfo,
  VideoContainerFormat,
  VideoMetadataSummary,
  VideoStreamInfo
} from './types.ts';
import { computeAspectRatio } from './format-detect.ts';

// EBML Top-Level & Segment Element IDs
const ID_EBML = 0x1a45dfa3;
const ID_SEGMENT = 0x18538067;
const ID_SEEK_HEAD = 0x114d9b74;
const ID_INFO = 0x1549a966;
const ID_TRACKS = 0x1654ae6b;
const ID_CHAPTERS = 0x1043a770;
const ID_CLUSTER = 0x1f43b675;
const ID_CUES = 0x1c53bb6b;
const ID_ATTACHMENTS = 0x1941a469;
const ID_TAGS = 0x1254c367;
const ID_VOID = 0xec;

// Info child IDs
const ID_TIMECODE_SCALE = 0x2ad7b1;
const ID_DURATION = 0x4489;
const ID_DATE_UTC = 0x4461;
const ID_TITLE = 0x7ba9;
const ID_MUXING_APP = 0x4d80;
const ID_WRITING_APP = 0x5741;

// TrackEntry child IDs
const ID_TRACK_ENTRY = 0xae;
const ID_TRACK_TYPE = 0x83;
const ID_DEFAULT_DURATION = 0x23e383;
const ID_TRACK_NAME = 0x536e;
const ID_CODEC_ID = 0x86;
const ID_LANGUAGE = 0x22b59c;
const ID_LANGUAGE_BCP47 = 0x22b59d;
const ID_VIDEO = 0xe0;
const ID_AUDIO = 0xe1;

// Video sub-IDs
const ID_PIXEL_WIDTH = 0xb0;
const ID_PIXEL_HEIGHT = 0xba;
const ID_COLOUR = 0x55b0;

// Audio sub-IDs
const ID_SAMPLING_FREQ = 0xb5;
const ID_CHANNELS = 0x9f;

// Tags sub-IDs
const ID_TAG = 0x7373;
const ID_SIMPLE_TAG = 0x67c8;
const ID_TAG_NAME = 0x45a3;
const ID_TAG_STRING = 0x4487;

interface EbmlElement {
  id: number;
  start: number;
  headerSize: number;
  dataSize: number;
  end: number;
  unknownSize: boolean;
}

function readVintId(bytes: Uint8Array, offset: number): { id: number; length: number } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 4 && (first & mask) === 0) {
    mask >>= 1;
    length++;
  }
  if (length > 4 || offset + length > bytes.length) return null;

  let id = 0;
  for (let i = 0; i < length; i++) {
    id = id * 256 + bytes[offset + i];
  }
  return { id, length };
}

function readVintSize(
  bytes: Uint8Array,
  offset: number
): { value: number; length: number; unknown: boolean } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length++;
  }
  if (length > 8 || offset + length > bytes.length) return null;

  let val = first & (mask - 1);
  let allOnes = val === mask - 1;
  for (let i = 1; i < length; i++) {
    const b = bytes[offset + i];
    if (b !== 0xff) allOnes = false;
    val = val * 256 + b;
  }

  return { value: val, length, unknown: allOnes };
}

function parseEbmlChildren(bytes: Uint8Array, start: number, end: number): EbmlElement[] {
  const elements: EbmlElement[] = [];
  let offset = start;

  while (offset < end) {
    const idInfo = readVintId(bytes, offset);
    if (!idInfo) break;
    const sizeInfo = readVintSize(bytes, offset + idInfo.length);
    if (!sizeInfo) break;

    const headerSize = idInfo.length + sizeInfo.length;
    const dataSize = sizeInfo.unknown ? end - (offset + headerSize) : sizeInfo.value;
    const elemEnd = Math.min(end, offset + headerSize + dataSize);

    elements.push({
      id: idInfo.id,
      start: offset,
      headerSize,
      dataSize,
      end: elemEnd,
      unknownSize: sizeInfo.unknown
    });

    if (elemEnd <= offset) break;
    offset = elemEnd;
  }

  return elements;
}

function readUint(bytes: Uint8Array, start: number, len: number): number {
  let val = 0;
  for (let i = 0; i < len && start + i < bytes.length; i++) {
    val = val * 256 + bytes[start + i];
  }
  return val;
}

function readFloat(bytes: Uint8Array, start: number, len: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, len);
  if (len === 4) return view.getFloat32(0, false);
  if (len === 8) return view.getFloat64(0, false);
  return 0;
}

function readUtf8(bytes: Uint8Array, start: number, end: number): string {
  return new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(start, end))
    .replace(/\0/g, '')
    .trim();
}

function formatEbmlDateUtc(bytes: Uint8Array, start: number, len: number): string | undefined {
  if (len !== 8) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, 8);
  const nano = view.getBigInt64(0, false);
  // 2001-01-01T00:00:00Z in Unix ms = 978307200000
  const unixMs = 978307200000 + Number(nano / 1000000n);
  const d = new Date(unixMs);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
}

function mapMatroskaCodec(codecId: string): string {
  const map: Record<string, string> = {
    V_VP8: 'VP8 (V_VP8)',
    V_VP9: 'VP9 (V_VP9)',
    V_AV1: 'AV1 (V_AV1)',
    'V_MPEG4/ISO/AVC': 'H.264 / AVC',
    'V_MPEGH/ISO/HEVC': 'H.265 / HEVC',
    A_OPUS: 'Opus',
    A_VORBIS: 'Vorbis',
    A_AAC: 'AAC',
    'A_AAC/MPEG4/LC': 'AAC-LC',
    A_AC3: 'Dolby AC-3',
    A_EAC3: 'Dolby E-AC-3',
    A_FLAC: 'FLAC',
    'A_PCM/INT/LIT': 'PCM'
  };
  return map[codecId] || codecId;
}

function createEbmlVoid(totalBytes: number): Uint8Array {
  if (totalBytes <= 0) return new Uint8Array(0);
  if (totalBytes === 1) {
    // 1-byte Void cannot exist cleanly; caller avoids 1-byte gap
    return new Uint8Array([0xec]);
  }
  const out = new Uint8Array(totalBytes);
  out[0] = ID_VOID;

  if (totalBytes - 2 <= 126) {
    out[1] = 0x80 | (totalBytes - 2);
  } else if (totalBytes - 3 <= 16382) {
    const sz = totalBytes - 3;
    out[1] = 0x40 | ((sz >> 8) & 0x3f);
    out[2] = sz & 0xff;
  } else {
    const sz = totalBytes - 5;
    out[1] = 0x10 | ((sz >> 24) & 0x0f);
    out[2] = (sz >> 16) & 0xff;
    out[3] = (sz >> 8) & 0xff;
    out[4] = sz & 0xff;
  }
  return out;
}

async function scanSegmentTopLevel(blob: Blob): Promise<{
  segmentStart: number;
  segmentHeaderSize: number;
  segmentEnd: number;
  elements: EbmlElement[];
} | null> {
  const headBuf = await blob.slice(0, Math.min(4096, blob.size)).arrayBuffer();
  const headBytes = new Uint8Array(headBuf);
  const rootElems = parseEbmlChildren(headBytes, 0, headBytes.byteLength);
  const ebmlElem = rootElems.find((e) => e.id === ID_EBML);
  if (!ebmlElem) return null;

  // Locate Segment right after EBML header
  let segOffset = ebmlElem.end;
  if (segOffset + 16 > blob.size) return null;

  const segHdrBuf = await blob.slice(segOffset, Math.min(segOffset + 16, blob.size)).arrayBuffer();
  const segHdrBytes = new Uint8Array(segHdrBuf);
  const segId = readVintId(segHdrBytes, 0);
  if (!segId || segId.id !== ID_SEGMENT) return null;
  const segSize = readVintSize(segHdrBytes, segId.length);
  if (!segSize) return null;

  const segmentHeaderSize = segId.length + segSize.length;
  const segmentStart = segOffset;
  const segmentEnd = segSize.unknown
    ? blob.size
    : Math.min(blob.size, segmentStart + segmentHeaderSize + segSize.value);

  const elements: EbmlElement[] = [];
  let pos = segmentStart + segmentHeaderSize;

  while (pos < segmentEnd) {
    const hdrSlice = await blob.slice(pos, Math.min(pos + 16, segmentEnd)).arrayBuffer();
    const hdr = new Uint8Array(hdrSlice);
    const idInfo = readVintId(hdr, 0);
    if (!idInfo) break;
    const sizeInfo = readVintSize(hdr, idInfo.length);
    if (!sizeInfo) break;

    const headerSize = idInfo.length + sizeInfo.length;
    const dataSize = sizeInfo.unknown ? segmentEnd - (pos + headerSize) : sizeInfo.value;
    const end = Math.min(segmentEnd, pos + headerSize + dataSize);

    elements.push({
      id: idInfo.id,
      start: pos,
      headerSize,
      dataSize,
      end,
      unknownSize: sizeInfo.unknown
    });

    if (end <= pos) break;
    pos = end;
  }

  return { segmentStart, segmentHeaderSize, segmentEnd, elements };
}

export async function inspectEbml(
  blob: Blob,
  format: VideoContainerFormat
): Promise<VideoMetadataSummary> {
  const summary: VideoMetadataSummary = {
    format,
    containerLabel: format === 'webm' ? 'WebM (.webm)' : 'Matroska (.mkv)',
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
    const scan = await scanSegmentTopLevel(blob);
    if (!scan) {
      summary.inspectionError = 'Invalid or corrupted MKV/WebM EBML Segment structure.';
      return summary;
    }

    summary.inspected = true;

    // 1. Inspect Info
    const infoElem = scan.elements.find((e) => e.id === ID_INFO);
    let timecodeScale = 1000000;
    let rawDuration = 0;

    if (infoElem) {
      const infoBuf = await blob.slice(infoElem.start, infoElem.end).arrayBuffer();
      const infoBytes = new Uint8Array(infoBuf);
      const children = parseEbmlChildren(infoBytes, infoElem.headerSize, infoBytes.byteLength);

      for (const ch of children) {
        if (ch.id === ID_TIMECODE_SCALE) {
          timecodeScale = readUint(infoBytes, ch.start + ch.headerSize, ch.dataSize) || 1000000;
        } else if (ch.id === ID_DURATION) {
          rawDuration = readFloat(infoBytes, ch.start + ch.headerSize, ch.dataSize);
        } else if (ch.id === ID_TITLE) {
          const val = readUtf8(infoBytes, ch.start + ch.headerSize, ch.end);
          if (val) {
            summary.title = val;
            summary.rawTags['Title'] = val;
            summary.hasDescriptiveMetadata = true;
            summary.detectedMetadataAtoms.push('Info.Title');
          }
        } else if (ch.id === ID_MUXING_APP) {
          const val = readUtf8(infoBytes, ch.start + ch.headerSize, ch.end);
          if (val) {
            summary.software = val;
            summary.rawTags['MuxingApp'] = val;
            summary.hasDescriptiveMetadata = true;
            summary.detectedMetadataAtoms.push('Info.MuxingApp');
          }
        } else if (ch.id === ID_WRITING_APP) {
          const val = readUtf8(infoBytes, ch.start + ch.headerSize, ch.end);
          if (val) {
            summary.encoder = val;
            summary.rawTags['WritingApp'] = val;
            summary.hasDescriptiveMetadata = true;
            summary.detectedMetadataAtoms.push('Info.WritingApp');
          }
        } else if (ch.id === ID_DATE_UTC) {
          const dt = formatEbmlDateUtc(infoBytes, ch.start + ch.headerSize, ch.dataSize);
          if (dt) {
            summary.creationDate = dt;
            summary.hasDescriptiveMetadata = true;
            summary.detectedMetadataAtoms.push('Info.DateUTC');
          }
        }
      }

      if (rawDuration > 0) {
        summary.durationSeconds = Number(((rawDuration * timecodeScale) / 1e9).toFixed(2));
      }
    }

    // 2. Inspect Tracks
    const tracksElem = scan.elements.find((e) => e.id === ID_TRACKS);
    if (tracksElem) {
      const tracksBuf = await blob.slice(tracksElem.start, tracksElem.end).arrayBuffer();
      const tBytes = new Uint8Array(tracksBuf);
      const trackEntries = parseEbmlChildren(tBytes, tracksElem.headerSize, tBytes.byteLength).filter(
        (e) => e.id === ID_TRACK_ENTRY
      );

      for (const te of trackEntries) {
        const fields = parseEbmlChildren(tBytes, te.start + te.headerSize, te.end);
        let trackType = 0;
        let codecId = '';
        let language: string | undefined;
        let trackName: string | undefined;
        let defaultDur = 0;
        let width: number | undefined;
        let height: number | undefined;
        let hasColour = false;
        let sampleRate: number | undefined;
        let channels: number | undefined;

        for (const f of fields) {
          if (f.id === ID_TRACK_TYPE) {
            trackType = readUint(tBytes, f.start + f.headerSize, f.dataSize);
          } else if (f.id === ID_CODEC_ID) {
            codecId = readUtf8(tBytes, f.start + f.headerSize, f.end);
          } else if (f.id === ID_LANGUAGE || f.id === ID_LANGUAGE_BCP47) {
            const lang = readUtf8(tBytes, f.start + f.headerSize, f.end);
            if (lang && lang !== 'und') language = lang;
          } else if (f.id === ID_TRACK_NAME) {
            trackName = readUtf8(tBytes, f.start + f.headerSize, f.end);
            if (trackName) {
              summary.hasDescriptiveMetadata = true;
              summary.detectedMetadataAtoms.push('TrackEntry.Name');
              summary.rawTags['TrackName'] = trackName;
            }
          } else if (f.id === ID_DEFAULT_DURATION) {
            defaultDur = readUint(tBytes, f.start + f.headerSize, f.dataSize);
          } else if (f.id === ID_VIDEO) {
            const vFields = parseEbmlChildren(tBytes, f.start + f.headerSize, f.end);
            for (const vf of vFields) {
              if (vf.id === ID_PIXEL_WIDTH) {
                width = readUint(tBytes, vf.start + vf.headerSize, vf.dataSize);
              } else if (vf.id === ID_PIXEL_HEIGHT) {
                height = readUint(tBytes, vf.start + vf.headerSize, vf.dataSize);
              } else if (vf.id === ID_COLOUR) {
                hasColour = true;
              }
            }
          } else if (f.id === ID_AUDIO) {
            const aFields = parseEbmlChildren(tBytes, f.start + f.headerSize, f.end);
            for (const af of aFields) {
              if (af.id === ID_SAMPLING_FREQ) {
                sampleRate = Math.round(readFloat(tBytes, af.start + af.headerSize, af.dataSize));
              } else if (af.id === ID_CHANNELS) {
                channels = readUint(tBytes, af.start + af.headerSize, af.dataSize);
              }
            }
          }
        }

        if (trackType === 1) {
          const fps = defaultDur > 0 ? Number((1e9 / defaultDur).toFixed(2)) : undefined;
          const vStream: VideoStreamInfo = {
            codec: mapMatroskaCodec(codecId),
            width,
            height,
            frameRate: fps,
            aspectRatio: computeAspectRatio(width, height),
            rotation: 0,
            colourInfo: hasColour ? 'Matroska Colour Metadata Present' : undefined
          };
          summary.videoStreams.push(vStream);
        } else if (trackType === 2) {
          const aStream: AudioStreamInfo = {
            codec: mapMatroskaCodec(codecId),
            sampleRate,
            channels,
            language,
            trackTitle: trackName
          };
          summary.audioStreams.push(aStream);
        } else if (trackType === 17) {
          summary.subtitleTrackCount++;
        }
      }
    }

    // 3. Inspect Tags
    const tagsElems = scan.elements.filter((e) => e.id === ID_TAGS);
    for (const tagsEl of tagsElems) {
      summary.hasDescriptiveMetadata = true;
      summary.detectedMetadataAtoms.push('Segment.Tags');
      const tagsBuf = await blob.slice(tagsEl.start, tagsEl.end).arrayBuffer();
      const tagBytes = new Uint8Array(tagsBuf);
      const tagGroups = parseEbmlChildren(tagBytes, tagsEl.headerSize, tagBytes.byteLength).filter(
        (e) => e.id === ID_TAG
      );

      for (const tg of tagGroups) {
        const simpleTags = parseEbmlChildren(tagBytes, tg.start + tg.headerSize, tg.end).filter(
          (e) => e.id === ID_SIMPLE_TAG
        );
        for (const st of simpleTags) {
          const sub = parseEbmlChildren(tagBytes, st.start + st.headerSize, st.end);
          const nEl = sub.find((s) => s.id === ID_TAG_NAME);
          const vEl = sub.find((s) => s.id === ID_TAG_STRING);
          if (nEl && vEl) {
            const name = readUtf8(tagBytes, nEl.start + nEl.headerSize, nEl.end);
            const val = readUtf8(tagBytes, vEl.start + vEl.headerSize, vEl.end);
            if (name && val) {
              summary.rawTags[name] = val;
              const lk = name.toLowerCase();
              if (lk.includes('location') || lk.includes('gps')) summary.gpsLocation = val;
              else if (lk === 'title') summary.title = summary.title || val;
              else if (lk === 'description' || lk === 'synopsis') summary.description = summary.description || val;
              else if (lk === 'comment') summary.comment = summary.comment || val;
              else if (lk === 'copyright') summary.copyright = summary.copyright || val;
              else if (lk === 'encoder') summary.encoder = summary.encoder || val;
              else if (lk.includes('creation_time') || lk === 'date') summary.creationDate = summary.creationDate || val;
            }
          }
        }
      }
    }

    // 4. Attachments check
    if (scan.elements.some((e) => e.id === ID_ATTACHMENTS)) {
      summary.hasAttachments = true;
    }

    return summary;
  } catch (err: any) {
    summary.inspectionError = err?.message || 'Failed to parse MKV/WebM container.';
    return summary;
  }
}

function rebuildInfoZeroingMetadata(infoBytes: Uint8Array): Uint8Array {
  const elems = parseEbmlChildren(infoBytes, 0, infoBytes.byteLength);
  if (elems.length === 0) return infoBytes;
  const root = elems[0];
  const children = parseEbmlChildren(infoBytes, root.headerSize, infoBytes.byteLength);

  const stripIds = new Set([ID_TITLE, ID_MUXING_APP, ID_WRITING_APP, ID_DATE_UTC]);
  const copy = infoBytes.slice(0);
  const keptSlices: Uint8Array[] = [];

  for (const ch of children) {
    if (stripIds.has(ch.id)) {
      // Overwrite exact span with EBML Void? Wait: individual stripped child is >= 3 bytes; overwrite in-place!
      if (ch.end - ch.start >= 2) {
        const voidEl = createEbmlVoid(ch.end - ch.start);
        copy.set(voidEl, ch.start);
        continue;
      }
    }
    keptSlices.push(infoBytes.slice(ch.start, ch.end));
  }

  // Check if any stripped child was < 2 bytes (practically impossible for Title/App/DateUTC, but check!)
  const hasTinyStripped = children.some((c) => stripIds.has(c.id) && c.end - c.start < 2);
  if (!hasTinyStripped) {
    return copy;
  }

  // Fallback rebuild padding at end
  const payloadMax = infoBytes.byteLength - root.headerSize;
  const out = new Uint8Array(infoBytes.byteLength);
  out.set(infoBytes.subarray(0, root.headerSize), 0);
  let pos = root.headerSize;
  for (const s of keptSlices) {
    out.set(s, pos);
    pos += s.byteLength;
  }
  const rem = payloadMax - (pos - root.headerSize);
  if (rem >= 2) {
    out.set(createEbmlVoid(rem), pos);
  }
  return out;
}

function rebuildTracksStrippingTrackNames(tracksBytes: Uint8Array): Uint8Array {
  // Replace TrackEntry -> Name (0x536E) in-place with EBML Void (all track names >= 2 bytes)
  const elems = parseEbmlChildren(tracksBytes, 0, tracksBytes.byteLength);
  if (elems.length === 0) return tracksBytes;
  const root = elems[0];
  const copy = tracksBytes.slice(0);
  const trackEntries = parseEbmlChildren(tracksBytes, root.headerSize, tracksBytes.byteLength);

  for (const te of trackEntries) {
    if (te.id !== ID_TRACK_ENTRY) continue;
    const fields = parseEbmlChildren(tracksBytes, te.start + te.headerSize, te.end);
    for (const f of fields) {
      if (f.id === ID_TRACK_NAME && f.end - f.start >= 2) {
        copy.set(createEbmlVoid(f.end - f.start), f.start);
      }
    }
  }
  return copy;
}

/**
 * Performs lossless metadata stripping on MKV and WebM videos.
 * Strips Info metadata (Title, MuxingApp, WritingApp, DateUTC), Segment Tags, and Track Names
 * by replacing them with zeroed EBML Void elements so SeekHead/Cues offsets and all Cluster
 * video/audio/subtitle frames stay 100% intact.
 */
export async function stripEbmlLossless(
  blob: Blob,
  format: VideoContainerFormat
): Promise<Blob> {
  const scan = await scanSegmentTopLevel(blob);
  if (!scan) {
    throw new Error('Cannot strip MKV/WebM: invalid EBML Segment header.');
  }

  const parts: BlobPart[] = [];
  // EBML header + Segment header bytes
  parts.push(blob.slice(0, scan.segmentStart + scan.segmentHeaderSize));

  let cursor = scan.segmentStart + scan.segmentHeaderSize;

  for (const el of scan.elements) {
    if (el.start > cursor) {
      parts.push(blob.slice(cursor, el.start));
    }

    if (el.id === ID_INFO) {
      const buf = await blob.slice(el.start, el.end).arrayBuffer();
      const cleanedInfo = rebuildInfoZeroingMetadata(new Uint8Array(buf));
      parts.push(cleanedInfo as BlobPart);
    } else if (el.id === ID_TRACKS) {
      const buf = await blob.slice(el.start, el.end).arrayBuffer();
      const cleanedTracks = rebuildTracksStrippingTrackNames(new Uint8Array(buf));
      parts.push(cleanedTracks as BlobPart);
    } else if (el.id === ID_TAGS) {
      // Overwrite entire Tags element with zero-filled EBML Void (keeps SeekHead & Cues valid!)
      parts.push(createEbmlVoid(el.end - el.start) as BlobPart);
    } else {
      // Cluster, Cues, SeekHead, Chapters, Attachments passed untouched via Blob.slice
      parts.push(blob.slice(el.start, el.end));
    }

    cursor = el.end;
  }

  if (cursor < blob.size) {
    parts.push(blob.slice(cursor, blob.size));
  }

  const mimeType = format === 'webm' ? 'video/webm' : 'video/x-matroska';
  return new Blob(parts, { type: mimeType });
}
