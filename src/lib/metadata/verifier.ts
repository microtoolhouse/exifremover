import type { DetectedMetadataSummary, VerificationReport, SupportedFormat } from './types.ts';
import { readImageMetadata } from './reader.ts';

/**
 * Independently verifies that all sensitive metadata was successfully stripped,
 * and confirms that no residual privacy tags remain.
 */
export async function verifyCleanedImage(
  cleanedInput: Blob | ArrayBuffer | Uint8Array,
  format: SupportedFormat,
  beforeSummary: DetectedMetadataSummary
): Promise<{ report: VerificationReport; afterSummary: DetectedMetadataSummary }> {
  // Resolve exact ArrayBuffer without extra copy when caller already holds Uint8Array/ArrayBuffer
  const cleanedBuffer =
    cleanedInput instanceof ArrayBuffer
      ? cleanedInput
      : cleanedInput instanceof Uint8Array
      ? (cleanedInput.buffer.slice(
          cleanedInput.byteOffset,
          cleanedInput.byteOffset + cleanedInput.byteLength
        ) as ArrayBuffer)
      : await cleanedInput.arrayBuffer();
  
  // Independent read of cleaned output
  const afterSummary = await readImageMetadata(cleanedBuffer, format);

  const checkCategory = (beforeHad: boolean, afterHas: boolean): 'removed' | 'clean' | 'retained_error' => {
    if (afterHas) return 'retained_error';
    return beforeHad ? 'removed' : 'clean';
  };

  const gpsStatus = checkCategory(beforeSummary.hasGps, afterSummary.hasGps);
  const cameraStatus = checkCategory(beforeSummary.hasCamera, afterSummary.hasCamera);
  const dateStatus = checkCategory(beforeSummary.hasDate, afterSummary.hasDate);
  const exifStatus = checkCategory(beforeSummary.hasExif, afterSummary.hasExif);
  const iptcStatus = checkCategory(beforeSummary.hasIptc, afterSummary.hasIptc);
  const xmpStatus = checkCategory(beforeSummary.hasXmp, afterSummary.hasXmp);
  const commentsStatus = checkCategory(beforeSummary.hasTextComments, afterSummary.hasTextComments);

  const anyRetained = 
    gpsStatus === 'retained_error' ||
    cameraStatus === 'retained_error' ||
    dateStatus === 'retained_error' ||
    exifStatus === 'retained_error' ||
    iptcStatus === 'retained_error' ||
    xmpStatus === 'retained_error' ||
    commentsStatus === 'retained_error';

  const isVerifiedClean = !anyRetained && afterSummary.totalFieldsCount === 0;

  let verificationNotes = 'Verified 100% clean: all detectable metadata and privacy tags removed.';
  if (anyRetained) {
    verificationNotes = 'Verification failed: some residual metadata tags could not be stripped.';
  } else if (beforeSummary.totalFieldsCount === 0) {
    verificationNotes = 'Verified clean: original file contained no metadata, output confirmed clean.';
  }

  const report: VerificationReport = {
    isVerifiedClean,
    gpsStatus,
    cameraStatus,
    dateStatus,
    exifStatus,
    iptcStatus,
    xmpStatus,
    commentsStatus,
    remainingTagsCount: afterSummary.totalFieldsCount,
    verificationNotes
  };

  return { report, afterSummary };
}
