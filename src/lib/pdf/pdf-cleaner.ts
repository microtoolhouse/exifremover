import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFStream
} from 'pdf-lib';
import { inspectPdfBuffer } from './pdf-inspector.ts';
import type {
  PdfMetadataSummary,
  PdfVerificationReport,
  PdfVerificationRow
} from './types.ts';

export interface CleanPdfOptions {
  allowSignedModification?: boolean;
  stripLanguage?: boolean;
}

export interface CleanPdfResult {
  cleanedBytes: Uint8Array;
  before: PdfMetadataSummary;
  after: PdfMetadataSummary;
  verification: PdfVerificationReport;
}

/**
 * Removes Document Information Dictionary (/Info), XMP metadata streams (/Metadata),
 * and private application data (/PieceInfo) from a PDF while preserving document pages,
 * text, links, annotations, forms, and attachments.
 * Rewrites a fresh cross-reference table (full serialization) and independently verifies the output.
 */
export async function cleanPdfBuffer(
  buffer: ArrayBuffer,
  options: CleanPdfOptions = {}
): Promise<CleanPdfResult> {
  const before = await inspectPdfBuffer(buffer);

  if (!before.inspected) {
    throw new Error(
      before.inspectionError ||
        'PDF could not be inspected. File may be encrypted or corrupted.'
    );
  }

  if (before.isDigitallySigned && !options.allowSignedModification) {
    throw new Error(
      'SIGNATURE_GUARD: This PDF contains a digital signature or certification. Removing metadata modifies document objects and will invalidate the cryptographic signature. Confirm explicitly to proceed.'
    );
  }

  const bytes = new Uint8Array(buffer);
  const pdfDoc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: false
  });

  // 1. Remove /Info dictionary from trailer and delete underlying indirect object
  const infoRef = pdfDoc.context.trailerInfo.Info;
  delete pdfDoc.context.trailerInfo.Info;
  if (infoRef) {
    try {
      pdfDoc.context.delete(infoRef as any);
    } catch {
      // Safe fallback if reference already unlinked
    }
  }

  // Clear via high-level API defensively in case trailerInfo retains empty references
  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setCreator('');
  pdfDoc.setProducer('');
  // Delete Info again after clearing so no empty /Info dictionary is serialized
  const postClearInfoRef = pdfDoc.context.trailerInfo.Info;
  delete pdfDoc.context.trailerInfo.Info;
  if (postClearInfoRef) {
    try {
      pdfDoc.context.delete(postClearInfoRef as any);
    } catch {
      // Ignore
    }
  }

  // 2. Remove /Metadata from Catalog and unlink/delete all /Type /Metadata XMP streams
  const metadataRefsToDelete: any[] = [];
  const catalogMetadataRef = pdfDoc.catalog.get(PDFName.of('Metadata'));
  if (catalogMetadataRef) {
    metadataRefsToDelete.push(catalogMetadataRef);
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  }

  // Unlink /Metadata & /PieceInfo across all dictionaries and mark Metadata streams for deletion
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      if (obj.has(PDFName.of('Metadata'))) {
        const refVal = obj.get(PDFName.of('Metadata'));
        if (refVal) metadataRefsToDelete.push(refVal);
        obj.delete(PDFName.of('Metadata'));
      }
      if (obj.has(PDFName.of('PieceInfo'))) {
        obj.delete(PDFName.of('PieceInfo'));
      }
    } else if (obj instanceof PDFStream) {
      const typeName = obj.dict.get(PDFName.of('Type'));
      if (typeName instanceof PDFName && typeName.decodeText() === 'Metadata') {
        metadataRefsToDelete.push(ref);
      }
      if (obj.dict.has(PDFName.of('Metadata'))) {
        const refVal = obj.dict.get(PDFName.of('Metadata'));
        if (refVal) metadataRefsToDelete.push(refVal);
        obj.dict.delete(PDFName.of('Metadata'));
      }
      if (obj.dict.has(PDFName.of('PieceInfo'))) {
        obj.dict.delete(PDFName.of('PieceInfo'));
      }
    }
  }

  for (const mRef of metadataRefsToDelete) {
    try {
      pdfDoc.context.delete(mRef);
    } catch {
      // Ignore duplicate deletion
    }
  }

  // 3. Optionally strip Catalog /Lang (preserved by default for screen-reader accessibility)
  if (options.stripLanguage && pdfDoc.catalog.has(PDFName.of('Lang'))) {
    pdfDoc.catalog.delete(PDFName.of('Lang'));
  }

  // 4. Full document rewrite (non-incremental save eliminates trailing incremental Info/XMP updates)
  const cleanedBytes = await pdfDoc.save({
    useObjectStreams: false,
    updateFieldAppearances: false
  });

  // 5. Independent verification of generated output bytes
  const after = await inspectPdfBuffer(cleanedBytes.buffer as ArrayBuffer);
  const verification = buildPdfVerificationReport(before, after, options);

  return {
    cleanedBytes,
    before,
    after,
    verification
  };
}

function buildPdfVerificationReport(
  before: PdfMetadataSummary,
  after: PdfMetadataSummary,
  options: CleanPdfOptions
): PdfVerificationReport {
  const rows: PdfVerificationRow[] = [];
  const limitations: string[] = [];

  const checkTextField = (label: string, bVal?: string, aVal?: string) => {
    if (!bVal && !aVal) {
      rows.push({
        field: label,
        original: 'Not detected',
        cleaned: 'Not detected',
        status: 'clean'
      });
    } else if (bVal && !aVal) {
      rows.push({
        field: label,
        original: `Detected (${truncate(bVal, 42)})`,
        cleaned: 'Removed',
        status: 'removed'
      });
    } else {
      rows.push({
        field: label,
        original: bVal ? `Detected (${truncate(bVal, 42)})` : 'Not detected',
        cleaned: `Retained (${truncate(aVal || '', 42)})`,
        status: 'retained'
      });
    }
  };

  checkTextField('Title', before.title, after.title);
  checkTextField('Author', before.author, after.author);
  checkTextField('Subject', before.subject, after.subject);
  checkTextField('Keywords', before.keywords, after.keywords);
  checkTextField('Creator (Application)', before.creator, after.creator);
  checkTextField('Producer (PDF Engine)', before.producer, after.producer);
  checkTextField('Creation Date', before.creationDate, after.creationDate);
  checkTextField('Modification Date', before.modificationDate, after.modificationDate);

  // Document Information Dictionary (/Info) overall
  rows.push({
    field: 'Document Info Dictionary (/Info)',
    original: before.hasInfoDict
      ? `Detected (${Object.keys(before.customInfoKeys).length} custom key${Object.keys(before.customInfoKeys).length === 1 ? '' : 's'})`
      : 'Not detected',
    cleaned: after.hasInfoDict ? 'Retained' : before.hasInfoDict ? 'Removed' : 'Not detected',
    status: after.hasInfoDict ? 'retained' : before.hasInfoDict ? 'removed' : 'clean'
  });

  // XMP Metadata
  const xmpTagsCount = Object.keys(before.xmpSummary).length;
  rows.push({
    field: 'XMP Metadata Streams (/Metadata)',
    original: before.hasXmpMetadata
      ? `Detected (${before.xmpStreamCount} stream${before.xmpStreamCount > 1 ? 's' : ''}${xmpTagsCount ? `, ${xmpTagsCount} XML tags` : ''})`
      : 'Not detected',
    cleaned: after.hasXmpMetadata ? 'Retained' : before.hasXmpMetadata ? 'Verified Removed' : 'Not detected',
    status: after.hasXmpMetadata ? 'retained' : before.hasXmpMetadata ? 'removed' : 'clean'
  });

  // Adobe PieceInfo
  rows.push({
    field: 'Application PieceInfo (/PieceInfo)',
    original: before.hasPieceInfo ? 'Detected' : 'Not detected',
    cleaned: after.hasPieceInfo ? 'Retained' : before.hasPieceInfo ? 'Removed' : 'Not detected',
    status: after.hasPieceInfo ? 'retained' : before.hasPieceInfo ? 'removed' : 'clean'
  });

  // Document Language
  rows.push({
    field: 'Document Language (/Lang)',
    original: before.language ? `Detected (${before.language})` : 'Not detected',
    cleaned: after.language
      ? 'Retained (Accessibility)'
      : before.language && options.stripLanguage
      ? 'Removed'
      : 'Not detected',
    status: after.language ? 'retained' : before.language ? 'removed' : 'clean'
  });

  // Structural elements preserved / limitations
  if (before.hasAttachments) {
    rows.push({
      field: 'Embedded Files / Attachments',
      original: `Detected (${before.attachmentNames.length || 'present'})`,
      cleaned: after.hasAttachments
        ? 'Retained (Internal file metadata not inspected)'
        : 'Removed',
      status: 'retained'
    });
    limitations.push(
      'Embedded file attachments were preserved intact; internal metadata inside attached files is not stripped.'
    );
  } else {
    rows.push({
      field: 'Embedded Files / Attachments',
      original: 'Not detected',
      cleaned: 'Not detected',
      status: 'clean'
    });
  }

  if (before.hasForms) {
    rows.push({
      field: 'Interactive Forms (/AcroForm)',
      original: `Detected (${before.formFieldCount} fields)`,
      cleaned: after.hasForms ? `Retained (${after.formFieldCount} fields)` : 'Removed',
      status: 'retained'
    });
  }

  if (before.hasAnnotations) {
    rows.push({
      field: 'Annotations & Comments',
      original: `Detected (${before.annotationCount})`,
      cleaned: after.hasAnnotations ? `Retained (${after.annotationCount})` : 'Removed',
      status: 'retained'
    });
    limitations.push(
      'Visible page annotations/comments were preserved to avoid altering document content; reviewer names inside annotation popups may remain.'
    );
  }

  if (before.hasEmbeddedImages) {
    rows.push({
      field: 'Embedded Raster Images (XObjects)',
      original: `Detected (${before.embeddedImageCount})`,
      cleaned: `Retained (Internal image EXIF unverified)`,
      status: 'unsupported'
    });
    limitations.push(
      'Embedded raster image streams inside pages are preserved losslessly without re-encoding; if raw EXIF was embedded inside a PDF image stream, it is not verified as stripped.'
    );
  }

  if (before.isPortfolio) {
    limitations.push(
      'PDF Portfolio (/Collection) detected. Container metadata was cleaned, while individual portfolio sub-documents may retain their own internal metadata.'
    );
  }

  if (before.isDigitallySigned) {
    rows.push({
      field: 'Digital Signatures / Certification',
      original: `Detected (${before.signatureCount})`,
      cleaned: 'Invalidated by document rewrite',
      status: 'warning'
    });
    limitations.push(
      'Warning: Modifying a digitally signed PDF breaks its cryptographic signature hash.'
    );
  }

  if (before.incrementalUpdateCount > 0) {
    limitations.push(
      `Original PDF contained ${before.incrementalUpdateCount} incremental revision update(s). Full rewrite removed unreferenced metadata revisions, though document editing history forensics may still analyze structural differences.`
    );
  }

  const descriptiveClean =
    !after.hasInfoDict &&
    !after.hasXmpMetadata &&
    !after.hasPieceInfo &&
    !after.title &&
    !after.author &&
    !after.subject &&
    !after.keywords &&
    !after.creator &&
    !after.producer &&
    !after.creationDate &&
    !after.modificationDate &&
    after.pageCount === before.pageCount;

  const summaryNote = descriptiveClean
    ? `Verified clean: All Document Info, XMP metadata streams, and PieceInfo removed across ${after.pageCount} page(s) via full PDF rewrite.`
    : 'Partial cleaning completed: Some metadata entries or structural properties could not be removed or remain present.';

  return {
    isVerifiedClean: descriptiveClean,
    rows,
    limitations,
    summaryNote
  };
}

function truncate(str: string, maxLen: number): string {
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}
