export interface PdfMetadataSummary {
  pdfVersion?: string;
  pageCount: number;
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modificationDate?: string;
  language?: string;
  customInfoKeys: Record<string, string>;
  hasInfoDict: boolean;
  hasXmpMetadata: boolean;
  xmpSummary: Record<string, string>;
  xmpStreamCount: number;
  hasPieceInfo: boolean;
  isEncrypted: boolean;
  isDigitallySigned: boolean;
  signatureCount: number;
  hasForms: boolean;
  formFieldCount: number;
  hasAttachments: boolean;
  attachmentNames: string[];
  hasAnnotations: boolean;
  annotationCount: number;
  isPortfolio: boolean;
  hasEmbeddedImages: boolean;
  embeddedImageCount: number;
  incrementalUpdateCount: number;
  inspected: boolean;
  inspectionError?: string;
  detectedFieldsCount: number;
}

export type PdfVerificationRowStatus =
  | 'removed'
  | 'clean'
  | 'retained'
  | 'unsupported'
  | 'warning';

export interface PdfVerificationRow {
  field: string;
  original: string;
  cleaned: string;
  status: PdfVerificationRowStatus;
}

export interface PdfVerificationReport {
  isVerifiedClean: boolean;
  rows: PdfVerificationRow[];
  limitations: string[];
  summaryNote: string;
}

export type PdfProcessingStatus =
  | 'queued'
  | 'inspecting'
  | 'awaiting_signature_confirmation'
  | 'cleaning'
  | 'verifying'
  | 'verified_success'
  | 'error';

export interface ProcessedPdfItem {
  id: string;
  file?: File;
  name: string;
  originalSize: number;
  cleanedSize: number;
  cleanedBlob?: Blob;
  cleanedUrl?: string;
  status: PdfProcessingStatus;
  errorMessage?: string;
  warningMessage?: string;
  beforeMetadata: PdfMetadataSummary;
  afterMetadata?: PdfMetadataSummary;
  verification?: PdfVerificationReport;
  allowSignedModification?: boolean;
}
