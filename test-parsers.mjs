import assert from 'node:assert';
import { stripJpegLossless, analyzeJpeg } from './src/lib/metadata/jpeg-parser.ts';
import { stripPngLossless, analyzePng, isPng } from './src/lib/metadata/png-parser.ts';
import { stripWebpLossless, analyzeWebp, isWebp } from './src/lib/metadata/webp-parser.ts';

console.log('Testing image metadata strippers...');

// 1. JPEG Test Buffer
// SOI (FF D8), APP0 (FF E0 00 10 ...), APP1 Exif (FF E1 00 0A 'Exif\0\0' 00 00), SOS (FF DA 00 08 ...), EOI (FF D9)
const createMockJpeg = () => {
  const parts = [
    [0xFF, 0xD8], // SOI
    [0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00], // APP0 JFIF (16 bytes payload)
    [0xFF, 0xE1, 0x00, 0x0A, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x11, 0x22], // APP1 Exif (10 bytes total: 2 length + 8 data)
    [0xFF, 0xED, 0x00, 0x06, 0x50, 0x68, 0x6F, 0x74], // APP13 Photoshop (6 bytes)
    [0xFF, 0xDA, 0x00, 0x08, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06], // SOS
    [0x11, 0x22, 0x33, 0x44], // Scan payload
    [0xFF, 0xD9] // EOI
  ];
  const flat = parts.flat();
  return new Uint8Array(flat).buffer;
};

const mockJpeg = createMockJpeg();
const analysisBefore = analyzeJpeg(mockJpeg);
assert.strictEqual(analysisBefore.hasApp1Exif, true, 'Mock JPEG should have APP1 EXIF');
assert.strictEqual(analysisBefore.hasApp13Iptc, true, 'Mock JPEG should have APP13 IPTC');

const cleanedJpegBytes = stripJpegLossless(mockJpeg);
const analysisAfter = analyzeJpeg(cleanedJpegBytes.buffer);
assert.strictEqual(analysisAfter.hasApp1Exif, false, 'Cleaned JPEG must NOT have APP1 EXIF');
assert.strictEqual(analysisAfter.hasApp13Iptc, false, 'Cleaned JPEG must NOT have APP13 IPTC');
// Check SOI is preserved
assert.strictEqual(cleanedJpegBytes[0], 0xFF);
assert.strictEqual(cleanedJpegBytes[1], 0xD8);
// Check SOS is preserved
assert.ok(cleanedJpegBytes.length < mockJpeg.byteLength, 'Cleaned JPEG must be smaller after stripping metadata');
console.log('✓ JPEG lossless stripping passed!');

// 2. PNG Test Buffer
const createMockPng = () => {
  const crc = [0x00, 0x00, 0x00, 0x00];
  const sig = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
  const ihdr = [0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, ...crc];
  // tEXt chunk: length 11, 'tEXt', 'Comment\0foo', crc
  const text = [0x00, 0x00, 0x00, 0x0B, 0x74, 0x45, 0x58, 0x74, 0x43, 0x6F, 0x6D, 0x6D, 0x65, 0x6E, 0x74, 0x00, 0x66, 0x6F, 0x6F, ...crc];
  // eXIf chunk: length 4, 'eXIf', 0x01, 0x02, 0x03, 0x04, crc
  const exif = [0x00, 0x00, 0x00, 0x04, 0x65, 0x58, 0x49, 0x66, 0x01, 0x02, 0x03, 0x04, ...crc];
  const idat = [0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, ...crc];
  const iend = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, ...crc];

  return new Uint8Array([...sig, ...ihdr, ...text, ...exif, ...idat, ...iend]).buffer;
};

const mockPng = createMockPng();
assert.strictEqual(isPng(mockPng), true, 'Mock PNG should be valid PNG signature');
const pngAnalysisBefore = analyzePng(mockPng);
assert.strictEqual(pngAnalysisBefore.hasExifChunk, true, 'Mock PNG should have eXIf');
assert.strictEqual(pngAnalysisBefore.hasTextChunks, true, 'Mock PNG should have tEXt');

const cleanedPngBytes = stripPngLossless(mockPng);
assert.strictEqual(isPng(cleanedPngBytes.buffer), true, 'Cleaned PNG should remain valid PNG signature');
const pngAnalysisAfter = analyzePng(cleanedPngBytes.buffer);
assert.strictEqual(pngAnalysisAfter.hasExifChunk, false, 'Cleaned PNG must NOT have eXIf chunk');
assert.strictEqual(pngAnalysisAfter.hasTextChunks, false, 'Cleaned PNG must NOT have tEXt chunk');
assert.ok(cleanedPngBytes.length < mockPng.byteLength, 'Cleaned PNG should be smaller');
console.log('✓ PNG lossless stripping passed!');

// 3. WebP Test Buffer
const createMockWebp = () => {
  // RIFF header (12 bytes)
  // VP8X chunk (18 bytes: 4 FourCC, 4 size = 10, 10 bytes data with flags bit 3 set = EXIF)
  // EXIF chunk (16 bytes: 4 FourCC 'EXIF', 4 size = 8, 8 bytes data)
  // VP8 chunk (18 bytes: 4 FourCC 'VP8 ', 4 size = 10, 10 bytes payload)
  const riff = [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];
  // VP8X with flags 0x08 (EXIF)
  const vp8x = [0x56, 0x50, 0x38, 0x58, 0x0A, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
  // EXIF chunk
  const exif = [0x45, 0x58, 0x49, 0x46, 0x08, 0x00, 0x00, 0x00, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x01, 0x02];
  // VP8 chunk
  const vp8 = [0x56, 0x50, 0x38, 0x20, 0x08, 0x00, 0x00, 0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88];

  const total = [...riff, ...vp8x, ...exif, ...vp8];
  // Fix riff size (total.length - 8)
  const totalLen = total.length;
  total[4] = (totalLen - 8) & 0xFF;
  total[5] = ((totalLen - 8) >> 8) & 0xFF;

  return new Uint8Array(total).buffer;
};

const mockWebp = createMockWebp();
assert.strictEqual(isWebp(mockWebp), true, 'Mock WebP should be valid RIFF WEBP');
const webpBefore = analyzeWebp(mockWebp);
assert.strictEqual(webpBefore.hasExifChunk, true, 'Mock WebP should have EXIF');

const cleanedWebpBytes = stripWebpLossless(mockWebp);
assert.strictEqual(isWebp(cleanedWebpBytes.buffer), true, 'Cleaned WebP should remain valid RIFF WEBP');
const webpAfter = analyzeWebp(cleanedWebpBytes.buffer);
assert.strictEqual(webpAfter.hasExifChunk, false, 'Cleaned WebP must NOT have EXIF');
assert.ok(cleanedWebpBytes.length < mockWebp.byteLength, 'Cleaned WebP must be smaller');
console.log('✓ WebP lossless stripping passed!');

console.log('All image parser tests PASSED flawlessly!');
