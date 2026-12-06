import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFArray,
  PDFString,
  PDFHexString,
  PDFRawStream,
  PDFStream
} from 'pdf-lib';
import type { PdfMetadataSummary } from './types.ts';

const STANDARD_INFO_KEYS = new Set([
  'Title',
  'Author',
  'Subject',
  'Keywords',
  'Creator',
  'Producer',
  'CreationDate',
  'ModDate',
  'Trapped'
]);

function decodePdfStringValue(val: unknown): string | undefined {
  if (!val) return undefined;
  if (val instanceof PDFString) {
    return val.decodeText().trim() || undefined;
  }
  if (val instanceof PDFHexString) {
    return val.decodeText().trim() || undefined;
  }
  if (val instanceof PDFName) {
    return val.decodeText().trim() || undefined;
  }
  return undefined;
}

function formatDateSafe(d: Date | undefined): string | undefined {
  if (!d || Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
}

function parseXmpTags(xmlText: string): Record<string, string> {
  const found: Record<string, string> = {};
  const tagPatterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'dc:title', regex: /<dc:title[^>]*>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/i },
    { label: 'dc:creator', regex: /<dc:creator[^>]*>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/i },
    { label: 'dc:description', regex: /<dc:description[^>]*>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/i },
    { label: 'xmp:CreatorTool', regex: /<(?:xmp|xap):CreatorTool[^>]*>([\s\S]*?)<\/(?:xmp|xap):CreatorTool>|(?:xmp|xap):CreatorTool=["']([^"']*)["']/i },
    { label: 'xmp:CreateDate', regex: /<(?:xmp|xap):CreateDate[^>]*>([\s\S]*?)<\/(?:xmp|xap):CreateDate>|(?:xmp|xap):CreateDate=["']([^"']*)["']/i },
    { label: 'xmp:ModifyDate', regex: /<(?:xmp|xap):ModifyDate[^>]*>([\s\S]*?)<\/(?:xmp|xap):ModifyDate>|(?:xmp|xap):ModifyDate=["']([^"']*)["']/i },
    { label: 'pdf:Producer', regex: /<pdf:Producer[^>]*>([\s\S]*?)<\/pdf:Producer>|pdf:Producer=["']([^"']*)["']/i },
    { label: 'pdf:Keywords', regex: /<pdf:Keywords[^>]*>([\s\S]*?)<\/pdf:Keywords>|pdf:Keywords=["']([^"']*)["']/i },
    { label: 'xmpMM:DocumentID', regex: /<xmpMM:DocumentID[^>]*>([\s\S]*?)<\/xmpMM:DocumentID>|xmpMM:DocumentID=["']([^"']*)["']/i }
  ];

  for (const p of tagPatterns) {
    const m = xmlText.match(p.regex);
    const val = (m?.[1] || m?.[2] || '').replace(/\s+/g, ' ').trim();
    if (val) {
      found[p.label] = val;
    }
  }

  return found;
}

/**
 * Inspects a PDF buffer to extract version, Document Information Dictionary,
 * XMP metadata streams, signatures, forms, attachments, annotations, and structural features.
 */
export async function inspectPdfBuffer(buffer: ArrayBuffer): Promise<PdfMetadataSummary> {
  const bytes = new Uint8Array(buffer);
  const baseSummary: PdfMetadataSummary = {
    pageCount: 0,
    customInfoKeys: {},
    hasInfoDict: false,
    hasXmpMetadata: false,
    xmpSummary: {},
    xmpStreamCount: 0,
    hasPieceInfo: false,
    isEncrypted: false,
    isDigitallySigned: false,
    signatureCount: 0,
    hasForms: false,
    formFieldCount: 0,
    hasAttachments: false,
    attachmentNames: [],
    hasAnnotations: false,
    annotationCount: 0,
    isPortfolio: false,
    hasEmbeddedImages: false,
    embeddedImageCount: 0,
    incrementalUpdateCount: 0,
    inspected: false,
    detectedFieldsCount: 0
  };

  if (bytes.byteLength < 8) {
    return {
      ...baseSummary,
      inspectionError: 'File is too small or empty to be a valid PDF document.'
    };
  }

  // Check %PDF- header within first 1024 bytes per PDF specification
  const headerSlice = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(1024, bytes.byteLength)));
  const versionMatch = headerSlice.match(/%PDF-(\d+\.\d+)/);
  if (!versionMatch) {
    return {
      ...baseSummary,
      inspectionError: 'Invalid PDF header. This file does not appear to be a valid PDF document.'
    };
  }
  baseSummary.pdfVersion = versionMatch[1];

  // Count %%EOF markers to identify incremental updates (skip scanning inside huge binary streams via latin1 regex on chunks if very large)
  let eofCount = 0;
  const fullLatin1 = new TextDecoder('latin1').decode(bytes);
  const eofMatches = fullLatin1.match(/%%EOF/g);
  if (eofMatches) {
    eofCount = eofMatches.length;
  }
  baseSummary.incrementalUpdateCount = Math.max(0, eofCount - 1);

  try {
    const pdfDoc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      ignoreEncryption: false
    });

    baseSummary.inspected = true;
    baseSummary.pageCount = pdfDoc.getPageCount();

    // 1. Document Information Dictionary (/Info)
    const infoRef = pdfDoc.context.trailerInfo.Info;
    if (infoRef) {
      const infoObj = pdfDoc.context.lookup(infoRef);
      if (infoObj instanceof PDFDict) {
        baseSummary.hasInfoDict = infoObj.entries().length > 0;

        for (const [keyName, rawVal] of infoObj.entries()) {
          const key = keyName.decodeText();
          if (!STANDARD_INFO_KEYS.has(key)) {
            const decoded = decodePdfStringValue(pdfDoc.context.lookup(rawVal));
            if (decoded) {
              baseSummary.customInfoKeys[key] = decoded;
            }
          }
        }
      }
    }

    baseSummary.title = pdfDoc.getTitle() || undefined;
    baseSummary.author = pdfDoc.getAuthor() || undefined;
    baseSummary.subject = pdfDoc.getSubject() || undefined;
    baseSummary.keywords = pdfDoc.getKeywords() || undefined;
    baseSummary.creator = pdfDoc.getCreator() || undefined;
    baseSummary.producer = pdfDoc.getProducer() || undefined;
    baseSummary.creationDate = formatDateSafe(pdfDoc.getCreationDate());
    baseSummary.modificationDate = formatDateSafe(pdfDoc.getModificationDate());

    // 2. Document Language (/Lang in Catalog)
    const langVal = pdfDoc.catalog.get(PDFName.of('Lang'));
    if (langVal) {
      baseSummary.language = decodePdfStringValue(pdfDoc.context.lookup(langVal));
    }

    // 3. Portfolio check (/Collection in Catalog)
    if (pdfDoc.catalog.has(PDFName.of('Collection'))) {
      baseSummary.isPortfolio = true;
    }

    // 4. PieceInfo on Catalog
    if (pdfDoc.catalog.has(PDFName.of('PieceInfo'))) {
      baseSummary.hasPieceInfo = true;
    }

    // 5. Catalog Perms (Certification / Usage Rights)
    const permsObj = pdfDoc.catalog.lookupMaybe(PDFName.of('Perms'), PDFDict);
    if (permsObj && (permsObj.has(PDFName.of('DocMDP')) || permsObj.has(PDFName.of('UR3')))) {
      baseSummary.isDigitallySigned = true;
      baseSummary.signatureCount++;
    }

    // 6. Attachments (/Names -> /EmbeddedFiles)
    const namesDict = pdfDoc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
    if (namesDict) {
      const embeddedFiles = namesDict.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
      if (embeddedFiles) {
        baseSummary.hasAttachments = true;
        const namesArr = embeddedFiles.lookupMaybe(PDFName.of('Names'), PDFArray);
        if (namesArr) {
          for (let i = 0; i < namesArr.size(); i += 2) {
            const nameStr = decodePdfStringValue(namesArr.get(i));
            if (nameStr) baseSummary.attachmentNames.push(nameStr);
          }
        }
      }
    }

    // 7. Forms (/AcroForm)
    if (pdfDoc.catalog.has(PDFName.of('AcroForm'))) {
      try {
        const form = pdfDoc.getForm();
        const fields = form.getFields();
        baseSummary.hasForms = true;
        baseSummary.formFieldCount = fields.length;
      } catch {
        baseSummary.hasForms = true;
      }
    }

    // 8. Scan Pages for Annotations and PieceInfo
    const pages = pdfDoc.getPages();
    for (const page of pages) {
      if (page.node.has(PDFName.of('PieceInfo'))) {
        baseSummary.hasPieceInfo = true;
      }
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      if (annots) {
        baseSummary.hasAnnotations = true;
        baseSummary.annotationCount += annots.size();
      }
    }

    // 9. Enumerate indirect objects for XMP Metadata streams, Digital Signatures, and Embedded Images
    for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFDict) {
        const typeName = obj.get(PDFName.of('Type'));
        const subtypeName = obj.get(PDFName.of('Subtype'));
        const ftName = obj.get(PDFName.of('FT'));

        if (
          (typeName instanceof PDFName && typeName.decodeText() === 'Sig') ||
          (ftName instanceof PDFName && ftName.decodeText() === 'Sig') ||
          obj.has(PDFName.of('ByteRange'))
        ) {
          baseSummary.isDigitallySigned = true;
          baseSummary.signatureCount++;
        }

        if (subtypeName instanceof PDFName && subtypeName.decodeText() === 'Image') {
          baseSummary.hasEmbeddedImages = true;
          baseSummary.embeddedImageCount++;
        }

        if (subtypeName instanceof PDFName && subtypeName.decodeText() === 'FileAttachment') {
          baseSummary.hasAttachments = true;
        }
      } else if (obj instanceof PDFStream) {
        const dict = obj.dict;
        const typeName = dict.get(PDFName.of('Type'));
        const subtypeName = dict.get(PDFName.of('Subtype'));

        if (typeName instanceof PDFName && typeName.decodeText() === 'Metadata') {
          baseSummary.hasXmpMetadata = true;
          baseSummary.xmpStreamCount++;

          if (obj instanceof PDFRawStream && !dict.has(PDFName.of('Filter'))) {
            try {
              const xmlText = new TextDecoder('utf-8', { fatal: false }).decode(obj.contents);
              const parsedTags = parseXmpTags(xmlText);
              baseSummary.xmpSummary = { ...baseSummary.xmpSummary, ...parsedTags };
            } catch {
              // Ignore malformed XML text
            }
          }
        }

        if (subtypeName instanceof PDFName && subtypeName.decodeText() === 'Image') {
          baseSummary.hasEmbeddedImages = true;
          baseSummary.embeddedImageCount++;
        }
      }
    }

    // Also inspect catalog /Metadata explicitly if referenced
    if (pdfDoc.catalog.has(PDFName.of('Metadata'))) {
      baseSummary.hasXmpMetadata = true;
      if (baseSummary.xmpStreamCount === 0) baseSummary.xmpStreamCount = 1;
    }

    // Calculate total detected descriptive metadata fields
    let count = 0;
    if (baseSummary.title) count++;
    if (baseSummary.author) count++;
    if (baseSummary.subject) count++;
    if (baseSummary.keywords) count++;
    if (baseSummary.creator) count++;
    if (baseSummary.producer) count++;
    if (baseSummary.creationDate) count++;
    if (baseSummary.modificationDate) count++;
    count += Object.keys(baseSummary.customInfoKeys).length;
    if (baseSummary.hasXmpMetadata) count += Math.max(1, Object.keys(baseSummary.xmpSummary).length);
    if (baseSummary.hasPieceInfo) count++;
    baseSummary.detectedFieldsCount = count;

    return baseSummary;
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    const isEncrypted =
      /encrypted/i.test(msg) ||
      /password/i.test(msg) ||
      fullLatin1.includes('/Encrypt');

    if (isEncrypted) {
      return {
        ...baseSummary,
        isEncrypted: true,
        inspected: false,
        inspectionError:
          'This PDF is encrypted or password-protected. Unlock the file before removing metadata.'
      };
    }

    return {
      ...baseSummary,
      inspected: false,
      inspectionError:
        'Unable to parse PDF structure cleanly. The file may be corrupted or use an unsupported PDF syntax.'
    };
  }
}
