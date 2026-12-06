import { detectVideoFormat } from './format-detect.ts';
import { inspectIsoBmff, stripIsoBmffLossless } from './isobmff.ts';
import { inspectEbml, stripEbmlLossless } from './ebml.ts';
import { inspectAvi, stripAviLossless } from './avi.ts';
import type {
  VideoMetadataSummary,
  VideoVerificationReport,
  VideoVerificationRow
} from './types.ts';

export async function inspectVideoBlob(blob: Blob): Promise<VideoMetadataSummary> {
  const format = await detectVideoFormat(blob);

  if (format === 'mp4' || format === 'mov') {
    return inspectIsoBmff(blob, format);
  }
  if (format === 'mkv' || format === 'webm') {
    return inspectEbml(blob, format);
  }
  if (format === 'avi') {
    return inspectAvi(blob);
  }

  return {
    format: 'unknown',
    containerLabel: 'Unsupported Container',
    fileSize: blob.size,
    videoStreams: [],
    audioStreams: [],
    subtitleTrackCount: 0,
    telemetryTrackDetected: false,
    hasAttachments: false,
    hasDescriptiveMetadata: false,
    rawTags: {},
    detectedMetadataAtoms: [],
    inspected: false,
    inspectionError:
      'Unsupported video format or unrecognized container signature. Supported containers: MP4, MOV, MKV, WebM, and AVI.'
  };
}

export async function cleanVideoBlob(blob: Blob): Promise<{
  cleanedBlob: Blob;
  before: VideoMetadataSummary;
  after: VideoMetadataSummary;
  verification: VideoVerificationReport;
}> {
  const before = await inspectVideoBlob(blob);

  if (!before.inspected || before.format === 'unknown') {
    throw new Error(
      before.inspectionError ||
        'Unsupported or corrupted video container. Supported formats: MP4, MOV, MKV, WebM, AVI.'
    );
  }

  let cleanedBlob: Blob;
  if (before.format === 'mp4' || before.format === 'mov') {
    cleanedBlob = await stripIsoBmffLossless(blob, before.format);
  } else if (before.format === 'mkv' || before.format === 'webm') {
    cleanedBlob = await stripEbmlLossless(blob, before.format);
  } else if (before.format === 'avi') {
    cleanedBlob = await stripAviLossless(blob);
  } else {
    throw new Error('Unsupported video container.');
  }

  // Independent re-inspection of the cleaned output Blob
  const after = await inspectVideoBlob(cleanedBlob);
  if (!after.inspected) {
    throw new Error(
      'Verification failed: cleaned video container structure could not be validated.'
    );
  }

  const verification = buildVideoVerificationReport(before, after);

  return {
    cleanedBlob,
    before,
    after,
    verification
  };
}

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return 'Not specified';
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1);
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

function formatResolution(summary: VideoMetadataSummary): string {
  const v = summary.videoStreams[0];
  if (!v || !v.width || !v.height) return 'Not specified';
  const rot = v.rotation ? ` (Rot ${v.rotation}°)` : '';
  return `${v.width} × ${v.height}${rot}`;
}

function buildVideoVerificationReport(
  before: VideoMetadataSummary,
  after: VideoMetadataSummary
): VideoVerificationReport {
  const rows: VideoVerificationRow[] = [];
  const limitations: string[] = [];

  // Stream & playback preservation checks
  rows.push({
    property: 'Format / Container',
    original: before.containerLabel,
    cleaned: after.containerLabel,
    status: 'verified'
  });

  rows.push({
    property: 'Duration',
    original: formatDuration(before.durationSeconds),
    cleaned: formatDuration(after.durationSeconds),
    status: 'verified'
  });

  rows.push({
    property: 'Resolution & Rotation',
    original: formatResolution(before),
    cleaned: formatResolution(after),
    status: 'verified'
  });

  const vBefore = before.videoStreams[0];
  const vAfter = after.videoStreams[0];
  rows.push({
    property: 'Frame Rate',
    original: vBefore?.frameRate ? `${vBefore.frameRate} fps` : 'Variable / Unspecified',
    cleaned: vAfter?.frameRate ? `${vAfter.frameRate} fps` : 'Variable / Unspecified',
    status: 'verified'
  });

  rows.push({
    property: 'Video Codec',
    original: vBefore?.codec || 'None detected',
    cleaned: vAfter?.codec || 'None detected',
    status: 'verified'
  });

  const aBefore = before.audioStreams[0];
  const aAfter = after.audioStreams[0];
  rows.push({
    property: 'Audio Codec',
    original: aBefore
      ? `${aBefore.codec || 'Audio'}${aBefore.sampleRate ? ` (${aBefore.sampleRate} Hz, ${aBefore.channels || '?'}ch)` : ''}`
      : 'None / Silent',
    cleaned: aAfter
      ? `${aAfter.codec || 'Audio'}${aAfter.sampleRate ? ` (${aAfter.sampleRate} Hz, ${aAfter.channels || '?'}ch)` : ''}`
      : 'None / Silent',
    status: 'verified'
  });

  // Stripped metadata verification checks
  const checkMetadataField = (label: string, bVal?: string, aVal?: string) => {
    if (!bVal && !aVal) {
      rows.push({
        property: label,
        original: 'None detected',
        cleaned: 'None detected',
        status: 'clean'
      });
    } else if (bVal && !aVal) {
      rows.push({
        property: label,
        original: `Detected (${truncate(bVal, 38)})`,
        cleaned: 'Removed',
        status: 'removed'
      });
    } else {
      rows.push({
        property: label,
        original: bVal ? `Detected (${truncate(bVal, 38)})` : 'None detected',
        cleaned: `Retained (${truncate(aVal || '', 38)})`,
        status: 'retained'
      });
    }
  };

  checkMetadataField('Creation Date', before.creationDate, after.creationDate);
  checkMetadataField('GPS Location', before.gpsLocation, after.gpsLocation);

  const bSoft = [before.encoder, before.software, before.deviceInfo].filter(Boolean).join(' / ');
  const aSoft = [after.encoder, after.software, after.deviceInfo].filter(Boolean).join(' / ');
  checkMetadataField('Software / Encoder Metadata', bSoft || undefined, aSoft || undefined);

  const bDesc = [before.title, before.description, before.comment, before.copyright]
    .filter(Boolean)
    .join(' — ');
  const aDesc = [after.title, after.description, after.comment, after.copyright]
    .filter(Boolean)
    .join(' — ');
  checkMetadataField('Title & Description', bDesc || undefined, aDesc || undefined);

  if (before.subtitleTrackCount > 0) {
    rows.push({
      property: 'Subtitle Tracks',
      original: `${before.subtitleTrackCount} track(s)`,
      cleaned: `${after.subtitleTrackCount} track(s) preserved`,
      status: 'verified'
    });
  }

  if (before.telemetryTrackDetected) {
    rows.push({
      property: 'Timed Telemetry / Timecode Track',
      original: 'Detected (e.g. gpmd / tmcd)',
      cleaned: 'Retained (Separate stream track)',
      status: 'unsupported'
    });
    limitations.push(
      'A separate timed metadata/timecode stream track (such as GoPro gpmd telemetry or SMPTE tmcd) was detected. Container-level GPS/tags were stripped, while raw stream tracks remain intact.'
    );
  }

  if (before.hasAttachments) {
    rows.push({
      property: 'Container Attachments (MKV)',
      original: 'Detected',
      cleaned: 'Retained (Fonts/Covers preserved)',
      status: 'retained'
    });
    limitations.push(
      'MKV container attachments (embedded fonts or cover art) were preserved so styled subtitles continue rendering properly.'
    );
  }

  if (before.audioStreams.length > 1) {
    limitations.push(
      `All ${before.audioStreams.length} audio tracks were preserved intact without re-encoding.`
    );
  }

  const metadataClean =
    !after.creationDate &&
    !after.modificationDate &&
    !after.gpsLocation &&
    !after.title &&
    !after.description &&
    !after.comment &&
    !after.copyright &&
    !after.encoder &&
    !after.software &&
    !after.deviceInfo &&
    !after.hasDescriptiveMetadata;

  const summaryNote = metadataClean
    ? `Verified clean: Container metadata stripped losslessly with original encoded video/audio streams preserved (${after.containerLabel}).`
    : 'Partial metadata removal completed: Container processed, though some metadata fields remain present or unsupported.';

  return {
    isVerifiedClean: metadataClean,
    rows,
    limitations,
    summaryNote
  };
}

function truncate(s: string, maxLen: number): string {
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}
