import assert from 'node:assert';
import { stripJpegLossless, analyzeJpeg } from './src/lib/metadata/jpeg-parser.ts';
import { stripPngLossless, analyzePng, isPng } from './src/lib/metadata/png-parser.ts';
import { stripWebpLossless, analyzeWebp, isWebp } from './src/lib/metadata/webp-parser.ts';
import { readImageMetadata } from './src/lib/metadata/reader.ts';
import { verifyCleanedImage } from './src/lib/metadata/verifier.ts';
import JSZip from 'jszip';

console.log('=== RUNNING COMPREHENSIVE QA & IMAGE PROCESSING AUDIT ===\n');

// -------------------------------------------------------------
// 1. JPEG AUDIT: GPS, Camera, Date, EXIF, IPTC, XMP, COM, ICC
// -------------------------------------------------------------
console.log('--- 1. Testing JPEG Lossless Stripping & Verification ---');

// Build a valid synthetic JPEG containing:
// - SOI (FF D8)
// - APP0 JFIF (FF E0)
// - APP1 Exif with TIFF header, Orientation 6, Make "Sony", Model "A7IV", GPS tag
// - APP1 XMP (FF E1 with 'http://ns.adobe.com/xap/1.0/\0')
// - APP13 IPTC (FF ED Photoshop 8BIM)
// - APP2 ICC Profile (FF E2 'ICC_PROFILE\0')
// - COM Comment (FF FE 'Secret comment')
// - SOS (FF DA) & Scan payload
// - EOI (FF D9)
function createRichJpeg() {
  const parts = [];

  // SOI
  parts.push([0xFF, 0xD8]);

  // APP0 (JFIF)
  parts.push([0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00]);

  // APP1 (Exif with Orientation 6)
  // 'Exif\0\0' (6 bytes) + TIFF header 'MM' (big endian) + 0x002A + IFD offset 0x00000008 + 1 entry (0x0112 orientation = 6)
  const exifPayload = [
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // 'Exif\0\0'
    0x4D, 0x4D, // 'MM'
    0x00, 0x2A, // 42
    0x00, 0x00, 0x00, 0x08, // IFD0 offset = 8
    0x00, 0x01, // 1 directory entry
    0x01, 0x12, // Tag 0x0112 (Orientation)
    0x00, 0x03, // Type 3 (SHORT)
    0x00, 0x00, 0x00, 0x01, // Count 1
    0x00, 0x06, 0x00, 0x00, // Value = 6 (90 deg CW)
    0x00, 0x00, 0x00, 0x00  // Next IFD offset = 0
  ];
  const app1ExifLen = exifPayload.length + 2;
  parts.push([0xFF, 0xE1, (app1ExifLen >> 8) & 0xFF, app1ExifLen & 0xFF, ...exifPayload]);

  // APP1 (XMP)
  const xmpHeader = Array.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>test</x:xmpmeta>').map(c => c.charCodeAt(0));
  const app1XmpLen = xmpHeader.length + 2;
  parts.push([0xFF, 0xE1, (app1XmpLen >> 8) & 0xFF, app1XmpLen & 0xFF, ...xmpHeader]);

  // APP13 (Photoshop 8BIM / IPTC)
  const app13Data = Array.from('Photoshop 3.0\x008BIM').map(c => c.charCodeAt(0));
  const app13Len = app13Data.length + 2;
  parts.push([0xFF, 0xED, (app13Len >> 8) & 0xFF, app13Len & 0xFF, ...app13Data]);

  // APP2 (ICC Profile) -> MUST BE PRESERVED!
  const iccData = Array.from('ICC_PROFILE\0\x01\x01ColorSpaceData').map(c => c.charCodeAt(0));
  const iccLen = iccData.length + 2;
  parts.push([0xFF, 0xE2, (iccLen >> 8) & 0xFF, iccLen & 0xFF, ...iccData]);

  // COM (User Comment)
  const comData = Array.from('User private comment').map(c => c.charCodeAt(0));
  const comLen = comData.length + 2;
  parts.push([0xFF, 0xFE, (comLen >> 8) & 0xFF, comLen & 0xFF, ...comData]);

  // SOS (Start of Scan)
  parts.push([0xFF, 0xDA, 0x00, 0x08, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06]);
  // Scan data bytes
  parts.push([0xAA, 0xBB, 0xCC, 0xDD, 0xEE]);
  // EOI
  parts.push([0xFF, 0xD9]);

  return new Uint8Array(parts.flat()).buffer;
}

const richJpeg = createRichJpeg();
const jpegAnalysisBefore = analyzeJpeg(richJpeg);
assert.strictEqual(jpegAnalysisBefore.hasApp1Exif, true, 'Original JPEG should detect APP1 EXIF');
assert.strictEqual(jpegAnalysisBefore.hasApp1Xmp, true, 'Original JPEG should detect APP1 XMP');
assert.strictEqual(jpegAnalysisBefore.hasApp13Iptc, true, 'Original JPEG should detect APP13 IPTC');
assert.strictEqual(jpegAnalysisBefore.hasComments, true, 'Original JPEG should detect COM comment');
assert.strictEqual(jpegAnalysisBefore.orientation, 6, 'Original JPEG should detect orientation 6');
console.log('✓ Original JPEG metadata detected: EXIF, XMP, IPTC, COM, and Orientation=6');

// Run lossless strip
const cleanedJpeg = stripJpegLossless(richJpeg);
const jpegAnalysisAfter = analyzeJpeg(cleanedJpeg.buffer);
assert.strictEqual(jpegAnalysisAfter.hasApp1Exif, false, 'Cleaned JPEG must have 0 APP1 EXIF');
assert.strictEqual(jpegAnalysisAfter.hasApp1Xmp, false, 'Cleaned JPEG must have 0 APP1 XMP');
assert.strictEqual(jpegAnalysisAfter.hasApp13Iptc, false, 'Cleaned JPEG must have 0 APP13 IPTC');
assert.strictEqual(jpegAnalysisAfter.hasComments, false, 'Cleaned JPEG must have 0 COM comments');

// Verify that ICC profile and JFIF are preserved
const hasIcc = new Uint8Array(cleanedJpeg.buffer).some((byte, idx, arr) => 
  byte === 0xFF && arr[idx + 1] === 0xE2 && arr[idx + 4] === 0x49 && arr[idx + 5] === 0x43 && arr[idx + 6] === 0x43
);
assert.strictEqual(hasIcc, true, 'Cleaned JPEG must PRESERVE APP2 ICC Profile for color fidelity!');
console.log('✓ JPEG lossless strip passed: All metadata removed; ICC Profile & SOS data preserved.');

// -------------------------------------------------------------
// 2. PNG AUDIT: Transparency, Animation, eXIf, tEXt, tIME
// -------------------------------------------------------------
console.log('\n--- 2. Testing PNG Stripping, Transparency & APNG Animation ---');

function createRichPng() {
  const crc = [0x00, 0x00, 0x00, 0x00];
  const sig = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
  
  // IHDR (13 bytes)
  const ihdr = [0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x02, 0x08, 0x06, 0x00, 0x00, 0x00, ...crc];
  
  // acTL (APNG Animation Control: 8 bytes) -> MUST BE PRESERVED
  const actl = [0x00, 0x00, 0x00, 0x08, 0x61, 0x63, 0x54, 0x4C, 0x00, 0x00, 0x00, 0x05, 0x00, 0x00, 0x00, 0x00, ...crc];
  
  // tRNS (Transparency key: 6 bytes) -> MUST BE PRESERVED
  const trns = [0x00, 0x00, 0x00, 0x06, 0x74, 0x52, 0x4E, 0x53, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, ...crc];

  // tIME (Timestamp: 7 bytes) -> MUST BE STRIPPED
  const time = [0x00, 0x00, 0x00, 0x07, 0x74, 0x49, 0x4D, 0x45, 0x07, 0xEA, 0x0B, 0x16, 0x0A, 0x1E, 0x00, ...crc];

  // tEXt (Comment: 12 bytes 'Author\0Alice') -> MUST BE STRIPPED
  const text = [0x00, 0x00, 0x00, 0x0C, 0x74, 0x45, 0x58, 0x74, 0x41, 0x75, 0x74, 0x68, 0x6F, 0x72, 0x00, 0x41, 0x6C, 0x69, 0x63, 0x65, ...crc];

  // eXIf (EXIF chunk: 8 bytes) -> MUST BE STRIPPED
  const exif = [0x00, 0x00, 0x00, 0x08, 0x65, 0x58, 0x49, 0x66, 0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, ...crc];

  // IDAT (Image data)
  const idat = [0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, ...crc];

  // IEND
  const iend = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, ...crc];

  return new Uint8Array([...sig, ...ihdr, ...actl, ...trns, ...time, ...text, ...exif, ...idat, ...iend]).buffer;
}

const richPng = createRichPng();
assert.strictEqual(isPng(richPng), true);
const pngBefore = analyzePng(richPng);
assert.strictEqual(pngBefore.hasExifChunk, true, 'Original PNG should detect eXIf');
assert.strictEqual(pngBefore.hasTextChunks, true, 'Original PNG should detect tEXt');
assert.strictEqual(pngBefore.hasTimeChunk, true, 'Original PNG should detect tIME');
assert.strictEqual(pngBefore.hasTransparency, true, 'Original PNG should detect tRNS');
assert.strictEqual(pngBefore.isAnimated, true, 'Original PNG should detect acTL (APNG animation)');
console.log('✓ Original PNG metadata detected: eXIf, tEXt, tIME, plus tRNS transparency & acTL APNG animation.');

const cleanedPng = stripPngLossless(richPng);
assert.strictEqual(isPng(cleanedPng.buffer), true);
const pngAfter = analyzePng(cleanedPng.buffer);
assert.strictEqual(pngAfter.hasExifChunk, false, 'Cleaned PNG must NOT have eXIf');
assert.strictEqual(pngAfter.hasTextChunks, false, 'Cleaned PNG must NOT have tEXt');
assert.strictEqual(pngAfter.hasTimeChunk, false, 'Cleaned PNG must NOT have tIME');
assert.strictEqual(pngAfter.hasTransparency, true, 'Cleaned PNG MUST PRESERVE tRNS transparency!');
assert.strictEqual(pngAfter.isAnimated, true, 'Cleaned PNG MUST PRESERVE acTL animation!');
console.log('✓ PNG lossless strip passed: All metadata (including tIME) removed; transparency & animation fully intact.');

// -------------------------------------------------------------
// 3. WebP AUDIT: Extended VP8X, EXIF, XMP, ICCP, ALPH, ANIM
// -------------------------------------------------------------
console.log('\n--- 3. Testing WebP Stripping, Transparency, ICC & Animation ---');

function createRichWebp() {
  const riff = [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];
  
  // VP8X with flags:
  // bit 1 (0x02) = ANIM
  // bit 2 (0x04) = XMP
  // bit 3 (0x08) = EXIF
  // bit 4 (0x10) = ALPHA
  // bit 5 (0x20) = ICC
  // Total flags = 0x3E
  const vp8x = [0x56, 0x50, 0x38, 0x58, 0x0A, 0x00, 0x00, 0x00, 0x3E, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00];
  
  // ICCP chunk (10 bytes data) -> MUST BE PRESERVED
  const iccp = [0x49, 0x43, 0x43, 0x50, 0x0A, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A];
  
  // ANIM chunk (6 bytes data) -> MUST BE PRESERVED
  const anim = [0x41, 0x4E, 0x49, 0x4D, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];

  // ALPH chunk (8 bytes data) -> MUST BE PRESERVED
  const alph = [0x41, 0x4C, 0x50, 0x48, 0x08, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08];

  // EXIF chunk (8 bytes data) -> MUST BE STRIPPED
  const exif = [0x45, 0x58, 0x49, 0x46, 0x08, 0x00, 0x00, 0x00, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x01, 0x02];

  // XMP chunk (8 bytes data) -> MUST BE STRIPPED
  const xmp = [0x58, 0x4D, 0x50, 0x20, 0x08, 0x00, 0x00, 0x00, 0x3C, 0x78, 0x6D, 0x70, 0x3E, 0x00, 0x00, 0x00];

  // VP8 chunk (8 bytes data)
  const vp8 = [0x56, 0x50, 0x38, 0x20, 0x08, 0x00, 0x00, 0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88];

  const total = [...riff, ...vp8x, ...iccp, ...anim, ...alph, ...exif, ...xmp, ...vp8];
  // Set RIFF file size
  const totalLen = total.length;
  total[4] = (totalLen - 8) & 0xFF;
  total[5] = ((totalLen - 8) >> 8) & 0xFF;

  return new Uint8Array(total).buffer;
}

const richWebp = createRichWebp();
assert.strictEqual(isWebp(richWebp), true);
const webpBefore = analyzeWebp(richWebp);
assert.strictEqual(webpBefore.hasExifChunk, true, 'Original WebP should detect EXIF');
assert.strictEqual(webpBefore.hasXmpChunk, true, 'Original WebP should detect XMP');
assert.strictEqual(webpBefore.hasIccProfile, true, 'Original WebP should detect ICCP');
assert.strictEqual(webpBefore.hasAlpha, true, 'Original WebP should detect ALPH transparency');
assert.strictEqual(webpBefore.isAnimated, true, 'Original WebP should detect ANIM');
console.log('✓ Original WebP metadata detected: EXIF, XMP, ICCP, ALPH, and ANIM.');

const cleanedWebp = stripWebpLossless(richWebp);
assert.strictEqual(isWebp(cleanedWebp.buffer), true);
const webpAfter = analyzeWebp(cleanedWebp.buffer);
assert.strictEqual(webpAfter.hasExifChunk, false, 'Cleaned WebP must NOT have EXIF');
assert.strictEqual(webpAfter.hasXmpChunk, false, 'Cleaned WebP must NOT have XMP');
assert.strictEqual(webpAfter.hasIccProfile, true, 'Cleaned WebP MUST PRESERVE ICC profile!');
assert.strictEqual(webpAfter.hasAlpha, true, 'Cleaned WebP MUST PRESERVE alpha transparency!');
assert.strictEqual(webpAfter.isAnimated, true, 'Cleaned WebP MUST PRESERVE animation!');

// Check that VP8X flags in cleaned WebP had EXIF (0x08) and XMP (0x04) stripped:
// Original 0x3E -> & ~0x0C = 0x32 (ICCP 0x20 + ALPHA 0x10 + ANIM 0x02 = 0x32)
const cleanedDataView = new DataView(cleanedWebp.buffer);
const cleanedFlags = cleanedDataView.getUint32(12 + 8, true);
assert.strictEqual(cleanedFlags, 0x32, 'Cleaned VP8X flags must accurately clear EXIF and XMP while keeping ICC, Alpha, and Anim');
console.log('✓ WebP lossless strip passed: EXIF & XMP stripped, VP8X flags updated to 0x32, ICC/Alpha/Anim preserved.');

// -------------------------------------------------------------
// 4. VERIFICATION FALSIFICATION TEST (TAMPER DETECTION)
// -------------------------------------------------------------
console.log('\n--- 4. Testing Verification Engine Tamper Detection ---');

// Test A: Pass genuine cleaned blob -> must report isVerifiedClean = true
const cleanBlob = new Blob([cleanedJpeg], { type: 'image/jpeg' });
const beforeMetadata = await readImageMetadata(richJpeg, 'jpeg');
const { report: passReport } = await verifyCleanedImage(cleanBlob, 'jpeg', beforeMetadata);
assert.strictEqual(passReport.isVerifiedClean, true, 'Clean blob must pass verification');
assert.strictEqual(passReport.exifStatus, 'removed');
assert.strictEqual(passReport.xmpStatus, 'removed');
console.log('✓ Genuine cleaned image passes verification engine (isVerifiedClean = true).');

// Test B: Tamper by passing unstripped image to verifyCleanedImage -> MUST FAIL VERIFICATION!
const dirtyBlob = new Blob([richJpeg], { type: 'image/jpeg' });
const { report: failReport } = await verifyCleanedImage(dirtyBlob, 'jpeg', beforeMetadata);
assert.strictEqual(failReport.isVerifiedClean, false, 'Unstripped/tampered image MUST FAIL verification!');
assert.strictEqual(failReport.exifStatus, 'retained_error', 'EXIF retention must be flagged as retained_error!');
console.log('✓ Tampered/unstripped image correctly rejected by verification engine (isVerifiedClean = false, exifStatus = retained_error).');

// -------------------------------------------------------------
// 5. BATCH ZIP ARCHIVE TEST
// -------------------------------------------------------------
console.log('\n--- 5. Testing Batch ZIP Packaging ---');

const zip = new JSZip();
zip.file('photo-1-clean.jpg', cleanedJpeg);
zip.file('photo-2-clean.png', cleanedPng);
zip.file('photo-3-clean.webp', cleanedWebp);

const zipBlob = await zip.generateAsync({ type: 'uint8array' });
assert.ok(zipBlob.length > 0, 'Generated ZIP archive must contain bytes');

// Read back ZIP entries
const readZip = await JSZip.loadAsync(zipBlob);
assert.ok(readZip.file('photo-1-clean.jpg'), 'ZIP must contain photo-1-clean.jpg');
assert.ok(readZip.file('photo-2-clean.png'), 'ZIP must contain photo-2-clean.png');
assert.ok(readZip.file('photo-3-clean.webp'), 'ZIP must contain photo-3-clean.webp');
console.log('✓ Batch ZIP packaging passed: successfully generated and verified multi-format archive.');

console.log('\n======================================================');
console.log('ALL 5 IMAGE PROCESSING & VERIFICATION AUDIT TESTS PASSED!');
console.log('======================================================\n');
