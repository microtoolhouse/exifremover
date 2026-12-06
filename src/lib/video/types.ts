export type VideoContainerFormat = 'mp4' | 'mov' | 'mkv' | 'webm' | 'avi' | 'unknown';

export interface VideoStreamInfo {
  codec?: string;
  width?: number;
  height?: number;
  frameRate?: number;
  bitrateKbps?: number;
  aspectRatio?: string;
  rotation?: number;
  colourInfo?: string;
}

export interface AudioStreamInfo {
  codec?: string;
  sampleRate?: number;
  channels?: number;
  language?: string;
  trackTitle?: string;
}

export interface VideoMetadataSummary {
  format: VideoContainerFormat;
  containerLabel: string;
  fileSize: number;
  durationSeconds?: number;
  creationDate?: string;
  modificationDate?: string;
  title?: string;
  description?: string;
  comment?: string;
  copyright?: string;
  encoder?: string;
  software?: string;
  gpsLocation?: string;
  deviceInfo?: string;
  videoStreams: VideoStreamInfo[];
  audioStreams: AudioStreamInfo[];
  subtitleTrackCount: number;
  telemetryTrackDetected: boolean;
  hasAttachments: boolean;
  hasDescriptiveMetadata: boolean;
  rawTags: Record<string, string>;
  detectedMetadataAtoms: string[];
  inspected: boolean;
  inspectionError?: string;
}

export type VideoVerificationRowStatus =
  | 'verified'
  | 'removed'
  | 'clean'
  | 'retained'
  | 'unsupported';

export interface VideoVerificationRow {
  property: string;
  original: string;
  cleaned: string;
  status: VideoVerificationRowStatus;
}

export interface VideoVerificationReport {
  isVerifiedClean: boolean;
  rows: VideoVerificationRow[];
  limitations: string[];
  summaryNote: string;
}

export type VideoProcessingStatus =
  | 'queued'
  | 'inspecting'
  | 'cleaning'
  | 'verifying'
  | 'verified_success'
  | 'error';

export interface ProcessedVideoItem {
  id: string;
  file?: File;
  name: string;
  originalSize: number;
  cleanedSize: number;
  cleanedBlob?: Blob;
  cleanedUrl?: string;
  status: VideoProcessingStatus;
  errorMessage?: string;
  warningMessage?: string;
  beforeMetadata: VideoMetadataSummary;
  afterMetadata?: VideoMetadataSummary;
  verification?: VideoVerificationReport;
}
