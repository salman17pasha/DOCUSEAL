import {
  AnchoredBatch,
  LedgerVerificationResult,
  VerificationReceipt,
  buildReceiptFromBatch,
  findBatchContainingDocHash,
  verifyDocumentAgainstReceipt,
} from '../crypto/ledger';
import { hashFile } from '../crypto/sha256';
import {
  callHybridBackendAnalyze,
  mapBackendChecksToForensicChecks,
} from '../api/hybridAnalyzer';
import {
  extractPdfClientSignals,
  generateClientElaHeatmap,
  runClientCategoryRules,
} from './elaClient';
import { detectImageQrPayloads, runGovDocChecks } from './govDocChecks';
import { inspectImage } from './imageInspector';
import { inspectPdf } from './pdfInspector';
import {
  ForensicCheck,
  ForensicReport,
  OverallTriageStatus,
  PrecheckSignals,
  TriageBadgeStatus,
  TriageDistinctionItem,
} from './types';

function isPdfFile(file: File, bytes: Uint8Array): boolean {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return true;
  }
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  );
}

function isImageFile(file: File, bytes: Uint8Array): boolean {
  if (
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp' ||
    /\.(png|jpe?g|webp)$/i.test(file.name)
  ) {
    return true;
  }
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  return isJpeg || isPng || isWebp;
}

function attachRegionMetadata(check: ForensicCheck): ForensicCheck {
  if (check.region && check.bbox) return check;
  switch (check.id) {
    case 'pdf-timeline':
      return {
        ...check,
        region: 'Document Date Metadata / Header',
        bbox: { x: 6, y: 12, w: 56, h: 12 },
      };
    case 'pdf-software':
      return {
        ...check,
        region: 'PDF Producer / Creator Header',
        bbox: { x: 6, y: 4, w: 88, h: 9 },
      };
    case 'pdf-eof-revisions':
      return {
        ...check,
        region: 'PDF Byte Stream / Incremental Revisions',
        bbox: { x: 6, y: 74, w: 88, h: 16 },
      };
    case 'pdf-page-dimensions':
      return {
        ...check,
        region: 'Page Geometry & Margin Frame',
        bbox: { x: 5, y: 5, w: 90, h: 90 },
      };
    case 'image-software-signatures':
      return {
        ...check,
        region: 'EXIF / XMP Software Header',
        bbox: { x: 8, y: 6, w: 84, h: 16 },
      };
    case 'image-dimensions':
      return {
        ...check,
        region: 'Image Frame & Crop Bounds',
        bbox: { x: 4, y: 4, w: 92, h: 92 },
      };
    case 'image-compression':
      return {
        ...check,
        region: 'Pixel Compression / ELA Surface',
        bbox: { x: 10, y: 24, w: 80, h: 52 },
      };
    default:
      return {
        ...check,
        region: check.region || 'Document Body',
        bbox: check.bbox || { x: 8, y: 20, w: 84, h: 60 },
      };
  }
}

export async function analyzeDocument(
  file: File,
  providedReceipt?: VerificationReceipt | null,
  documentTypeHint: string = 'Auto-Detect'
): Promise<ForensicReport> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const sha256 = await hashFile(buffer);

  const isPdf = isPdfFile(file, bytes);
  const isImage = !isPdf && isImageFile(file, bytes);

  // Run local forensic inspection + backend hybrid API concurrently
  const backendPromise = callHybridBackendAnalyze(file, documentTypeHint);

  let checks: ForensicCheck[] = [];
  let details: ForensicReport['metadata']['details'] = null;
  let precheckSignals: PrecheckSignals = {
    fonts: [],
    urls: [],
    qrCodes: [],
    ocrExcerpt: '',
    elaHeatmapUrl: null,
    pagePreviewUrl: null,
    elaHotspots: [],
    elaMeanError: 0,
    elaNoiseVarianceScore: 0,
  };
  let benignEdits: TriageDistinctionItem[] = [];
  let fraudulentIndicators: TriageDistinctionItem[] = [];
  let documentType = documentTypeHint !== 'Auto-Detect' ? documentTypeHint : 'Certificate';

  if (isPdf) {
    const [pdfResult, pdfSignals] = await Promise.all([
      inspectPdf(bytes),
      extractPdfClientSignals(bytes),
    ]);
    checks = pdfResult.checks.map(attachRegionMetadata);
    details = pdfResult.metadata;
    precheckSignals = {
      ...precheckSignals,
      fonts: pdfSignals.fonts,
      urls: pdfSignals.urls,
      ocrExcerpt: pdfSignals.ocrExcerpt,
    };

    const fullText = `${pdfResult.metadata.title ?? ''} ${pdfResult.metadata.subject ?? ''} ${pdfSignals.ocrExcerpt}`;
    const catRules = runClientCategoryRules(fullText, file.name, documentTypeHint);
    documentType = catRules.documentType;
    checks.push(...catRules.extraChecks);
    benignEdits.push(...catRules.benignEdits);
    fraudulentIndicators.push(...catRules.fraudulentIndicators);

    const govResult = runGovDocChecks({
      fileName: file.name,
      documentTypeHint,
      ocrText: fullText,
      fonts: pdfSignals.fonts,
      urls: pdfSignals.urls,
      qrPayloads: pdfSignals.urls,
      isPdf: true,
      isImage: false,
      pdfBytes: bytes,
      pdfStreamsText: pdfSignals.decodedStreams,
    });
    if (govResult.detectedGovDoc && documentTypeHint === 'Auto-Detect') {
      documentType = 'Government ID / Aadhaar';
    }
    checks.push(...govResult.checks);
    benignEdits.push(...govResult.benignEdits);
    fraudulentIndicators.push(...govResult.fraudulentIndicators);
  } else if (isImage) {
    const [imageResult, elaOut, detectedQr] = await Promise.all([
      inspectImage(bytes, file.type),
      generateClientElaHeatmap(bytes, file.type),
      detectImageQrPayloads(bytes, file.type),
    ]);
    checks = imageResult.checks.map(attachRegionMetadata);
    details = imageResult.metadata;
    precheckSignals = {
      ...precheckSignals,
      qrCodes: detectedQr,
      elaHeatmapUrl: elaOut.elaHeatmapUrl,
      pagePreviewUrl: elaOut.pagePreviewUrl,
      elaHotspots: elaOut.hotspots,
      elaMeanError: elaOut.meanError,
      elaNoiseVarianceScore: elaOut.noiseVarianceScore,
    };

    if (elaOut.elaCheck) {
      checks.push(elaOut.elaCheck);
      if (elaOut.elaCheck.status === 'PASS') {
        benignEdits.push({
          title: 'Uniform Surface Noise / Clean ELA Profile',
          detail: `No localized Q=0.90 JPEG re-compression splice hotspots detected (variance score ${elaOut.noiseVarianceScore}).`,
          region: 'Full Image',
        });
      }
    }

    const catRules = runClientCategoryRules('', file.name, documentTypeHint);
    documentType = catRules.documentType;

    const govResult = runGovDocChecks({
      fileName: file.name,
      documentTypeHint,
      ocrText: detectedQr.join('\n'),
      fonts: [],
      urls: [],
      qrPayloads: detectedQr,
      isPdf: false,
      isImage: true,
    });
    if (govResult.detectedGovDoc && documentTypeHint === 'Auto-Detect') {
      documentType = 'Government ID / Aadhaar';
    }
    checks.push(...govResult.checks);
    benignEdits.push(...govResult.benignEdits);
    fraudulentIndicators.push(...govResult.fraudulentIndicators);
  } else {
    checks = [
      {
        id: 'unsupported-format',
        title: 'File Format Inspection',
        status: 'WARN',
        region: 'File Header',
        bbox: { x: 8, y: 10, w: 84, h: 16 },
        explanation:
          'Deep structural forensics are tailored for PDF, PNG, and JPG files. SHA-256 hashing and Merkle proof verification still work for any file type.',
        reviewerAction:
          'Convert or obtain an original PDF/PNG/JPG if visual metadata triage is required.',
      },
    ];
  }

  // Merge Python FastAPI Hybrid Backend results if available
  const backendResult = await backendPromise;
  let hybridEngineSource: ForensicReport['hybridEngineSource'] = 'LOCAL_BROWSER_HYBRID';

  if (backendResult) {
    hybridEngineSource = backendResult.engine;
    documentType = backendResult.llm_result.document_type || documentType;

    precheckSignals = {
      fonts: backendResult.prechecks.fonts.length
        ? backendResult.prechecks.fonts
        : precheckSignals.fonts,
      urls: backendResult.prechecks.urls.length
        ? backendResult.prechecks.urls
        : precheckSignals.urls,
      qrCodes:
        backendResult.prechecks.qr_codes && backendResult.prechecks.qr_codes.length > 0
          ? backendResult.prechecks.qr_codes
          : precheckSignals.qrCodes,
      ocrExcerpt: backendResult.prechecks.ocr_text_excerpt || precheckSignals.ocrExcerpt,
      elaHeatmapUrl:
        backendResult.prechecks.ela_heatmap_data_url || precheckSignals.elaHeatmapUrl,
      pagePreviewUrl:
        backendResult.prechecks.page_preview_data_url || precheckSignals.pagePreviewUrl,
      elaHotspots: backendResult.prechecks.ela_hotspots ?? precheckSignals.elaHotspots,
      elaMeanError: backendResult.prechecks.ela_mean_error ?? precheckSignals.elaMeanError,
      elaNoiseVarianceScore: precheckSignals.elaNoiseVarianceScore,
    };

    if (backendResult.llm_result.checks.length > 0) {
      const llmChecks = mapBackendChecksToForensicChecks(backendResult.llm_result.checks);
      const existingTitles = new Set(checks.map((c) => c.title.toLowerCase()));
      for (const lc of llmChecks) {
        if (!existingTitles.has(lc.title.toLowerCase())) {
          checks.push(lc);
        }
      }
    }

    if (backendResult.llm_result.benign_edits?.length) {
      benignEdits = backendResult.llm_result.benign_edits;
    }
    if (backendResult.llm_result.fraudulent_indicators?.length) {
      fraudulentIndicators = backendResult.llm_result.fraudulent_indicators;
    }
  }

  // Build benign vs fraud breakdown from deterministic flags if empty
  for (const ch of checks) {
    if (ch.status === 'FLAG') {
      const alreadyListed = fraudulentIndicators.some((f) => f.title === ch.title);
      if (!alreadyListed) {
        fraudulentIndicators.push({
          title: ch.title,
          detail: ch.explanation,
          region: ch.region,
        });
      }
    }
  }
  if (benignEdits.length === 0) {
    benignEdits.push({
      title: 'No Confounding Benign Noise Flagged',
      detail:
        'Normal scanner grain, file timestamps, and legitimate layout elements are separated from critical fraud signals.',
      region: 'Document Body',
    });
  }

  // Cryptographic SHA-256 & Merkle Proof Verification (always client-side Web Crypto!)
  let effectiveReceipt: VerificationReceipt | null = providedReceipt ?? null;
  let ledgerVerification: LedgerVerificationResult | null = null;
  let autoMatchedBatch: AnchoredBatch | null = null;

  if (!effectiveReceipt) {
    const ledgerMatch = findBatchContainingDocHash(sha256);
    if (ledgerMatch) {
      autoMatchedBatch = ledgerMatch.batch;
      effectiveReceipt = await buildReceiptFromBatch(
        ledgerMatch.batch,
        sha256,
        ledgerMatch.batch.leaves[ledgerMatch.leafIndex]?.fileName
      );
    }
  }

  if (effectiveReceipt) {
    ledgerVerification = await verifyDocumentAgainstReceipt(sha256, effectiveReceipt);

    if (!ledgerVerification.docHashMatchesReceipt || !ledgerVerification.merkleProofValid) {
      const msg = `Hash mismatch! This file’s SHA-256 (${sha256.slice(0, 12)}…) does NOT match the Verification Receipt (${effectiveReceipt.docHash.slice(0, 12)}…) or its Merkle inclusion proof for "${effectiveReceipt.batchLabel}". Even a single edited character or re-save breaks the cryptographic seal.`;
      checks.unshift({
        id: 'crypto-merkle-seal',
        title: 'Cryptographic SHA-256 & Merkle Seal',
        status: 'FLAG',
        region: 'Whole-Document Cryptographic Seal',
        bbox: { x: 4, y: 4, w: 92, h: 92 },
        explanation: msg,
        reviewerAction:
          'Reject this file as altered relative to the sealed batch, and ask the issuer to re-verify or re-issue.',
        source: 'crypto',
      });
      fraudulentIndicators.unshift({
        title: 'SHA-256 & Merkle Proof Mismatch',
        detail: msg,
        region: 'Whole-Document Cryptographic Seal',
      });
    } else if (!ledgerVerification.merkleRootMatchesLedger) {
      checks.unshift({
        id: 'crypto-merkle-seal',
        title: 'Cryptographic SHA-256 & Merkle Seal',
        status: 'WARN',
        region: 'Whole-Document Cryptographic Seal',
        bbox: { x: 4, y: 4, w: 92, h: 92 },
        explanation: `The file’s SHA-256 and Merkle proof mathematically resolve to root ${effectiveReceipt.merkleRoot.slice(0, 12)}…, which is valid inside the receipt, but Batch "${effectiveReceipt.batchId}" is not currently anchored in this browser’s local ledger.`,
        reviewerAction:
          'Confirm the Merkle Root directly with the issuer’s public registry or anchor the batch in Batch Issuer & Seal.',
        source: 'crypto',
      });
    } else {
      checks.unshift({
        id: 'crypto-merkle-seal',
        title: 'Cryptographic SHA-256 & Merkle Seal',
        status: 'PASS',
        region: 'Whole-Document Cryptographic Seal',
        bbox: { x: 4, y: 4, w: 92, h: 92 },
        explanation: `Exact byte-for-byte SHA-256 match and valid Merkle inclusion proof verified against anchored ledger batch "${effectiveReceipt.batchLabel}" (${effectiveReceipt.batchId}) issued by ${effectiveReceipt.issuerName}.`,
        reviewerAction:
          'Cryptographic integrity is confirmed. Complete a standard check that the named recipient matches your applicant.',
        source: 'crypto',
      });
    }
  } else {
    checks.unshift({
      id: 'crypto-merkle-seal',
      title: 'Cryptographic SHA-256 & Merkle Seal',
      status: 'WARN',
      region: 'Cryptographic Anchor Slot',
      bbox: { x: 6, y: 80, w: 88, h: 14 },
      explanation:
        'No Verification Receipt was provided, and this file’s SHA-256 hash was not found in the local anchored batch ledger. Forensic checks can still flag editing artifacts, but cannot prove institutional origin on their own.',
      reviewerAction:
        'If the issuer supplied a .json Verification Receipt, load it above for cryptographic proof.',
      source: 'crypto',
    });
  }

  const hasFlag = checks.some((c) => c.status === 'FLAG');
  const hasWarn = checks.some((c) => c.status === 'WARN');

  let overallStatus: OverallTriageStatus;
  let triageStatus: TriageBadgeStatus;
  let summaryHeadline: string;

  if (hasFlag) {
    overallStatus = 'TAMPERING_INDICATORS_FOUND';
    triageStatus = 'HIGH_RISK';
    const flagCount = checks.filter((c) => c.status === 'FLAG').length;
    summaryHeadline =
      ledgerVerification && (!ledgerVerification.docHashMatchesReceipt || !ledgerVerification.merkleProofValid)
        ? 'High risk — document failed cryptographic SHA-256 & Merkle seal verification.'
        : `High risk — ${flagCount} tampering indicator${flagCount > 1 ? 's' : ''} flagged for manual investigation.`;
  } else if (hasWarn) {
    overallStatus = 'NEEDS_MANUAL_REVIEW';
    triageStatus = 'NEEDS_MANUAL_VERIFICATION';
    summaryHeadline =
      'Needs manual verification — no definitive fraud flags, but missing cryptographic anchor or minor metadata warnings require human confirmation.';
  } else {
    overallStatus = 'VERIFIED_ORIGINAL';
    triageStatus = 'LIKELY_AUTHENTIC';
    summaryHeadline =
      'Likely authentic — cryptographic SHA-256 & Merkle ledger seal confirmed with clean forensic checks.';
  }

  const reviewerSummary =
    backendResult?.llm_result.reviewer_summary && !hasFlag
      ? backendResult.llm_result.reviewer_summary
      : summaryHeadline;

  return {
    overallStatus,
    triageStatus,
    documentType,
    summaryHeadline,
    reviewerSummary,
    hybridEngineSource,
    checks,
    benignEdits,
    fraudulentIndicators,
    precheckSignals,
    metadata: {
      fileName: file.name,
      fileSizeBytes: file.size,
      mimeType: file.type || (details?.kind === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
      sha256,
      analyzedAt: new Date().toISOString(),
      details,
    },
    receipt: effectiveReceipt,
    ledgerVerification,
    autoMatchedBatch,
  };
}
