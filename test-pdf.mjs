import assert from 'node:assert';
import { PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import { inspectPdfBuffer } from './src/lib/pdf/pdf-inspector.ts';
import { cleanPdfBuffer } from './src/lib/pdf/pdf-cleaner.ts';

console.log('=== RUNNING COMPREHENSIVE PDF ENGINE VERIFICATION TESTS ===\n');

// 1. Build rich synthetic PDF with Info, custom Info key, XMP, Language, Forms, Attachments, PieceInfo, and Page text
async function createRichTestPdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  page.drawText('Confidential Quarterly Report - Visible Content Intact', { x: 50, y: 700, size: 14, font });

  doc.setTitle('Q4 Internal Roadmap');
  doc.setAuthor('Alice Johnson');
  doc.setSubject('Product Strategy');
  doc.setKeywords(['confidential', 'internal']);
  doc.setCreator('Microsoft Word 365');
  doc.setProducer('Adobe Acrobat Distiller');
  doc.setCreationDate(new Date('2025-05-10T14:30:00Z'));
  doc.setModificationDate(new Date('2025-06-15T09:15:00Z'));
  doc.setLanguage('en-US');

  // Custom key in /Info dict
  const infoDict = doc.context.lookup(doc.context.trailerInfo.Info);
  if (infoDict) {
    infoDict.set(PDFName.of('CompanyInternalID'), PDFString.of('EMP-9981'));
  }

  // Embed XMP Metadata Stream
  const xmpXml = '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><dc:creator><rdf:Seq><rdf:li>Alice Johnson</rdf:li></rdf:Seq></dc:creator><xmp:CreatorTool>Word Internal</xmp:CreatorTool></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  const xmpStream = doc.context.stream(xmpXml, { Type: 'Metadata', Subtype: 'XML' });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));

  // Add PieceInfo
  doc.catalog.set(PDFName.of('PieceInfo'), doc.context.obj({ Illustrator: {} }));

  // Add Interactive Form Field
  const form = doc.getForm();
  const tf = form.createTextField('employee.name');
  tf.setText('Sample Form Value');
  tf.addToPage(page, { x: 50, y: 600, width: 200, height: 24 });

  // Add Attachment (/EmbeddedFiles)
  await doc.attach(new Uint8Array([1, 2, 3, 4]), 'notes.txt', {
    mimeType: 'text/plain',
    description: 'Attached text file'
  });

  return doc.save({ useObjectStreams: false });
}

console.log('--- 1. Testing PDF Metadata Detection ---');
const richBytes = await createRichTestPdf();
const beforeSummary = await inspectPdfBuffer(richBytes.buffer);
assert.strictEqual(beforeSummary.inspected, true);
assert.strictEqual(beforeSummary.pageCount, 1);
assert.strictEqual(beforeSummary.title, 'Q4 Internal Roadmap');
assert.strictEqual(beforeSummary.author, 'Alice Johnson');
assert.strictEqual(beforeSummary.creator, 'Microsoft Word 365');
assert.strictEqual(beforeSummary.producer, 'Adobe Acrobat Distiller');
assert.strictEqual(beforeSummary.language, 'en-US');
assert.strictEqual(beforeSummary.customInfoKeys['CompanyInternalID'], 'EMP-9981');
assert.strictEqual(beforeSummary.hasXmpMetadata, true);
assert.strictEqual(beforeSummary.xmpSummary['dc:creator'], 'Alice Johnson');
assert.strictEqual(beforeSummary.hasPieceInfo, true);
assert.strictEqual(beforeSummary.hasForms, true);
assert.strictEqual(beforeSummary.formFieldCount, 1);
assert.strictEqual(beforeSummary.hasAttachments, true);
assert.ok(beforeSummary.attachmentNames.includes('notes.txt'));
console.log('✓ Detected Info, custom key, XMP XML, Language, PieceInfo, Forms, and Attachments accurately.');

console.log('\n--- 2. Testing PDF Cleaning, Form/Attachment Preservation & Independent Verification ---');
const cleanResult = await cleanPdfBuffer(richBytes.buffer);
assert.strictEqual(cleanResult.verification.isVerifiedClean, true, 'Cleaned PDF must verify clean');
assert.strictEqual(cleanResult.after.pageCount, 1, 'Page count must be preserved');
assert.strictEqual(cleanResult.after.hasInfoDict, false, '/Info dict must be gone');
assert.strictEqual(cleanResult.after.hasXmpMetadata, false, 'XMP stream must be gone');
assert.strictEqual(cleanResult.after.hasPieceInfo, false, 'PieceInfo must be gone');
assert.strictEqual(cleanResult.after.author, undefined);
assert.strictEqual(cleanResult.after.title, undefined);
assert.strictEqual(cleanResult.after.language, 'en-US', 'Accessibility /Lang preserved by default');
assert.strictEqual(cleanResult.after.hasForms, true, 'AcroForm must be preserved');
assert.strictEqual(cleanResult.after.formFieldCount, 1, 'Form fields must be preserved');
assert.strictEqual(cleanResult.after.hasAttachments, true, 'Attachments must be preserved');

const cleanedAscii = new TextDecoder('latin1').decode(cleanResult.cleanedBytes);
assert.strictEqual(cleanedAscii.includes('Alice Johnson'), false, 'Author string must not exist in cleaned bytes');
assert.strictEqual(cleanedAscii.includes('EMP-9981'), false, 'Custom Info key must not exist in cleaned bytes');
assert.strictEqual(cleanedAscii.includes('xmpmeta'), false, 'XMP packet must not exist in cleaned bytes');
console.log('✓ Full PDF rewrite eliminated Info/XMP/PieceInfo while keeping pages, forms, attachments, and /Lang intact.');

// Also verify optional stripLanguage: true
const strictClean = await cleanPdfBuffer(richBytes.buffer, { stripLanguage: true });
assert.strictEqual(strictClean.after.language, undefined, 'Optional stripLanguage must remove /Lang');
console.log('✓ Optional /Lang removal verified.');

console.log('\n--- 3. Testing Digital Signature Guard & Explicit Confirmation ---');
const signedDoc = await PDFDocument.create();
signedDoc.addPage([200, 200]);
signedDoc.setAuthor('Signed User');
const sigDict = signedDoc.context.obj({
  Type: 'Sig',
  Filter: 'Adobe.PPKLite',
  ByteRange: [0, 100, 200, 300]
});
signedDoc.catalog.set(PDFName.of('Perms'), signedDoc.context.obj({ DocMDP: signedDoc.context.register(sigDict) }));
const signedBytes = await signedDoc.save({ useObjectStreams: false });

const sigInspect = await inspectPdfBuffer(signedBytes.buffer);
assert.strictEqual(sigInspect.isDigitallySigned, true, 'Signature must be detected');

let sigBlocked = false;
try {
  await cleanPdfBuffer(signedBytes.buffer);
} catch (err) {
  if (err.message.includes('SIGNATURE_GUARD')) sigBlocked = true;
}
assert.strictEqual(sigBlocked, true, 'Digitally signed PDF must NOT be silently stripped without confirmation!');

const sigAllowedResult = await cleanPdfBuffer(signedBytes.buffer, { allowSignedModification: true });
assert.strictEqual(sigAllowedResult.after.author, undefined);
console.log('✓ Signature guard blocked silent invalidation and succeeded only with explicit confirmation.');

console.log('\n--- 4. Testing Encrypted / Password-Protected PDF Rejection ---');
const fakeEncrypted = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF').buffer;
const encSummary = await inspectPdfBuffer(fakeEncrypted);
assert.strictEqual(encSummary.inspected, false);
assert.strictEqual(encSummary.isEncrypted, true);
console.log('✓ Encrypted PDF cleanly flagged without crashing.');

console.log('\n--- 5. Testing Batch ZIP Export ---');
const zip = new JSZip();
zip.file('doc1-clean.pdf', cleanResult.cleanedBytes);
zip.file('doc2-clean.pdf', strictClean.cleanedBytes);
const zipBytes = await zip.generateAsync({ type: 'uint8array' });
const loadedZip = await JSZip.loadAsync(zipBytes);
assert.ok(loadedZip.file('doc1-clean.pdf'));
assert.ok(loadedZip.file('doc2-clean.pdf'));
console.log('✓ PDF batch ZIP export verified.');

console.log('\n======================================================');
console.log('ALL 5 PDF METADATA ENGINE TESTS PASSED!');
console.log('======================================================\n');
