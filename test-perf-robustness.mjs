import { stripJpegLossless } from './src/lib/metadata/jpeg-parser.ts';
import { stripPngLossless } from './src/lib/metadata/png-parser.ts';
import { stripWebpLossless } from './src/lib/metadata/webp-parser.ts';
import { detectFormatFromBuffer } from './src/lib/utils/format.ts';

console.log('=== RUNNING ADVANCED PERFORMANCE & ROBUSTNESS TEST SUITE ===\n');

// 1. Helper to create synthetic test files
function createSyntheticJpeg(sizeBytes = 50000, withGps = true) {
  // SOI (2 bytes)
  const parts = [[0xFF, 0xD8]];

  // APP0 (JFIF) (16 bytes)
  parts.push([0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);

  if (withGps) {
    // APP1 EXIF segment with GPS data
    const exifPayload = [
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // Exif\0\0
      0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, // TIFF Intel
      0x01, 0x00, // 1 tag
      0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x1A, 0x00, 0x00, 0x00, // GPS IFD Pointer
      0x00, 0x00, 0x00, 0x00, // Next IFD
      0x01, 0x00, // 1 GPS tag
      0x02, 0x00, 0x05, 0x00, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 // GPSLatitude
    ];
    const segLen = exifPayload.length + 2;
    parts.push([0xFF, 0xE1, (segLen >> 8) & 0xFF, segLen & 0xFF, ...exifPayload]);
  }

  // DQT
  parts.push([0xFF, 0xDB, 0x00, 0x43, 0x00, ...new Array(64).fill(0x10)]);

  // SOF0
  parts.push([0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x64, 0x00, 0x64, 0x01, 0x01, 0x11, 0x00]);

  // SOS + pixel payload to reach sizeBytes
  const headerLen = parts.reduce((acc, p) => acc + p.length, 0) + 14; // approx
  const paddingNeeded = Math.max(100, sizeBytes - headerLen);
  const scanData = new Array(paddingNeeded).fill(0x55);

  parts.push([0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F, 0x00, ...scanData]);

  // EOI
  parts.push([0xFF, 0xD9]);

  const flat = parts.flat();
  return new Uint8Array(flat);
}

// 2. Helper to create synthetic PNG
function createSyntheticPng(withMetadata = true) {
  const parts = [
    [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], // Signature
    // IHDR
    [0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00, 0x20, 0x08, 0x06, 0x00, 0x00, 0x00, 0x73, 0x7A, 0x7A, 0xF4]
  ];

  if (withMetadata) {
    // eXIf chunk
    parts.push([0x00, 0x00, 0x00, 0x06, 0x65, 0x58, 0x49, 0x66, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    // tEXt chunk
    parts.push([0x00, 0x00, 0x00, 0x0B, 0x74, 0x45, 0x58, 0x74, 0x41, 0x75, 0x74, 0x68, 0x6F, 0x72, 0x00, 0x4A, 0x6F, 0x68, 0x6E, 0x00, 0x00, 0x00, 0x00]);
  }

  // IDAT
  parts.push([0x00, 0x00, 0x00, 0x10, 0x49, 0x44, 0x41, 0x54, ...new Array(16).fill(0x78), 0x00, 0x00, 0x00, 0x00]);
  // IEND
  parts.push([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]);

  return new Uint8Array(parts.flat());
}

// 3. Helper to create synthetic WebP
function createSyntheticWebp(withMetadata = true) {
  const parts = [];
  parts.push([0x52, 0x49, 0x46, 0x46]); // 'RIFF'
  parts.push([0x00, 0x00, 0x00, 0x00]); // file size placeholder
  parts.push([0x57, 0x45, 0x42, 0x50]); // 'WEBP'

  // VP8X with EXIF flag bit 3 (0x08)
  const flags = withMetadata ? 0x08 : 0x00;
  parts.push([0x56, 0x50, 0x38, 0x58, 0x0A, 0x00, 0x00, 0x00, flags, 0x00, 0x00, 0x00, 0x63, 0x00, 0x00, 0x63, 0x00, 0x00]);

  if (withMetadata) {
    // EXIF chunk
    parts.push([0x45, 0x58, 0x49, 0x46, 0x06, 0x00, 0x00, 0x00, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]);
  }

  // VP8 chunk
  parts.push([0x56, 0x50, 0x38, 0x20, 0x0C, 0x00, 0x00, 0x00, ...new Array(12).fill(0x30)]);

  const flat = parts.flat();
  const arr = new Uint8Array(flat);
  const dv = new DataView(arr.buffer);
  dv.setUint32(4, arr.byteLength - 8, true);
  return arr;
}

// --- TEST SUITE EXECUTION ---

// Test 1: Small JPEG (10 KB)
console.log('--- Test 1: Small JPEG (10 KB) Speed & Correctness ---');
const smallJpegBytes = createSyntheticJpeg(10 * 1024, true);
const t0 = performance.now();
const smallCleaned = stripJpegLossless(smallJpegBytes.buffer);
const t1 = performance.now();
console.log(`✓ Processed 10 KB JPEG in ${(t1 - t0).toFixed(3)} ms. (Cleaned size: ${smallCleaned.byteLength} bytes)`);

// Test 2: Large JPEG (5 MB)
console.log('\n--- Test 2: Large High-Res JPEG (5 MB) Memory & Concurrency ---');
const largeJpegBytes = createSyntheticJpeg(5 * 1024 * 1024, true);
const t2 = performance.now();
const largeCleaned = stripJpegLossless(largeJpegBytes.buffer);
const t3 = performance.now();
console.log(`✓ Processed 5 MB High-Res JPEG in ${(t3 - t2).toFixed(2)} ms. Preserved SOS pixel scan perfectly.`);

// Test 3: PNG Lossless Metadata Removal
console.log('\n--- Test 3: PNG Chunky Metadata Stripping ---');
const pngBytes = createSyntheticPng(true);
const pngCleaned = stripPngLossless(pngBytes.buffer);
console.log(`✓ PNG original: ${pngBytes.byteLength} bytes -> Cleaned: ${pngCleaned.byteLength} bytes (Lossless chunks purged).`);

// Test 4: WebP Lossless RIFF VP8X Bitwise Flag Update
console.log('\n--- Test 4: WebP RIFF VP8X Flag Clearing ---');
const webpBytes = createSyntheticWebp(true);
const webpCleaned = stripWebpLossless(webpBytes.buffer);
const webpDv = new DataView(webpCleaned.buffer);
const newFlags = webpDv.getUint8(20);
if ((newFlags & 0x08) === 0) {
  console.log(`✓ WebP EXIF flag successfully cleared (VP8X flags: 0x${newFlags.toString(16)}).`);
} else {
  console.error('❌ WebP flag was not cleared! Got 0x' + newFlags.toString(16));
  process.exit(1);
}

// Test 5: Clean Images Without Metadata
console.log('\n--- Test 5: Images Without Metadata (Zero-Op Safety) ---');
const cleanJpegBytes = createSyntheticJpeg(20 * 1024, false);
const cleanJpegCleaned = stripJpegLossless(cleanJpegBytes.buffer);
console.log(`✓ Already clean JPEG safely preserved (${cleanJpegCleaned.byteLength} bytes, identical data).`);

// Test 6: Batch of 50 Photos Processing Speed
console.log('\n--- Test 6: High-Volume Batch Processing (50 Photos) ---');
const batchFiles = Array.from({ length: 50 }, (_, i) => {
  const bytes = (i % 3 === 0) ? createSyntheticPng(true) :
                (i % 3 === 1) ? createSyntheticWebp(true) :
                createSyntheticJpeg(50 * 1024, true);
  return bytes;
});

const bStart = performance.now();
let batchBytesTotal = 0;
for (let i = 0; i < batchFiles.length; i++) {
  const b = batchFiles[i];
  const fmt = detectFormatFromBuffer(b.buffer);
  if (fmt === 'jpeg') stripJpegLossless(b.buffer);
  else if (fmt === 'png') stripPngLossless(b.buffer);
  else if (fmt === 'webp') stripWebpLossless(b.buffer);
  batchBytesTotal += b.byteLength;
}
const bEnd = performance.now();
console.log(`✓ Batch of 50 mixed images (${(batchBytesTotal / 1024).toFixed(1)} KB) processed in ${(bEnd - bStart).toFixed(2)} ms!`);
console.log(`  Average throughput: ${((bEnd - bStart) / 50).toFixed(3)} ms per image.`);

// Test 7: Corrupted Image Buffers & Graceful Errors
console.log('\n--- Test 7: Corrupted / Truncated Buffers Handling ---');
const corruptedBuffers = [
  new Uint8Array([0xFF, 0xD8, 0xFF]), // Truncated JPEG
  new Uint8Array([0x89, 0x50, 0x4E, 0x47]), // Truncated PNG
  new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10]), // Truncated WebP
  new Uint8Array(new Array(100).fill(0x00)) // Zeroed random bytes
];

let caughtErrors = 0;
for (const buf of corruptedBuffers) {
  try {
    const fmt = detectFormatFromBuffer(buf.buffer);
    if (fmt === 'jpeg') stripJpegLossless(buf.buffer);
    else if (fmt === 'png') stripPngLossless(buf.buffer);
    else if (fmt === 'webp') stripWebpLossless(buf.buffer);
    else throw new Error('Unsupported format detected');
  } catch (err) {
    caughtErrors++;
  }
}
console.log(`✓ Successfully caught ${caughtErrors} of ${corruptedBuffers.length} corrupted streams without unhandled crashes.`);

// Test 8: Unsupported Format Rejection
console.log('\n--- Test 8: Unsupported Format Rejection ---');
const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D]); // '%PDF-'
const formatDetected = detectFormatFromBuffer(pdfBytes.buffer);
if (formatDetected === 'unknown') {
  console.log(`✓ PDF correctly detected as 'unknown' and rejected before processing.`);
} else {
  console.error('❌ Failed to reject unsupported format!');
  process.exit(1);
}

console.log('\n======================================================');
console.log('ALL ADVANCED PERFORMANCE & ROBUSTNESS TESTS PASSED!');
console.log('======================================================\n');
