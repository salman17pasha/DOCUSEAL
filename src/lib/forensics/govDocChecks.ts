import { ForensicCheck, TriageDistinctionItem } from './types';

// Official Dihedral Group D5 Verhoeff Tables (used by UIDAI for 12-digit Aadhaar checksums)
const VERHOEFF_D: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const VERHOEFF_INV: readonly number[] = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/**
 * Validates any numeric string (such as a 12-digit Aadhaar ID) with the Verhoeff checksum.
 */
export function verifyVerhoeff(numStr: string): boolean {
  const digits = numStr.replace(/[\s-]+/g, '');
  if (!/^\d+$/.test(digits) || digits.length < 2) return false;

  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    const digit = parseInt(reversed[i], 10);
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

/**
 * Computes the Verhoeff check digit for an 11-digit base Aadhaar sequence (utility/testing).
 */
export function computeVerhoeffCheckDigit(baseDigits: string): string {
  const clean = baseDigits.replace(/[\s-]+/g, '');
  let c = 0;
  const reversed = clean.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    const digit = parseInt(reversed[i], 10);
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][digit]];
  }
  return String(VERHOEFF_INV[c]);
}

function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

/**
 * Attempts browser-native QR code detection (BarcodeDetector) on uploaded images.
 * Safely returns [] when unavailable or unsupported.
 */
export async function detectImageQrPayloads(
  bytes: Uint8Array,
  mimeType: string
): Promise<string[]> {
  if (typeof window === 'undefined' || typeof createImageBitmap === 'undefined') {
    return [];
  }
  const Detector = (
    window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => {
        detect: (src: ImageBitmap) => Promise<{ rawValue?: string }[]>;
      };
    }
  ).BarcodeDetector;

  if (!Detector) return [];

  try {
    const safeSlice = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([safeSlice], { type: mimeType || 'image/jpeg' });
    const bitmap = await createImageBitmap(blob);
    try {
      const detector = new Detector({ formats: ['qr_code'] });
      const results = await detector.detect(bitmap);
      const out = new Set<string>();
      for (const item of results) {
        const val = item.rawValue?.trim();
        if (val) out.add(val);
      }
      return Array.from(out);
    } finally {
      bitmap.close();
    }
  } catch {
    return [];
  }
}

export interface GovDocChecksInput {
  fileName: string;
  documentTypeHint: string;
  ocrText: string;
  fonts: string[];
  urls: string[];
  qrPayloads: string[];
  isPdf: boolean;
  isImage: boolean;
  pdfBytes?: Uint8Array;
  pdfStreamsText?: string[];
}

export interface GovDocChecksOutput {
  checks: ForensicCheck[];
  benignEdits: TriageDistinctionItem[];
  fraudulentIndicators: TriageDistinctionItem[];
  detectedGovDoc: boolean;
}

const GOV_KEYWORDS_REGEX =
  /\b(aadhaar|aadhar|uidai|unique identification|government of india|income tax department|permanent account number|pan\s*card|enrolment\s*no|vid\s*:|dob\s*:|year of birth)\b/i;

const AADHAAR_CANDIDATE_REGEX = /(?<!\d)(\d{4}[\s-]?\d{4}[\s-]?\d{4})(?!\d)/g;
const MASKED_AADHAAR_REGEX = /(?:\*{4}|X{4}|x{4})[\s-]?(?:\*{4}|X{4}|x{4})[\s-]?(\d{4})\b/;
const PAN_FORMAT_REGEX = /\b([A-Z]{5}\d{4}[A-Z])\b/g;

function maskAadhaarDisplay(digits: string): string {
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

/**
 * Deterministic Government ID, Aadhaar Verhoeff checksum, QR-vs-text consistency,
 * and hidden PDF overlay / DPI mismatch analyzer.
 */
export function runGovDocChecks(input: GovDocChecksInput): GovDocChecksOutput {
  const {
    fileName,
    documentTypeHint,
    ocrText,
    fonts,
    qrPayloads,
    isPdf,
    pdfBytes,
    pdfStreamsText = [],
  } = input;

  const checks: ForensicCheck[] = [];
  const benignEdits: TriageDistinctionItem[] = [];
  const fraudulentIndicators: TriageDistinctionItem[] = [];

  const combinedText = `${fileName}\n${ocrText}`;
  const isGovHint =
    documentTypeHint === 'Government ID / Aadhaar' || GOV_KEYWORDS_REGEX.test(combinedText);

  // 1. 12-Digit Aadhaar Formatting & Verhoeff Checksum Validation
  const aadhaarMatches: string[] = [];
  AADHAAR_CANDIDATE_REGEX.lastIndex = 0;
  let am: RegExpExecArray | null;
  while ((am = AADHAAR_CANDIDATE_REGEX.exec(ocrText)) !== null) {
    const cleanDigits = am[1].replace(/[\s-]+/g, '');
    if (cleanDigits.length === 12 && !aadhaarMatches.includes(cleanDigits)) {
      aadhaarMatches.push(cleanDigits);
    }
  }

  const maskedMatch = MASKED_AADHAAR_REGEX.exec(ocrText);

  if (aadhaarMatches.length > 0) {
    const invalidLeading = aadhaarMatches.filter((d) => d.startsWith('0') || d.startsWith('1'));
    const failedVerhoeff = aadhaarMatches.filter((d) => !verifyVerhoeff(d));
    const validVerhoeff = aadhaarMatches.filter(
      (d) => !d.startsWith('0') && !d.startsWith('1') && verifyVerhoeff(d)
    );

    if (invalidLeading.length > 0 || failedVerhoeff.length > 0) {
      const sampleBad = invalidLeading[0] ?? failedVerhoeff[0];
      const reason = invalidLeading.includes(sampleBad)
        ? `Candidate 12-digit number (${maskAadhaarDisplay(sampleBad)}) starts with '${sampleBad[0]}', whereas valid UIDAI Aadhaar numbers never start with 0 or 1, and/or fails Verhoeff parity.`
        : `Candidate 12-digit Aadhaar ID (${maskAadhaarDisplay(sampleBad)}) failed the official UIDAI Verhoeff checksum algorithm—a reliable indicator of a subtle single-digit typo or invisible numeric alteration.`;

      checks.push({
        id: 'gov-aadhaar-verhoeff',
        title: 'Aadhaar 12-Digit Format & Verhoeff Checksum',
        status: 'FLAG',
        region: '12-Digit Aadhaar Number Field',
        bbox: { x: 14, y: 66, w: 72, h: 16 },
        explanation: reason,
        reviewerAction:
          'Treat this number change as a high-priority tampering indicator and manually verify the holder’s ID by scanning the Secure QR code in the official mAadhaar / UIDAI portal.',
        source: 'forensic',
      });
      fraudulentIndicators.push({
        title: 'Verhoeff Checksum / Format Violation',
        detail: reason,
        region: '12-Digit Aadhaar Number Field',
      });
    } else if (validVerhoeff.length > 0) {
      checks.push({
        id: 'gov-aadhaar-verhoeff',
        title: 'Aadhaar 12-Digit Format & Verhoeff Checksum',
        status: 'PASS',
        region: '12-Digit Aadhaar Number Field',
        bbox: { x: 14, y: 66, w: 72, h: 16 },
        explanation: `Extracted 12-digit ID (${maskAadhaarDisplay(validVerhoeff[0])}) conforms to UIDAI formatting and passes the mathematical Verhoeff parity check. Note: a valid checksum does not rule out a forged card constructed with another valid number.`,
        reviewerAction:
          'Scan the Secure QR code via mAadhaar or cross-check original offline XML to confirm identity ownership.',
        source: 'forensic',
      });
    }
  } else if (maskedMatch) {
    checks.push({
      id: 'gov-aadhaar-masked',
      title: 'Masked Aadhaar ID Pattern Detected',
      status: 'PASS',
      region: 'Masked Aadhaar Number Field',
      bbox: { x: 14, y: 66, w: 72, h: 16 },
      explanation: `Masked Aadhaar format detected (ending in ${maskedMatch[1]}). Standard UIDAI masked e-Aadhaar intentionally hides the first 8 digits for privacy.`,
      reviewerAction:
        'Use the VID or Secure QR code with the official UIDAI verifier to confirm the masked document.',
      source: 'forensic',
    });
    benignEdits.push({
      title: 'Standard Masked Aadhaar Redaction',
      detail: `Masked prefix ending in ${maskedMatch[1]} follows official UIDAI privacy masking.`,
      region: 'Aadhaar Number Field',
    });
  }

  // 2. PAN Syntax Validation
  PAN_FORMAT_REGEX.lastIndex = 0;
  const validPans = Array.from(ocrText.matchAll(PAN_FORMAT_REGEX)).map((m) => m[1]);
  const panContextMatch = /\bPAN(?:\s*No\.?|\s*Number|\s*:)?\s*([A-Z0-9]{8,12})/i.exec(ocrText);

  if (panContextMatch && !/^[A-Z]{5}\d{4}[A-Z]$/.test(panContextMatch[1].toUpperCase())) {
    const rawPan = panContextMatch[1];
    const msg = `PAN field value "${rawPan}" breaks the mandatory 10-character [5 letters + 4 digits + 1 letter] structure, pointing to a potential character edit or OCR distortion.`;
    checks.push({
      id: 'gov-pan-format',
      title: 'PAN Structural Pattern Check',
      status: 'FLAG',
      region: 'PAN Identifier Field',
      bbox: { x: 12, y: 38, w: 58, h: 14 },
      explanation: msg,
      reviewerAction:
        'Manually confirm the 10-character PAN against the Income Tax e-Verify portal.',
      source: 'forensic',
    });
    fraudulentIndicators.push({
      title: 'Malformed PAN Sequence',
      detail: msg,
      region: 'PAN Identifier Field',
    });
  } else if (validPans.length > 0) {
    const fourthChar = validPans[0][3];
    const validEntityTypes = new Set(['P', 'C', 'H', 'F', 'A', 'T', 'B', 'L', 'J', 'G']);
    if (!validEntityTypes.has(fourthChar)) {
      checks.push({
        id: 'gov-pan-format',
        title: 'PAN Structural Pattern Check',
        status: 'WARN',
        region: 'PAN Identifier Field',
        bbox: { x: 12, y: 38, w: 58, h: 14 },
        explanation: `Extracted PAN (${validPans[0].slice(0, 5)}••••${validPans[0][9]}) uses unusual 4th holder-type code '${fourthChar}'.`,
        reviewerAction: 'Confirm PAN holder category directly with the issuing authority.',
        source: 'forensic',
      });
    } else {
      checks.push({
        id: 'gov-pan-format',
        title: 'PAN Structural Pattern Check',
        status: 'PASS',
        region: 'PAN Identifier Field',
        bbox: { x: 12, y: 38, w: 58, h: 14 },
        explanation: `Extracted PAN matches standard [5 letters + 4 digits + 1 check letter] holder-type syntax.`,
        reviewerAction: 'Cross-check holder name and DOB against original PAN registry.',
        source: 'forensic',
      });
    }
  }

  // 3. QR Payload Consistency vs Printed Text
  if (qrPayloads.length > 0) {
    const joinedQr = qrPayloads.join('\n');
    const qrXmlMatch = /uid="([^"]+)"/i.exec(joinedQr) || /uid=([X\d]{4,12})/i.exec(joinedQr);
    const qrYobMatch = /yob="(\d{4})"/i.exec(joinedQr) || /dob="([^"]+)"/i.exec(joinedQr);
    const mismatchNotes: string[] = [];

    if (qrXmlMatch && aadhaarMatches.length > 0) {
      const qrUid = qrXmlMatch[1].replace(/\D/g, '');
      const docUid = aadhaarMatches[0];
      if (qrUid.length >= 4 && !docUid.endsWith(qrUid.slice(-4))) {
        mismatchNotes.push(
          `QR uid ending (••••${qrUid.slice(-4)}) contradicts printed Aadhaar ending (••••${docUid.slice(-4)})`
        );
      }
    }
    if (qrYobMatch && ocrText) {
      const yr = qrYobMatch[1].match(/\d{4}/)?.[0];
      if (yr && !ocrText.includes(yr)) {
        mismatchNotes.push(
          `QR encoded birth year (${yr}) was not found in extracted printed document text`
        );
      }
    }

    if (mismatchNotes.length > 0) {
      const msg = `QR payload discrepancy: ${mismatchNotes.join('; ')}. Swapped or unedited QR codes often expose manual text changes on the card surface.`;
      checks.push({
        id: 'gov-qr-consistency',
        title: 'QR Payload vs. Printed Text Consistency',
        status: 'FLAG',
        region: 'QR Code & Identity Fields',
        bbox: { x: 64, y: 42, w: 28, h: 36 },
        explanation: msg,
        reviewerAction:
          'Decode the printed QR code using the official UIDAI mAadhaar scanner and compare every field against the visible card.',
        source: 'forensic',
      });
      fraudulentIndicators.push({
        title: 'QR-to-Printed Text Contradiction',
        detail: msg,
        region: 'QR Code & Identity Fields',
      });
    } else {
      checks.push({
        id: 'gov-qr-consistency',
        title: 'QR Payload vs. Printed Text Consistency',
        status: 'PASS',
        region: 'QR Code Block',
        bbox: { x: 64, y: 42, w: 28, h: 36 },
        explanation: `Decoded ${qrPayloads.length} readable QR payload(s) with no detectable contradiction against extracted document text.`,
        reviewerAction:
          'Verify the QR digital signature inside an official reader (e.g., mAadhaar or issuer verification portal).',
        source: 'forensic',
      });
    }
  } else if (isGovHint) {
    checks.push({
      id: 'gov-qr-presence',
      title: 'Government ID QR Verification Cue',
      status: 'WARN',
      region: 'QR Code Zone',
      bbox: { x: 64, y: 42, w: 28, h: 36 },
      explanation:
        'Government ID / Aadhaar indicators detected, but no local QR payload could be decoded (for example due to low scan resolution, browser decoder limits, or a missing/corrupted QR block).',
      reviewerAction:
        'Manually scan the printed Secure QR code with the official mAadhaar app or request a high-resolution original e-Aadhaar PDF.',
      source: 'forensic',
    });
  }

  // 4. PDF Hidden Whiteout Overlay, Font Substitution & Image DPI/Dimension Mismatch
  if (isPdf && pdfBytes) {
    const rawPdf = bytesToLatin1(pdfBytes);
    const streamCorpus = pdfStreamsText.join('\n');

    // A) White-out / opaque rectangle covering underlying text before new BT text overlay
    const whiteFillMatches =
      (streamCorpus.match(/(?:1(?:\.0+)?\s+){3}rg\b[\s\S]{0,120}\bre\b\s*[fF]\*?/g) || []).length;
    const textBlockCount = (streamCorpus.match(/\bBT\b[\s\S]*?\bET\b/g) || []).length;
    if (whiteFillMatches > 0 && textBlockCount > 0 && isGovHint) {
      checks.push({
        id: 'gov-pdf-whiteout-overlay',
        title: 'PDF Whiteout / Overlay Layer Inspection',
        status: 'WARN',
        region: 'PDF Content Stream Layers',
        bbox: { x: 8, y: 18, w: 84, h: 64 },
        explanation: `Detected ${whiteFillMatches} opaque white rectangle fill operation(s) alongside text blocks inside the PDF content stream. White-box overlays are a common technique for masking existing numbers/dates before typing replacements on top.`,
        reviewerAction:
          'Select text across names, dates, and ID numbers in a PDF viewer to check for hidden duplicate text or masked boxes underneath.',
        source: 'forensic',
      });
    }

    // B) Font mixing / unsubsetted standard overlay font alongside subsetted document fonts
    const subsettedFonts = fonts.filter((f) => /^[A-Z0-9-]+/.test(f)).length;
    const hasStandardOverlayFont = fonts.some((f) =>
      /^(Helvetica|Arial|Courier|Times-Roman)(-Bold)?$/i.test(f)
    );
    if (fonts.length >= 6 && hasStandardOverlayFont) {
      checks.push({
        id: 'gov-pdf-font-substitution',
        title: 'Font Fragmentation & Overlay Substitution',
        status: 'WARN',
        region: 'Typography & Font Table',
        bbox: { x: 8, y: 14, w: 84, h: 72 },
        explanation: `PDF embeds ${fonts.length} distinct font definitions (${subsettedFonts} detected) including unsubsetted standard base font(s) (${fonts
          .filter((f) => /^(Helvetica|Arial|Courier|Times-Roman)/i.test(f))
          .slice(0, 3)
          .join(', ')}). Free PDF editors often insert standard system fonts when patching a single date, name, or ID field.`,
        reviewerAction:
          'Compare font sharpness, baseline height, and digit shapes on the Aadhaar/ID number, DOB, and totals against neighboring labels.',
        source: 'forensic',
      });
    }

    // C) Embedded Raster XObject DPI / Resolution Variance inside PDF
    const imgObjs: { w: number; h: number }[] = [];
    const imgObjRegex = /\/Subtype\s*\/Image[\s\S]{0,220}?\/Width\s+(\d+)[\s\S]{0,120}?\/Height\s+(\d+)/g;
    let im: RegExpExecArray | null;
    while ((im = imgObjRegex.exec(rawPdf)) !== null) {
      imgObjs.push({ w: parseInt(im[1], 10), h: parseInt(im[2], 10) });
    }
    if (imgObjs.length >= 2) {
      const areas = imgObjs.map((o) => o.w * o.h);
      const minArea = Math.min(...areas);
      const maxArea = Math.max(...areas);
      const extremeSmallMask = imgObjs.some(
        (o) => (o.w >= 40 && o.w <= 360 && o.h >= 12 && o.h <= 110) && maxArea / Math.max(1, minArea) > 12
      );
      if (extremeSmallMask) {
        checks.push({
          id: 'gov-pdf-image-dpi-mismatch',
          title: 'Embedded Image Layer / Resolution Variance',
          status: 'WARN',
          region: 'Embedded Raster Objects',
          bbox: { x: 10, y: 20, w: 80, h: 60 },
          explanation: `PDF contains ${imgObjs.length} raster image objects with sharp resolution variance (${imgObjs
            .slice(0, 4)
            .map((o) => `${o.w}×${o.h}`)
            .join(', ')}). Small low-resolution rectangular patches inside a full-page PDF can indicate a pasted QR, portrait patch, or covered text strip.`,
          reviewerAction:
            'Inspect portrait edges, QR pixelation, and header emblems at 200% zoom for pasted bitmap boundaries.',
          source: 'forensic',
        });
      }
    }
  }

  return {
    checks,
    benignEdits,
    fraudulentIndicators,
    detectedGovDoc: isGovHint || aadhaarMatches.length > 0 || validPans.length > 0,
  };
}
