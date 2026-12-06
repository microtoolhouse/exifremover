export type SupportedFormat = 'jpeg' | 'png' | 'webp' | 'gif' | 'unknown';

export interface DetectedMetadataSummary {
  hasGps: boolean;
  hasCamera: boolean;
  hasDate: boolean;
  hasExif: boolean;
  hasIptc: boolean;
  hasXmp: boolean;
  hasTextComments: boolean;
  gpsDetails?: {
    latitude?: number;
    longitude?: number;
    altitude?: number;
  };
  cameraDetails?: {
    make?: string;
    model?: string;
    lens?: string;
    software?: string;
  };
  dateTime?: string;
  orientation?: number;
  totalFieldsCount: number;
  rawTags: Record<string, any>;
}

export interface VerificationReport {
  isVerifiedClean: boolean;
  gpsStatus: 'removed' | 'clean' | 'retained_error';
  cameraStatus: 'removed' | 'clean' | 'retained_error';
  dateStatus: 'removed' | 'clean' | 'retained_error';
  exifStatus: 'removed' | 'clean' | 'retained_error';
  iptcStatus: 'removed' | 'clean' | 'retained_error';
  xmpStatus: 'removed' | 'clean' | 'retained_error';
  commentsStatus: 'removed' | 'clean' | 'retained_error';
  remainingTagsCount: number;
  verificationNotes: string;
}

export type ProcessingStatus = 
  | 'queued' 
  | 'reading_metadata' 
  | 'processing' 
  | 'verifying' 
  | 'verified_success' 
  | 'error';

export interface ProcessedItem {
  id: string;
  file: File;
  name: string;
  format: SupportedFormat;
  originalSize: number;
  cleanedSize: number;
  cleanedBlob?: Blob;
  previewUrl: string;
  thumbUrl?: string;
  cleanedUrl?: string;
  status: ProcessingStatus;
  errorMessage?: string;
  beforeMetadata: DetectedMetadataSummary;
  afterMetadata?: DetectedMetadataSummary;
  verification?: VerificationReport;
  methodUsed?: 'lossless_binary_strip' | 'orientation_normalized_strip';
  width?: number;
  height?: number;
}
