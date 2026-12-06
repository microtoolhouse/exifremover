import exifr from 'exifr';
import type { DetectedMetadataSummary, SupportedFormat } from './types.ts';
import { analyzeJpeg } from './jpeg-parser.ts';
import { analyzePng } from './png-parser.ts';
import { analyzeWebp } from './webp-parser.ts';

/**
 * Reads and normalizes all detectable metadata from an image buffer or blob
 */
export async function readImageMetadata(
  input: ArrayBuffer | Blob,
  format: SupportedFormat
): Promise<DetectedMetadataSummary> {
  const summary: DetectedMetadataSummary = {
    hasGps: false,
    hasCamera: false,
    hasDate: false,
    hasExif: false,
    hasIptc: false,
    hasXmp: false,
    hasTextComments: false,
    totalFieldsCount: 0,
    rawTags: {}
  };

  try {
    // 1. Run deep exifr parsing
    const parsed = await exifr.parse(input, {
      tiff: true,
      xmp: true,
      iptc: true,
      icc: false,
      jfif: false,
      mergeOutput: true,
      translateValues: true,
      reviveValues: true
    });

    if (parsed && typeof parsed === 'object') {
      summary.rawTags = parsed;
      const keys = Object.keys(parsed);
      summary.totalFieldsCount = keys.length;

      // GPS (EXIF GPS sub-IFD, XMP exif:GPS*, latitude/longitude/altitude/direction/timestamp)
      const hasAnyGpsKey = keys.some(
        (k) =>
          /^gps/i.test(k) ||
          k === 'latitude' ||
          k === 'longitude' ||
          k === 'altitude'
      );
      if (hasAnyGpsKey) {
        summary.hasGps = true;
        summary.gpsDetails = {
          latitude: parsed.latitude ?? parsed.GPSLatitude,
          longitude: parsed.longitude ?? parsed.GPSLongitude,
          altitude: parsed.GPSAltitude ?? parsed.altitude
        };
      }

      // Camera
      if (parsed.Make || parsed.Model || parsed.LensModel || parsed.Software) {
        summary.hasCamera = true;
        summary.cameraDetails = {
          make: parsed.Make,
          model: parsed.Model,
          lens: parsed.LensModel,
          software: parsed.Software
        };
      }

      // Date
      if (parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate || parsed.DateTime) {
        summary.hasDate = true;
        const dateVal = parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate || parsed.DateTime;
        summary.dateTime = dateVal instanceof Date ? dateVal.toISOString().replace('T', ' ').substring(0, 19) : String(dateVal);
      }

      // Orientation
      if (parsed.Orientation !== undefined) {
        summary.orientation = typeof parsed.Orientation === 'number' ? parsed.Orientation : 1;
      }

      // EXIF fields
      if (
        parsed.ExposureTime !== undefined || 
        parsed.FNumber !== undefined || 
        parsed.ISO !== undefined || 
        parsed.FocalLength !== undefined ||
        parsed.Flash !== undefined ||
        parsed.WhiteBalance !== undefined
      ) {
        summary.hasExif = true;
      }

      // IPTC
      if (parsed.byline || parsed.copyright || parsed.caption || parsed.credit || parsed.ObjectName) {
        summary.hasIptc = true;
      }

      // XMP
      if (parsed.xmlns || parsed.CreatorTool || parsed.History || parsed.DocumentID) {
        summary.hasXmp = true;
      }
    }
  } catch {
    // exifr might throw on format without standard TIFF/EXIF; we complement with native parser
  }

  // 2. Complement with native format binary parser
  if (input instanceof ArrayBuffer) {
    if (format === 'jpeg') {
      const jpeg = analyzeJpeg(input);
      if (jpeg.hasApp1Exif && !summary.hasExif) {
        summary.hasExif = true;
        summary.totalFieldsCount++;
      }
      if (jpeg.hasApp1Xmp && !summary.hasXmp) {
        summary.hasXmp = true;
        summary.totalFieldsCount++;
      }
      if (jpeg.hasApp13Iptc && !summary.hasIptc) {
        summary.hasIptc = true;
        summary.totalFieldsCount++;
      }
      if (jpeg.hasComments && !summary.hasTextComments) {
        summary.hasTextComments = true;
        summary.totalFieldsCount++;
      }
      if (jpeg.orientation > 1 && !summary.orientation) {
        summary.orientation = jpeg.orientation;
      }
    } else if (format === 'png') {
      const png = analyzePng(input);
      if (png.hasExifChunk && !summary.hasExif) {
        summary.hasExif = true;
        summary.totalFieldsCount++;
      }
      if (png.hasItxtChunks && !summary.hasXmp) {
        summary.hasXmp = true;
        summary.totalFieldsCount++;
      }
      if (png.hasTimeChunk && !summary.hasDate) {
        summary.hasDate = true;
        summary.totalFieldsCount++;
      }
      if (png.hasTextChunks || png.hasZtxtChunks) {
        summary.hasTextComments = true;
        if (Object.keys(png.textTags).length > 0) {
          summary.rawTags = { ...summary.rawTags, ...png.textTags };
          summary.totalFieldsCount += Object.keys(png.textTags).length;
        } else {
          summary.totalFieldsCount++;
        }
      }
    } else if (format === 'webp') {
      const webp = analyzeWebp(input);
      if (webp.hasExifChunk && !summary.hasExif) {
        summary.hasExif = true;
        summary.totalFieldsCount++;
      }
      if (webp.hasXmpChunk && !summary.hasXmp) {
        summary.hasXmp = true;
        summary.totalFieldsCount++;
      }
    }
  }

  return summary;
}
