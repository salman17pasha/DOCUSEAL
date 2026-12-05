import { AnchoredBatch, LedgerVerificationResult, VerificationReceipt } from '../crypto/ledger';

export type OverallTriageStatus =
  | 'VERIFIED_ORIGINAL'
  | 'NEEDS_MANUAL_REVIEW'
  | 'TAMPERING_INDICATORS_FOUND';

export type TriageBadgeStatus =
  | 'LIKELY_AUTHENTIC'
  | 'NEEDS_MANUAL_VERIFICATION'
  | 'HIGH_RISK';

export type DocumentCategory =
  | 'Auto-Detect'
  | 'Government ID / Aadhaar'
  | 'Certificate'
  | 'Invoice'
  | 'Offer Letter'
  | 'Approval Document';

export type ForensicCheckStatus = 'PASS' | 'WARN' | 'FLAG';

export interface RegionBBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ForensicCheck {
  id: string;
  title: string;
  status: ForensicCheckStatus;
  explanation: string;
  reviewerAction: string;
  region?: string;
  bbox?: RegionBBox;
  source?: 'forensic' | 'crypto' | 'hybrid-llm';
}

export interface PdfMetadataSummary {
  kind: 'pdf';
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modificationDate?: string;
  pageCount: number;
  eofCount: number;
  pageSizes: { page: number; widthPt: number; heightPt: number }[];
}

export interface ImageMetadataSummary {
  kind: 'image';
  format: 'JPEG' | 'PNG' | 'UNKNOWN';
  width: number;
  height: number;
  aspectRatio: string;
  bytesPerPixel: number;
  detectedSoftware: string[];
  hasExifData: boolean;
  markerSummary: string;
}

export interface DocumentMetadata {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  sha256: string;
  analyzedAt: string;
  details: PdfMetadataSummary | ImageMetadataSummary | null;
}

export interface TriageDistinctionItem {
  title: string;
  detail: string;
  region?: string;
}

export interface ElaHotspot {
  x: number;
  y: number;
  w: number;
  h: number;
  intensity: number;
  zScore?: number;
  quadrant?: string;
}

export interface PrecheckSignals {
  fonts: string[];
  urls: string[];
  qrCodes: string[];
  ocrExcerpt: string;
  elaHeatmapUrl?: string | null;
  pagePreviewUrl?: string | null;
  elaHotspots?: ElaHotspot[];
  elaMeanError?: number;
  elaNoiseVarianceScore?: number;
}

export interface ForensicReport {
  overallStatus: OverallTriageStatus;
  triageStatus: TriageBadgeStatus;
  documentType: string;
  summaryHeadline: string;
  reviewerSummary: string;
  hybridEngineSource:
    | 'PYTHON_FASTAPI_LLM'
    | 'PYTHON_FASTAPI_DETERMINISTIC'
    | 'LOCAL_BROWSER_HYBRID';
  checks: ForensicCheck[];
  benignEdits: TriageDistinctionItem[];
  fraudulentIndicators: TriageDistinctionItem[];
  precheckSignals: PrecheckSignals;
  metadata: DocumentMetadata;
  receipt?: VerificationReceipt | null;
  ledgerVerification?: LedgerVerificationResult | null;
  autoMatchedBatch?: AnchoredBatch | null;
}
