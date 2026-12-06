import assert from 'node:assert';
import JSZip from 'jszip';
import { inspectVideoBlob, cleanVideoBlob } from './src/lib/video/video-processor.ts';

console.log('=== RUNNING COMPREHENSIVE VIDEO ENGINE VERIFICATION TESTS ===\n');

function makeBox(type, payload) {
  const out = new Uint8Array(8 + payload.length);
  new DataView(out.buffer).setUint32(0, out.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const a of arrays) {
    out.set(a, pos);
    pos += a.length;
  }
  return out;
}

function makeIsoVideo({ brand = 'mp42', moovBeforeMdat = true } = {}) {
  // ftyp
  const ftypPayload = new Uint8Array([
    brand.charCodeAt(0), brand.charCodeAt(1), brand.charCodeAt(2), brand.charCodeAt(3),
    0, 0, 0, 0,
    brand.charCodeAt(0), brand.charCodeAt(1), brand.charCodeAt(2), brand.charCodeAt(3)
  ]);
  const ftyp = makeBox('ftyp', ftypPayload);

  // mvhd v0 (100 bytes payload)
  const mvhdPayload = new Uint8Array(100);
  const mv = new DataView(mvhdPayload.buffer);
  mv.setUint32(4, 3800000000, false); // creation_time
  mv.setUint32(8, 3800000100, false); // modification_time
  mv.setUint32(12, 1000, false); // timescale
  mv.setUint32(16, 12500, false); // duration = 12.5s
  const mvhd = makeBox('mvhd', mvhdPayload);

  // tkhd v0 (84 bytes payload) with 90 deg rotation matrix + 1920x1080
  const tkhdPayload = new Uint8Array(84);
  const tv = new DataView(tkhdPayload.buffer);
  tv.setUint32(4, 3800000000, false); // creation_time
  // rotation 90 deg CW: a=0, b=1 (65536), c=-1 (-65536), d=0
  tv.setInt32(32, 0, false);
  tv.setInt32(36, 65536, false);
  tv.setInt32(44, -65536, false);
  tv.setInt32(48, 0, false);
  tv.setUint32(68, 1920 * 65536, false);
  tv.setUint32(72, 1080 * 65536, false);
  const tkhd = makeBox('tkhd', tkhdPayload);

  // mdhd
  const mdhdPayload = new Uint8Array(24);
  const mdv = new DataView(mdhdPayload.buffer);
  mdv.setUint32(4, 3800000000, false);
  mdv.setUint32(12, 30000, false); // timescale
  mdv.setUint32(16, 375000, false); // 12.5s
  // language 'eng': e=5, n=14, g=7 -> (5<<10)|(14<<5)|7 = 5575
  mdv.setUint16(20, 5575, false);
  const mdhd = makeBox('mdhd', mdhdPayload);

  // hdlr ('vide')
  const hdlrPayload = new Uint8Array(24);
  hdlrPayload.set([0x76, 0x69, 0x64, 0x65], 8);
  const hdlr = makeBox('hdlr', hdlrPayload);

  // stsd (avc1)
  const stsdPayload = new Uint8Array(96);
  const sv = new DataView(stsdPayload.buffer);
  sv.setUint32(4, 1, false); // entry count
  sv.setUint32(8, 86, false); // entry size
  stsdPayload.set([0x61, 0x76, 0x63, 0x31], 12); // 'avc1'
  sv.setUint16(40, 1920, false);
  sv.setUint16(42, 1080, false);
  const stsd = makeBox('stsd', stsdPayload);

  // stts (375 frames)
  const sttsPayload = new Uint8Array(16);
  new DataView(sttsPayload.buffer).setUint32(4, 1, false);
  new DataView(sttsPayload.buffer).setUint32(8, 375, false);
  new DataView(sttsPayload.buffer).setUint32(12, 1000, false);
  const stts = makeBox('stts', sttsPayload);

  // stco (1 entry pointing to mdat payload!)
  const stcoPayload = new Uint8Array(12);
  new DataView(stcoPayload.buffer).setUint32(4, 1, false);
  const stco = makeBox('stco', stcoPayload);

  const stbl = makeBox('stbl', concatBytes(stsd, stts, stco));
  const minf = makeBox('minf', stbl);
  const mdia = makeBox('mdia', concatBytes(mdhd, hdlr, minf));
  const trak = makeBox('trak', concatBytes(tkhd, mdia));

  // udta with ©xyz GPS & ©too Software
  const gpsStr = '+37.3318-122.0312/';
  const gpsAtomPayload = new Uint8Array(4 + gpsStr.length);
  new DataView(gpsAtomPayload.buffer).setUint16(0, gpsStr.length, false);
  for (let i = 0; i < gpsStr.length; i++) gpsAtomPayload[4 + i] = gpsStr.charCodeAt(i);
  const gpsBox = makeBox('©xyz', gpsAtomPayload);

  const encStr = 'Lavf60.16.100';
  const encPayload = new Uint8Array(4 + encStr.length);
  new DataView(encPayload.buffer).setUint16(0, encStr.length, false);
  for (let i = 0; i < encStr.length; i++) encPayload[4 + i] = encStr.charCodeAt(i);
  const tooBox = makeBox('©too', encPayload);

  const udta = makeBox('udta', concatBytes(gpsBox, tooBox));

  const moov = makeBox('moov', concatBytes(mvhd, trak, udta));
  const mdatPayload = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0xca, 0xfe, 0xba, 0xbe]);
  const mdat = makeBox('mdat', mdatPayload);

  let full;
  if (moovBeforeMdat) {
    full = concatBytes(ftyp, moov, mdat);
    // Patch stco offset to exact mdat payload start!
    const mdatPayloadOffset = ftyp.length + moov.length + 8;
    // Locate 'stco' inside full
    const text = new TextDecoder('latin1').decode(full);
    const stcoPos = text.indexOf('stco');
    new DataView(full.buffer).setUint32(stcoPos + 12, mdatPayloadOffset, false);
  } else {
    full = concatBytes(ftyp, mdat, moov);
    const mdatPayloadOffset = ftyp.length + 8;
    const text = new TextDecoder('latin1').decode(full);
    const stcoPos = text.indexOf('stco');
    new DataView(full.buffer).setUint32(stcoPos + 12, mdatPayloadOffset, false);
  }

  return new Blob([full], { type: brand === 'qt  ' ? 'video/quicktime' : 'video/mp4' });
}

// -------------------------------------------------------------
// 1. TEST MP4 (moov before mdat + stco offset adjustment!)
// -------------------------------------------------------------
console.log('--- 1. Testing MP4 Inspection, Stripping & stco Offset Integrity ---');
const mp4Blob = makeIsoVideo({ brand: 'mp42', moovBeforeMdat: true });
const mp4Before = await inspectVideoBlob(mp4Blob);
assert.strictEqual(mp4Before.format, 'mp4');
assert.strictEqual(mp4Before.durationSeconds, 12.5);
assert.strictEqual(mp4Before.videoStreams[0].width, 1920);
assert.strictEqual(mp4Before.videoStreams[0].height, 1080);
assert.strictEqual(mp4Before.videoStreams[0].rotation, 90);
assert.strictEqual(mp4Before.videoStreams[0].frameRate, 30);
assert.strictEqual(mp4Before.gpsLocation, '+37.3318-122.0312/');
assert.strictEqual(mp4Before.encoder, 'Lavf60.16.100');

const mp4Result = await cleanVideoBlob(mp4Blob);
assert.strictEqual(mp4Result.verification.isVerifiedClean, true, 'Cleaned MP4 must verify clean');
assert.strictEqual(mp4Result.after.gpsLocation, undefined, 'GPS must be removed');
assert.strictEqual(mp4Result.after.encoder, undefined, 'Encoder must be removed');
assert.strictEqual(mp4Result.after.creationDate, undefined, 'Creation date must be zeroed');
assert.strictEqual(mp4Result.after.videoStreams[0].width, 1920, 'Resolution must stay intact');
assert.strictEqual(mp4Result.after.videoStreams[0].rotation, 90, 'Rotation matrix must stay intact');

// Verify stco chunk offset still points directly to 0xDEADBEEF in cleaned MP4!
const cleanMp4Bytes = new Uint8Array(await mp4Result.cleanedBlob.arrayBuffer());
const cleanMp4Ascii = new TextDecoder('latin1').decode(cleanMp4Bytes);
const stcoOffsetPos = cleanMp4Ascii.indexOf('stco') + 12;
const pointedOffset = new DataView(cleanMp4Bytes.buffer).getUint32(stcoOffsetPos, false);
assert.strictEqual(cleanMp4Bytes[pointedOffset], 0xde);
assert.strictEqual(cleanMp4Bytes[pointedOffset + 1], 0xad);
assert.strictEqual(cleanMp4Bytes[pointedOffset + 2], 0xbe);
assert.strictEqual(cleanMp4Bytes[pointedOffset + 3], 0xef);
assert.strictEqual(cleanMp4Ascii.includes('Lavf60.16.100'), false);
assert.strictEqual(cleanMp4Ascii.includes('+37.3318'), false);
console.log('✓ MP4 metadata stripped cleanly, stco offset shifted accurately to exact mdat sample bytes.');

// -------------------------------------------------------------
// 2. TEST MOV (Apple QuickTime moov after mdat)
// -------------------------------------------------------------
console.log('\n--- 2. Testing Apple QuickTime MOV (moov after mdat) ---');
const movBlob = makeIsoVideo({ brand: 'qt  ', moovBeforeMdat: false });
const movResult = await cleanVideoBlob(movBlob);
assert.strictEqual(movResult.before.format, 'mov');
assert.strictEqual(movResult.verification.isVerifiedClean, true);
assert.strictEqual(movResult.after.gpsLocation, undefined);
assert.strictEqual(movResult.after.videoStreams[0].rotation, 90);
console.log('✓ QuickTime MOV stripped cleanly with rotation & streams preserved.');

// -------------------------------------------------------------
// 3. TEST WebM / MKV (EBML Void Replacement & Cluster Offset Preservation)
// -------------------------------------------------------------
console.log('\n--- 3. Testing WebM / MKV EBML Scrubbing ---');
function makeEbmlElem(idBytes, payload) {
  const len = payload.length;
  const szByte = 0x80 | len; // works for < 127 bytes
  return concatBytes(new Uint8Array(idBytes), new Uint8Array([szByte]), payload);
}

function makeWebmBlob(docType = 'webm') {
  const docTypeBytes = new TextEncoder().encode(docType);
  const ebmlBody = makeEbmlElem([0x42, 0x82], docTypeBytes);
  const ebmlHdr = makeEbmlElem([0x1a, 0x45, 0xdf, 0xa3], ebmlBody);

  const titleEl = makeEbmlElem([0x7b, 0xa9], new TextEncoder().encode('Secret Recording'));
  const muxEl = makeEbmlElem([0x4d, 0x80], new TextEncoder().encode('Lavf58.76'));
  const scaleEl = makeEbmlElem([0x2a, 0xd7, 0xb1], new Uint8Array([0x0f, 0x42, 0x40]));
  const infoEl = makeEbmlElem([0x15, 0x49, 0xa9, 0x66], concatBytes(scaleEl, titleEl, muxEl));

  const trackTypeEl = makeEbmlElem([0x83], new Uint8Array([1]));
  const codecEl = makeEbmlElem([0x86], new TextEncoder().encode(docType === 'webm' ? 'V_VP9' : 'V_MPEG4/ISO/AVC'));
  const trackNameEl = makeEbmlElem([0x53, 0x6e], new TextEncoder().encode('Camera Track 1'));
  const pwEl = makeEbmlElem([0xb0], new Uint8Array([0x05, 0x00])); // 1280
  const phEl = makeEbmlElem([0xba], new Uint8Array([0x02, 0xd0])); // 720
  const videoEl = makeEbmlElem([0xe0], concatBytes(pwEl, phEl));
  const teEl = makeEbmlElem([0xae], concatBytes(trackTypeEl, codecEl, trackNameEl, videoEl));
  const tracksEl = makeEbmlElem([0x16, 0x54, 0xae, 0x6b], teEl);

  const tagN = makeEbmlElem([0x45, 0xa3], new TextEncoder().encode('LOCATION'));
  const tagV = makeEbmlElem([0x44, 0x87], new TextEncoder().encode('Austin, TX'));
  const simpleTag = makeEbmlElem([0x67, 0xc8], concatBytes(tagN, tagV));
  const tagGrp = makeEbmlElem([0x73, 0x73], simpleTag);
  const tagsEl = makeEbmlElem([0x12, 0x54, 0xc3, 0x67], tagGrp);

  const clusterPayload = new Uint8Array([0xde, 0xad, 0xc0, 0xde]);
  const clusterEl = makeEbmlElem([0x1f, 0x43, 0xb6, 0x75], clusterPayload);

  const segPayload = concatBytes(infoEl, tracksEl, tagsEl, clusterEl);
  const segHdr = new Uint8Array([0x18, 0x53, 0x80, 0x67, 0x40 | ((segPayload.length >> 8) & 0x3f), segPayload.length & 0xff]);

  return new Blob([concatBytes(ebmlHdr, segHdr, segPayload)], {
    type: docType === 'webm' ? 'video/webm' : 'video/x-matroska'
  });
}

const webmBlob = makeWebmBlob('webm');
const webmRes = await cleanVideoBlob(webmBlob);
assert.strictEqual(webmRes.before.format, 'webm');
assert.strictEqual(webmRes.before.title, 'Secret Recording');
assert.strictEqual(webmRes.before.software, 'Lavf58.76');
assert.strictEqual(webmRes.before.gpsLocation, 'Austin, TX');
assert.strictEqual(webmRes.verification.isVerifiedClean, true);
assert.strictEqual(webmRes.after.title, undefined);
assert.strictEqual(webmRes.after.software, undefined);
assert.strictEqual(webmRes.after.gpsLocation, undefined);
assert.strictEqual(webmRes.after.videoStreams[0].width, 1280);
assert.strictEqual(webmRes.cleanedBlob.size, webmBlob.size, 'EBML Void padding must keep Segment & Cluster offsets identical!');

const mkvBlob = makeWebmBlob('matroska');
const mkvRes = await cleanVideoBlob(mkvBlob);
assert.strictEqual(mkvRes.before.format, 'mkv');
assert.strictEqual(mkvRes.verification.isVerifiedClean, true);
assert.strictEqual(mkvRes.cleanedBlob.size, mkvBlob.size);
console.log('✓ WebM and MKV Info/Tags/TrackNames stripped via Void padding with 100% Cluster offset invariance.');

// -------------------------------------------------------------
// 4. TEST AVI (RIFF AVI + LIST INFO -> JUNK)
// -------------------------------------------------------------
console.log('\n--- 4. Testing AVI RIFF Inspection & JUNK Scrubbing ---');
function makeAviChunk(id, payload) {
  const pad = payload.length % 2;
  const out = new Uint8Array(8 + payload.length + pad);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  new DataView(out.buffer).setUint32(4, payload.length, true);
  out.set(payload, 8);
  return out;
}

function makeAviList(listType, payload) {
  const inner = concatBytes(new TextEncoder().encode(listType), payload);
  return makeAviChunk('LIST', inner);
}

function makeTestAviBlob() {
  const avihPayload = new Uint8Array(56);
  const av = new DataView(avihPayload.buffer);
  av.setUint32(0, 33333, true); // ~30fps
  av.setUint32(16, 150, true); // 150 frames -> 5s
  av.setUint32(32, 640, true);
  av.setUint32(36, 480, true);
  const avih = makeAviChunk('avih', avihPayload);
  const hdrl = makeAviList('hdrl', avih);

  const infoName = makeAviChunk('INAM', new TextEncoder().encode('My AVI Clip\0'));
  const infoSoft = makeAviChunk('ISFT', new TextEncoder().encode('VirtualDub 1.10\0'));
  const infoList = makeAviList('INFO', concatBytes(infoName, infoSoft));

  const movi = makeAviList('movi', makeAviChunk('00dc', new Uint8Array([1, 2, 3, 4])));
  const body = concatBytes(new TextEncoder().encode('AVI '), hdrl, infoList, movi);
  return new Blob([makeAviChunk('RIFF', body)], { type: 'video/x-msvideo' });
}

const aviBlob = makeTestAviBlob();
const aviRes = await cleanVideoBlob(aviBlob);
assert.strictEqual(aviRes.before.format, 'avi');
assert.strictEqual(aviRes.before.title, 'My AVI Clip');
assert.strictEqual(aviRes.before.software, 'VirtualDub 1.10');
assert.strictEqual(aviRes.verification.isVerifiedClean, true);
assert.strictEqual(aviRes.after.title, undefined);
assert.strictEqual(aviRes.after.software, undefined);
assert.strictEqual(aviRes.cleanedBlob.size, aviBlob.size, 'AVI JUNK padding must keep movi offsets unchanged');
console.log('✓ AVI metadata stripped cleanly via JUNK replacement with movi preserved.');

// -------------------------------------------------------------
// 5. TEST CORRUPTED / UNSUPPORTED FORMATS & ZIP EXPORT
// -------------------------------------------------------------
console.log('\n--- 5. Testing Unsupported Formats & Batch ZIP Export ---');
const wmvFake = new Blob([new Uint8Array([0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0, 0, 0, 0])]);
const wmvInspect = await inspectVideoBlob(wmvFake);
assert.strictEqual(wmvInspect.format, 'unknown');
assert.strictEqual(wmvInspect.inspected, false);

const zip = new JSZip();
zip.file('clip1-clean.mp4', await mp4Result.cleanedBlob.arrayBuffer());
zip.file('clip2-clean.webm', await webmRes.cleanedBlob.arrayBuffer());
zip.file('clip3-clean.avi', await aviRes.cleanedBlob.arrayBuffer());
const zipOut = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' });
const readBack = await JSZip.loadAsync(zipOut);
assert.ok(readBack.file('clip1-clean.mp4'));
assert.ok(readBack.file('clip2-clean.webm'));
assert.ok(readBack.file('clip3-clean.avi'));
console.log('✓ Unsupported container rejection & video batch ZIP verified.');

console.log('\n======================================================');
console.log('ALL 5 VIDEO METADATA ENGINE TESTS PASSED!');
console.log('======================================================\n');
