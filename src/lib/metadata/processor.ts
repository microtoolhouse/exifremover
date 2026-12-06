import type { ProcessedItem, SupportedFormat } from './types';
import { detectFormatFromBuffer } from '../utils/format';
import { stripJpegLossless } from './jpeg-parser';
import { stripPngLossless } from './png-parser';
import { stripWebpLossless } from './webp-parser';
import { readImageMetadata } from './reader';
import { verifyCleanedImage } from './verifier';

/**
 * Normalizes image orientation when EXIF orientation > 1 using createImageBitmap or HTML Canvas
 */
async function normalizeOrientationCanvas(
  file: File, 
  orientation: number,
  mimeType: string
): Promise<Blob> {
  // 1. Fast path: Use browser hardware-accelerated createImageBitmap with from-image orientation
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (blob) => {
              if (blob) resolve(blob);
              else reject(new Error('Canvas conversion failed'));
            },
            mimeType,
            0.98
          );
        });
      }
    } catch {
      // Fall through to manual fallback if createImageBitmap fails
    }
  }

  // 2. Fallback path using HTMLImageElement
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to acquire canvas 2D context'));
        return;
      }

      let width = img.naturalWidth;
      let height = img.naturalHeight;

      // Handle 90/270 degree rotation
      if (orientation >= 5 && orientation <= 8) {
        canvas.width = height;
        canvas.height = width;
      } else {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.save();
      // Apply orientation transform
      switch (orientation) {
        case 2: // Horizontal flip
          ctx.translate(width, 0);
          ctx.scale(-1, 1);
          break;
        case 3: // 180 rotate
          ctx.translate(width, height);
          ctx.rotate(Math.PI);
          break;
        case 4: // Vertical flip
          ctx.translate(0, height);
          ctx.scale(1, -1);
          break;
        case 5: // Vertical flip + 90 rotate CW
          ctx.rotate(0.5 * Math.PI);
          ctx.scale(1, -1);
          break;
        case 6: // 90 rotate CW
          ctx.rotate(0.5 * Math.PI);
          ctx.translate(0, -height);
          break;
        case 7: // Horizontal flip + 90 rotate CW
          ctx.rotate(0.5 * Math.PI);
          ctx.translate(width, -height);
          ctx.scale(-1, 1);
          break;
        case 8: // 270 rotate CW (90 CCW)
          ctx.rotate(-0.5 * Math.PI);
          ctx.translate(-width, 0);
          break;
        default:
          break;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0);
      ctx.restore();

      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Canvas toBlob conversion failed'));
          }
        },
        mimeType,
        0.98 // High quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image for orientation normalization'));
    };

    img.src = url;
  });
}

/**
 * Main function to process a single image file
 */
export async function processImageFile(
  file: File,
  onProgress?: (status: string) => void
): Promise<ProcessedItem> {
  const fileId = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const previewUrl = URL.createObjectURL(file);

  try {
    onProgress?.('Reading image buffer…');
    const buffer = await file.arrayBuffer();
    const format = detectFormatFromBuffer(buffer);

    if (format === 'unknown') {
      throw new Error('Unsupported image format. Please upload JPEG, PNG, or WebP images.');
    }

    onProgress?.('Extracting metadata tags…');
    const beforeMetadata = await readImageMetadata(buffer, format);

    let cleanedBlob: Blob;
    let methodUsed: 'lossless_binary_strip' | 'orientation_normalized_strip' = 'lossless_binary_strip';

    onProgress?.('Stripping metadata…');

    if (format === 'jpeg') {
      const orientation = beforeMetadata.orientation || 1;
      if (orientation > 1) {
        // Rotated photo from phone: normalize orientation so image remains upright
        onProgress?.('Normalizing EXIF orientation…');
        cleanedBlob = await normalizeOrientationCanvas(file, orientation, 'image/jpeg');
        methodUsed = 'orientation_normalized_strip';
      } else {
        // Lossless binary marker removal
        const strippedBytes = stripJpegLossless(buffer);
        cleanedBlob = new Blob([strippedBytes], { type: 'image/jpeg' });
        methodUsed = 'lossless_binary_strip';
      }
    } else if (format === 'png') {
      const strippedBytes = stripPngLossless(buffer);
      cleanedBlob = new Blob([strippedBytes], { type: 'image/png' });
      methodUsed = 'lossless_binary_strip';
    } else if (format === 'webp') {
      const strippedBytes = stripWebpLossless(buffer);
      cleanedBlob = new Blob([strippedBytes], { type: 'image/webp' });
      methodUsed = 'lossless_binary_strip';
    } else {
      // Fallback for other formats (like static GIF)
      cleanedBlob = await normalizeOrientationCanvas(file, 1, file.type || 'image/jpeg');
      methodUsed = 'orientation_normalized_strip';
    }

    onProgress?.('Verifying stripped output…');
    const { report: verification, afterSummary } = await verifyCleanedImage(
      cleanedBlob,
      format,
      beforeMetadata
    );

    const cleanedUrl = URL.createObjectURL(cleanedBlob);

    return {
      id: fileId,
      file,
      name: file.name,
      format,
      originalSize: file.size,
      cleanedSize: cleanedBlob.size,
      cleanedBlob,
      previewUrl,
      cleanedUrl,
      status: 'verified_success',
      beforeMetadata,
      afterMetadata: afterSummary,
      verification,
      methodUsed
    };
  } catch (err: any) {
    return {
      id: fileId,
      file,
      name: file.name,
      format: 'unknown',
      originalSize: file.size,
      cleanedSize: 0,
      previewUrl,
      status: 'error',
      errorMessage: err.message || 'An unexpected error occurred while processing the image.',
      beforeMetadata: {
        hasGps: false,
        hasCamera: false,
        hasDate: false,
        hasExif: false,
        hasIptc: false,
        hasXmp: false,
        hasTextComments: false,
        totalFieldsCount: 0,
        rawTags: {}
      }
    };
  }
}
