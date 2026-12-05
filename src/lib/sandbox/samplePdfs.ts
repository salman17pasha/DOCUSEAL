import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function bytesToIsoString(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function isoStringToBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return out;
}

/**
 * 1. Authentic Sealed Internship Certificate (anchored in Batch #112)
 */
export async function buildAuthenticCertificatePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Meridian Civic Fellowship - Internship Completion Certificate');
  doc.setAuthor('Meridian Civic Fellowship Registrar');
  doc.setSubject('Verified Cohort Credential - Fall 2026');
  doc.setCreator('Meridian Credential Portal v2.4');
  doc.setProducer('DocuSeal Institutional PDF Engine v2.4');
  doc.setCreationDate(new Date('2026-10-15T10:30:00.000Z'));
  doc.setModificationDate(new Date('2026-10-15T10:30:00.000Z'));

  const page = doc.addPage([612, 792]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const serif = await doc.embedFont(StandardFonts.TimesRomanBold);

  page.drawRectangle({
    x: 32,
    y: 32,
    width: 548,
    height: 728,
    borderColor: rgb(0.11, 0.2, 0.36),
    borderWidth: 2.5,
  });
  page.drawRectangle({
    x: 40,
    y: 40,
    width: 532,
    height: 712,
    borderColor: rgb(0.55, 0.65, 0.78),
    borderWidth: 0.75,
  });

  page.drawRectangle({
    x: 40,
    y: 652,
    width: 532,
    height: 100,
    color: rgb(0.11, 0.2, 0.36),
  });

  page.drawText('MERIDIAN CIVIC FELLOWSHIP PROGRAM', {
    x: 72,
    y: 710,
    size: 15,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText('OFFICIAL INTERNSHIP COMPLETION CERTIFICATE', {
    x: 72,
    y: 682,
    size: 11,
    font: regular,
    color: rgb(0.82, 0.89, 0.98),
  });

  page.drawText('This certifies that', {
    x: 72,
    y: 590,
    size: 13,
    font: regular,
    color: rgb(0.28, 0.34, 0.42),
  });

  page.drawText('Maya Lin', {
    x: 72,
    y: 545,
    size: 30,
    font: serif,
    color: rgb(0.08, 0.14, 0.27),
  });

  page.drawLine({
    start: { x: 72, y: 532 },
    end: { x: 540, y: 532 },
    thickness: 1,
    color: rgb(0.75, 0.81, 0.89),
  });

  page.drawText(
    'has successfully completed the 12-week Civic Data & Public Infrastructure Internship',
    {
      x: 72,
      y: 495,
      size: 12,
      font: regular,
      color: rgb(0.16, 0.22, 0.3),
    }
  );
  page.drawText(
    'with the Municipal Records Modernization Office (July 2026 - October 2026).',
    {
      x: 72,
      y: 475,
      size: 12,
      font: regular,
      color: rgb(0.16, 0.22, 0.3),
    }
  );

  page.drawRectangle({
    x: 72,
    y: 340,
    width: 468,
    height: 98,
    color: rgb(0.95, 0.97, 0.99),
    borderColor: rgb(0.82, 0.87, 0.94),
    borderWidth: 1,
  });

  page.drawText('Credential ID: MCF-2026-0842', {
    x: 90,
    y: 408,
    size: 11,
    font: bold,
    color: rgb(0.11, 0.2, 0.36),
  });
  page.drawText('Issuance Batch: BATCH-112 (Meridian Civic Internship Cohort)', {
    x: 90,
    y: 386,
    size: 10.5,
    font: regular,
    color: rgb(0.22, 0.29, 0.38),
  });
  page.drawText('Verification Registry: https://registrar.meridian-civic.example/MCF-2026-0842', {
    x: 90,
    y: 364,
    size: 10,
    font: regular,
    color: rgb(0.22, 0.29, 0.38),
  });

  page.drawLine({
    start: { x: 72, y: 150 },
    end: { x: 245, y: 150 },
    thickness: 1,
    color: rgb(0.35, 0.42, 0.52),
  });
  page.drawText('Dr. Elena Vance, Program Director', {
    x: 72,
    y: 132,
    size: 10,
    font: bold,
    color: rgb(0.15, 0.2, 0.28),
  });

  page.drawLine({
    start: { x: 350, y: 150 },
    end: { x: 540, y: 150 },
    thickness: 1,
    color: rgb(0.35, 0.42, 0.52),
  });
  page.drawText('Office of the Registrar - Seal #112', {
    x: 350,
    y: 132,
    size: 10,
    font: bold,
    color: rgb(0.15, 0.2, 0.28),
  });

  return doc.save({ useObjectStreams: false });
}

/**
 * 2. Metadata-Altered Invoice (ModDate shifted 6 days later + broken line-item math + incremental %%EOF)
 */
export async function buildMetadataAlteredInvoicePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Invoice #INV-4092 - Civic Print & Logistics LLC');
  doc.setAuthor('Accounts Receivable');
  doc.setSubject('Commercial Services Invoice');
  doc.setCreator('Canva PDF Export');
  doc.setProducer('iLovePDF Online Editor');
  doc.setCreationDate(new Date('2026-11-02T09:15:00.000Z'));
  doc.setModificationDate(new Date('2026-11-08T17:42:00.000Z'));

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const p1 = doc.addPage([612, 792]);
  p1.drawRectangle({ x: 0, y: 710, width: 612, height: 82, color: rgb(0.15, 0.21, 0.31) });
  p1.drawText('CIVIC PRINT & LOGISTICS LLC - INVOICE', {
    x: 50,
    y: 745,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1),
  });

  p1.drawText('Invoice Number: INV-4092', { x: 50, y: 660, size: 12, font: bold });
  p1.drawText('Issue Date: November 2, 2026', { x: 50, y: 640, size: 11, font: regular });
  p1.drawText('Billed To: Greenfield Community Clinic', { x: 50, y: 620, size: 11, font: regular });

  p1.drawRectangle({
    x: 50,
    y: 470,
    width: 512,
    height: 110,
    borderColor: rgb(0.8, 0.84, 0.9),
    borderWidth: 1,
  });
  p1.drawText('Line Item                                        Line Total', {
    x: 68,
    y: 552,
    size: 11,
    font: bold,
  });
  p1.drawText('Line 1: Archival Printing (3 x $2,000 = $6,000.00)', {
    x: 68,
    y: 522,
    size: 11,
    font: regular,
  });
  p1.drawText('Line 2: Tamper Envelopes (5 x $2,000 = $12,500.00)', {
    x: 68,
    y: 498,
    size: 11,
    font: regular,
  });

  p1.drawText('TOTAL DUE: $18,500.00', {
    x: 370,
    y: 430,
    size: 14,
    font: bold,
    color: rgb(0.11, 0.2, 0.36),
  });

  const p2 = doc.addPage([595, 842]);
  p2.drawText('REMITTANCE & WIRE INSTRUCTIONS (APPENDIX)', {
    x: 50,
    y: 760,
    size: 13,
    font: bold,
  });
  p2.drawText('Please remit payment within 15 business days to Routing #021000021.', {
    x: 50,
    y: 728,
    size: 11,
    font: regular,
  });

  const baseBytes = await doc.save({ useObjectStreams: false });

  // Lossless ISO-8859-1 byte preservation so zlib FlateDecode streams remain 100% intact
  const raw = bytesToIsoString(baseBytes);
  const startXrefIdx = raw.lastIndexOf('startxref');
  if (startXrefIdx !== -1) {
    const modifiedText =
      raw.slice(0, startXrefIdx) +
      '% Incremental revision marker %%EOF\n' +
      raw.slice(startXrefIdx);
    return isoStringToBytes(modifiedText);
  }

  return baseBytes;
}

/**
 * 3A. Original TechNova HR Offer Letter (anchored in Batch #104)
 */
export async function buildOriginalOfferLetterPdfBytes(): Promise<Uint8Array> {
  return buildOfferLetterWithSalary('$88,000 / year', '2026-10-28T14:00:00.000Z');
}

/**
 * 3B. Tampered Offer Letter (edited salary text causing SHA-256 / Merkle root mismatch)
 */
export async function buildTamperedOfferLetterPdfBytes(): Promise<Uint8Array> {
  return buildOfferLetterWithSalary('$142,000 / year', '2026-10-28T14:00:00.000Z');
}

async function buildOfferLetterWithSalary(
  salaryText: string,
  isoDate: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('TechNova Solutions Inc. - Employment Offer Letter');
  doc.setAuthor('TechNova People Operations');
  doc.setSubject('Full-Time Employment Offer - Aarav Mehta');
  doc.setCreator('TechNova HRIS Workday Exporter');
  doc.setProducer('TechNova Enterprise Document Service v4.1');
  doc.setCreationDate(new Date(isoDate));
  doc.setModificationDate(new Date(isoDate));

  const page = doc.addPage([612, 792]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 48, y: 700, width: 516, height: 52, color: rgb(0.09, 0.17, 0.32) });
  page.drawText('TECHNOVA SOLUTIONS INC. - OFFER OF EMPLOYMENT', {
    x: 66,
    y: 720,
    size: 14,
    font: bold,
    color: rgb(1, 1, 1),
  });

  page.drawText('Date: October 28, 2026', { x: 56, y: 660, size: 11, font: regular });
  page.drawText('Candidate: Aarav Mehta', { x: 56, y: 638, size: 11, font: bold });
  page.drawText('Role: Software Engineer II (Platform Reliability)', {
    x: 56,
    y: 616,
    size: 11,
    font: regular,
  });

  page.drawText(
    'We are pleased to offer you full-time employment at TechNova Solutions Inc.',
    { x: 56, y: 575, size: 11, font: regular }
  );
  page.drawText('Your compensation package includes the following base salary:', {
    x: 56,
    y: 554,
    size: 11,
    font: regular,
  });

  page.drawRectangle({
    x: 56,
    y: 486,
    width: 500,
    height: 48,
    color: rgb(0.95, 0.97, 0.99),
    borderColor: rgb(0.78, 0.84, 0.92),
    borderWidth: 1,
  });
  page.drawText(`Annual Base Compensation: ${salaryText}`, {
    x: 74,
    y: 505,
    size: 13,
    font: bold,
    color: rgb(0.09, 0.17, 0.32),
  });

  page.drawText('Issuance Batch Reference: BATCH-104 (TechNova HR Offer Letters)', {
    x: 56,
    y: 440,
    size: 10,
    font: regular,
    color: rgb(0.35, 0.42, 0.5),
  });

  page.drawText('Signed: Priya Kapoor, VP of People Operations', {
    x: 56,
    y: 200,
    size: 11,
    font: bold,
  });

  return doc.save({ useObjectStreams: false });
}
