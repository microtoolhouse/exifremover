import type { DetectedMetadataSummary, SupportedFormat, VerificationReport } from './types';
import { detectFormatFromBuffer } from '../utils/format';
import { stripJpegLossless } from './jpeg-parser';
import { stripPngLossless } from './png-parser';
import { stripWebpLossless } from './webp-parser';
import { readImageMetadata } from './reader';
import { verifyCleanedImage } from './verifier';

export type ExifWorkerRequest =
  | {
      id: string;
      action: 'process';
      buffer: ArrayBuffer;
      fileName: string;
      fileType: string;
    }
  | {
      id: string;
      action: 'verify';
      buffer: ArrayBuffer;
      format: SupportedFormat;
      beforeMetadata: DetectedMetadataSummary;
      methodUsed: 'lossless_binary_strip' | 'orientation_normalized_strip';
    };

export interface ExifWorkerResponse {
  id: string;
  ok: boolean;
  error?: string;
  needsMainThreadOrientation?: boolean;
  format?: SupportedFormat;
  orientation?: number;
  buffer?: ArrayBuffer;
  cleanedBytes?: Uint8Array;
  mimeType?: string;
  methodUsed?: 'lossless_binary_strip' | 'orientation_normalized_strip';
  beforeMetadata?: DetectedMetadataSummary;
  afterMetadata?: DetectedMetadataSummary;
  verification?: VerificationReport;
}

/**
 * Strips potentially multi-megabyte raw MakerNote dictionaries before posting across worker boundary
 * so 50-photo batches do not retain raw metadata clones in main-thread UI memory.
 */
function compactSummary(summary: DetectedMetadataSummary): DetectedMetadataSummary {
  return {
    ...summary,
    rawTags: {}
  };
}

function getMimeForFormat(format: SupportedFormat, fallback: string): string {
  if (format === 'jpeg') return 'image/jpeg';
  if (format === 'png') return 'image/png';
  if (format === 'webp') return 'image/webp';
  return fallback || 'image/jpeg';
}

async function tryWorkerOrientationNormalize(
  buffer: ArrayBuffer,
  mimeType: string
): Promise<Uint8Array | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    return null;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    const srcBlob = new Blob([buffer], { type: mimeType });
    bitmap = await createImageBitmap(srcBlob, { imageOrientation: 'from-image' });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    bitmap = null;

    const outBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.98 });
    canvas.width = 0;
    canvas.height = 0;

    return new Uint8Array(await outBlob.arrayBuffer());
  } catch {
    return null;
  } finally {
    if (bitmap) {
      try {
        bitmap.close();
      } catch {
        // Ignore already-closed bitmap
      }
    }
  }
}

self.onmessage = async (event: MessageEvent<ExifWorkerRequest>) => {
  const req = event.data;

  try {
    if (req.action === 'verify') {
      const { report, afterSummary } = await verifyCleanedImage(
        req.buffer,
        req.format,
        req.beforeMetadata
      );
      const outBytes = new Uint8Array(req.buffer);
      const res: ExifWorkerResponse = {
        id: req.id,
        ok: true,
        format: req.format,
        cleanedBytes: outBytes,
        mimeType: getMimeForFormat(req.format, 'image/jpeg'),
        methodUsed: req.methodUsed,
        beforeMetadata: compactSummary(req.beforeMetadata),
        afterMetadata: compactSummary(afterSummary),
        verification: report
      };
      (self as any).postMessage(res, [outBytes.buffer]);
      return;
    }

    const { id, buffer, fileType } = req;
    const format = detectFormatFromBuffer(buffer);
    if (format === 'unknown') {
      throw new Error('Unsupported image format. Please upload JPEG, PNG, or WebP images.');
    }

    const beforeMetadata = await readImageMetadata(buffer, format);
    const mimeType = getMimeForFormat(format, fileType);
    let cleanedBytes: Uint8Array;
    let methodUsed: 'lossless_binary_strip' | 'orientation_normalized_strip' = 'lossless_binary_strip';

    if (format === 'jpeg') {
      const orientation = beforeMetadata.orientation || 1;
      if (orientation > 1) {
        const normalized = await tryWorkerOrientationNormalize(buffer, mimeType);
        if (!normalized) {
          // OffscreenCanvas unavailable: transfer buffer back once so main thread handles DOM canvas fallback
          const fallbackRes: ExifWorkerResponse = {
            id,
            ok: true,
            needsMainThreadOrientation: true,
            format,
            orientation,
            buffer,
            beforeMetadata: compactSummary(beforeMetadata)
          };
          (self as any).postMessage(fallbackRes, [buffer]);
          return;
        }
        cleanedBytes = normalized;
        methodUsed = 'orientation_normalized_strip';
      } else {
        cleanedBytes = stripJpegLossless(buffer);
      }
    } else if (format === 'png') {
      cleanedBytes = stripPngLossless(buffer);
    } else if (format === 'webp') {
      cleanedBytes = stripWebpLossless(buffer);
    } else {
      const normalized = await tryWorkerOrientationNormalize(buffer, mimeType);
      if (!normalized) {
        const fallbackRes: ExifWorkerResponse = {
          id,
          ok: true,
          needsMainThreadOrientation: true,
          format,
          orientation: 1,
          buffer,
          beforeMetadata: compactSummary(beforeMetadata)
        };
        (self as any).postMessage(fallbackRes, [buffer]);
        return;
      }
      cleanedBytes = normalized;
      methodUsed = 'orientation_normalized_strip';
    }

    const { report, afterSummary } = await verifyCleanedImage(
      cleanedBytes.buffer as ArrayBuffer,
      format,
      beforeMetadata
    );

    const res: ExifWorkerResponse = {
      id,
      ok: true,
      format,
      cleanedBytes,
      mimeType,
      methodUsed,
      beforeMetadata: compactSummary(beforeMetadata),
      afterMetadata: compactSummary(afterSummary),
      verification: report
    };

    // Zero-copy Transferable transfer back to UI thread
    (self as any).postMessage(res, [cleanedBytes.buffer]);
  } catch (err: any) {
    const errRes: ExifWorkerResponse = {
      id: req.id,
      ok: false,
      error: err?.message || 'An unexpected error occurred while processing the image.'
    };
    self.postMessage(errRes);
  }
};
