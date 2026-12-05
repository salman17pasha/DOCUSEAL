import { PDFDocument } from 'pdf-lib';
import { ForensicCheck, PdfMetadataSummary } from './types';

const CONSUMER_PDF_EDITORS: { pattern: RegExp; label: string }[] = [
  { pattern: /canva/i, label: 'Canva' },
  { pattern: /ilovepdf/i, label: 'iLovePDF' },
  { pattern: /smallpdf/i, label: 'Smallpdf' },
  { pattern: /libreoffice\s*draw/i, label: 'LibreOffice Draw' },
  { pattern: /libreoffice/i, label: 'LibreOffice' },
  { pattern: /foxit/i, label: 'Foxit PDF Editor' },
  { pattern: /sejda/i, label: 'Sejda PDF' },
  { pattern: /pdfescape/i, label: 'PDFescape' },
  { pattern: /sodapdf|soda\s*pdf/i, label: 'Soda PDF' },
  { pattern: /nitro/i, label: 'Nitro PDF' },
  { pattern: /wps/i, label: 'WPS Office' },
  { pattern: /photoshop/i, label: 'Adobe Photoshop' },
  { pattern: /coreldraw/i, label: 'CorelDRAW' },
  { pattern: /quartz\s*pdfcontext/i, label: 'macOS Preview / Quartz PDFContext' },
  { pattern: /pdf24/i, label: 'PDF24 Creator' },
  { pattern: /dochub/i, label: 'DocHub' },
  { pattern: /camscanner/i, label: 'CamScanner' },
];

function countEofMarkers(bytes: Uint8Array): number {
  const decoder = new TextDecoder('latin1');
  const text = decoder.decode(bytes);
  const matches = text.match(/%%EOF/g);
  return matches ? matches.length : 0;
}

function formatDateSafe(date: Date | undefined): string | undefined {
  if (!date || Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export interface PdfInspectionOutput {
  checks: ForensicCheck[];
  metadata: PdfMetadataSummary;
}

export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspectionOutput> {
  const checks: ForensicCheck[] = [];
  const eofCount = countEofMarkers(bytes);

  let pdfDoc: PDFDocument;
  try {
    pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to parse PDF structure.';
    return {
      checks: [
        {
          id: 'pdf-parse-error',
          title: 'PDF Structural Integrity',
          status: 'FLAG',
          explanation: `The file could not be parsed cleanly as a standard PDF (${message}). It may be corrupted, encrypted, or improperly re-saved.`,
          reviewerAction:
            'Request a fresh, uncorrupted copy directly from the issuing organization rather than relying on this file.',
        },
      ],
      metadata: {
        kind: 'pdf',
        pageCount: 0,
        eofCount,
        pageSizes: [],
      },
    };
  }

  const title = pdfDoc.getTitle()?.trim() || undefined;
  const author = pdfDoc.getAuthor()?.trim() || undefined;
  const subject = pdfDoc.getSubject()?.trim() || undefined;
  const creator = pdfDoc.getCreator()?.trim() || undefined;
  const producer = pdfDoc.getProducer()?.trim() || undefined;
  const creationDateObj = pdfDoc.getCreationDate();
  const modDateObj = pdfDoc.getModificationDate();

  const creationDate = formatDateSafe(creationDateObj);
  const modificationDate = formatDateSafe(modDateObj);

  const pages = pdfDoc.getPages();
  const pageSizes = pages.map((p, idx) => {
    const { width, height } = p.getSize();
    return {
      page: idx + 1,
      widthPt: Math.round(width * 10) / 10,
      heightPt: Math.round(height * 10) / 10,
    };
  });

  // 1. Timeline & Date Forensics (CreationDate vs ModDate, missing/future dates)
  const nowMs = Date.now();
  const futureToleranceMs = 15 * 60 * 1000;

  if (!creationDateObj && !modDateObj) {
    checks.push({
      id: 'pdf-timeline',
      title: 'Document Creation & Modification Timeline',
      status: 'WARN',
      explanation:
        'Both CreationDate and ModDate metadata fields are missing. Metadata stripping tools or print-to-PDF re-exports often erase original timestamps.',
      reviewerAction:
        'Verify the issue date printed on the document against the issuer’s records or request the original system-generated PDF.',
    });
  } else if (
    (creationDateObj && creationDateObj.getTime() > nowMs + futureToleranceMs) ||
    (modDateObj && modDateObj.getTime() > nowMs + futureToleranceMs)
  ) {
    checks.push({
      id: 'pdf-timeline',
      title: 'Document Creation & Modification Timeline',
      status: 'FLAG',
      explanation:
        'One or more internal PDF timestamps (CreationDate or ModDate) are set in the future relative to the current clock. Future-dated metadata can indicate manual clock or metadata manipulation.',
      reviewerAction:
        'Treat this document as suspicious and confirm the exact issuance date with the issuing institution.',
    });
  } else if (creationDateObj && modDateObj) {
    const diffMs = modDateObj.getTime() - creationDateObj.getTime();
    const diffMinutes = Math.round(diffMs / 60000);

    if (diffMs < -60_000) {
      checks.push({
        id: 'pdf-timeline',
        title: 'Document Creation & Modification Timeline',
        status: 'FLAG',
        explanation: `Modification date (${modificationDate}) occurs before Creation date (${creationDate}). This timeline contradiction suggests metadata editing.`,
        reviewerAction:
          'Do not rely solely on this PDF. Contact the issuer to confirm document authenticity.',
      });
    } else if (diffMs > 10 * 60 * 1000) {
      const diffHours = diffMs / (1000 * 60 * 60);
      const formattedSpan =
        diffHours >= 24
          ? `${(diffHours / 24).toFixed(1)} days`
          : `${diffHours.toFixed(1)} hours`;
      checks.push({
        id: 'pdf-timeline',
        title: 'Document Creation & Modification Timeline',
        status: 'FLAG',
        explanation: `The PDF was modified ${formattedSpan} (${diffMinutes} minutes) after it was initially created. System-issued official records are typically written once and not re-saved days later.`,
        reviewerAction:
          'Ask the sender why the document was edited after issuance, and compare key figures (names, amounts, dates) with the issuer.',
      });
    } else {
      checks.push({
        id: 'pdf-timeline',
        title: 'Document Creation & Modification Timeline',
        status: 'PASS',
        explanation:
          'CreationDate and ModDate align cleanly with no post-issuance delay or timeline contradiction.',
        reviewerAction:
          'No date anomaly detected; proceed with standard content verification.',
      });
    }
  } else {
    checks.push({
      id: 'pdf-timeline',
      title: 'Document Creation & Modification Timeline',
      status: 'WARN',
      explanation:
        'Only one timestamp field (CreationDate or ModDate) is present. Partial timestamp headers are common when a PDF is re-exported.',
      reviewerAction:
        'Cross-check the visible document date with your expected submission timeline.',
    });
  }

  // 2. Producer / Creator / Author Software Forensics
  const combinedSoftware = [producer, creator, author].filter(Boolean).join(' | ');
  const matchedEditors = CONSUMER_PDF_EDITORS.filter((ed) =>
    ed.pattern.test(`${producer ?? ''} ${creator ?? ''}`)
  ).map((ed) => ed.label);

  if (matchedEditors.length > 0) {
    checks.push({
      id: 'pdf-software',
      title: 'Issuing Software & Editor Signatures',
      status: 'FLAG',
      explanation: `Detected consumer or web PDF editor signature (${matchedEditors.join(', ')}) in Producer/Creator metadata (${combinedSoftware}). Official institutional records are normally generated by automated backend systems rather than manual editors.`,
      reviewerAction:
        'Verify with the issuer whether they actually use this tool, or request the original system-generated PDF.',
    });
  } else if (!producer && !creator) {
    checks.push({
      id: 'pdf-software',
      title: 'Issuing Software & Editor Signatures',
      status: 'WARN',
      explanation:
        'Producer and Creator software fields are blank. Some privacy scrubbers or PDF re-packagers strip generator tags.',
      reviewerAction:
        'Confirm document authenticity via a cryptographic receipt or direct issuer confirmation.',
    });
  } else {
    checks.push({
      id: 'pdf-software',
      title: 'Issuing Software & Editor Signatures',
      status: 'PASS',
      explanation: `No consumer PDF editor signatures found. Reported generator: ${producer || creator}.`,
      reviewerAction:
        'Confirm the reported generator aligns with what the issuing institution typically uses.',
    });
  }

  // 3. Incremental %%EOF Revision Count
  if (eofCount > 1) {
    checks.push({
      id: 'pdf-eof-revisions',
      title: 'Incremental Save Revisions (%%EOF)',
      status: eofCount >= 3 ? 'FLAG' : 'WARN',
      explanation: `Detected ${eofCount} %%EOF end-of-file markers inside the PDF byte stream. Each extra %%EOF marker usually indicates an incremental edit, annotation, or re-save appended after initial creation.`,
      reviewerAction:
        'Inspect all pages carefully for overlaid text boxes, patched amounts, or altered signatures, as incremental revisions can hide edits.',
    });
  } else {
    checks.push({
      id: 'pdf-eof-revisions',
      title: 'Incremental Save Revisions (%%EOF)',
      status: 'PASS',
      explanation: `Single %%EOF marker (${eofCount}) found, consistent with a one-pass document export without incremental post-save edits.`,
      reviewerAction: 'No incremental revision layering detected.',
    });
  }

  // 4. Page Dimension Consistency
  if (pageSizes.length > 1) {
    const base = pageSizes[0];
    const mismatched = pageSizes.filter(
      (ps) =>
        Math.abs(ps.widthPt - base.widthPt) > 2 || Math.abs(ps.heightPt - base.heightPt) > 2
    );

    if (mismatched.length > 0) {
      const desc = mismatched
        .map((m) => `Page ${m.page} (${m.widthPt}×${m.heightPt}pt)`)
        .join(', ');
      checks.push({
        id: 'pdf-page-dimensions',
        title: 'Multi-Page Dimension Consistency',
        status: 'FLAG',
        explanation: `Page dimensions are inconsistent across pages. Page 1 is ${base.widthPt}×${base.heightPt}pt, while ${desc} differs. Mixing page sizes often happens when a single page is replaced or spliced from another file.`,
        reviewerAction:
          'Compare the formatting, fonts, and margins of the mismatched pages against Page 1.',
      });
    } else {
      checks.push({
        id: 'pdf-page-dimensions',
        title: 'Multi-Page Dimension Consistency',
        status: 'PASS',
        explanation: `All ${pageSizes.length} pages share consistent dimensions (${base.widthPt}×${base.heightPt}pt).`,
        reviewerAction: 'Page geometry is uniform across the document.',
      });
    }
  } else {
    checks.push({
      id: 'pdf-page-dimensions',
      title: 'Page Geometry Check',
      status: 'PASS',
      explanation:
        pageSizes.length === 1
          ? `Single-page PDF (${pageSizes[0].widthPt}×${pageSizes[0].heightPt}pt) with valid page dictionary.`
          : 'Page geometry inspected.',
      reviewerAction: 'Verify visual layout matches the expected template.',
    });
  }

  return {
    checks,
    metadata: {
      kind: 'pdf',
      title,
      author,
      subject,
      creator,
      producer,
      creationDate,
      modificationDate,
      pageCount: pages.length,
      eofCount,
      pageSizes,
    },
  };
}
