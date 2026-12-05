import { ElaAnalysisResult, analyzeImageEla } from './elaInspector';
import { ElaHotspot, ForensicCheck, TriageDistinctionItem } from './types';

const LINE_MATH_REGEX =
  /(\d+(?:\.\d+)?)\s*[x×*]\s*([₹$€£]?)\s*([\d,]+(?:\.\d{1,2})?)\s*=\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)/gi;
const URL_REGEX = /https?:\/\/[^\s<>)"'\\]+/gi;

export interface ClientElaOutput {
  elaHeatmapUrl: string | null;
  pagePreviewUrl: string | null;
  hotspots: ElaHotspot[];
  meanError: number;
  noiseVarianceScore: number;
  elaCheck: ForensicCheck | null;
}

function bytesToBinaryString(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export async function generateClientElaHeatmap(
  bytes: Uint8Array,
  mimeType: string
): Promise<ClientElaOutput> {
  const result: ElaAnalysisResult = await analyzeImageEla(bytes, mimeType);
  return result;
}

async function tryInflateStream(slice: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') return '';
  try {
    const clean = slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength) as ArrayBuffer;
    const ds = new DecompressionStream('deflate');
    const writer = ds.writable.getWriter();
    const resPromise = new Response(ds.readable).arrayBuffer().catch(() => null);
    const writePromise = writer
      .write(clean)
      .then(() => writer.close())
      .catch(() => undefined);

    const [res] = await Promise.all([resPromise, writePromise]);
    if (!res || res.byteLength === 0) return '';
    return bytesToBinaryString(new Uint8Array(res));
  } catch {
    return '';
  }
}

function decodeHexPdfString(hex: string): string {
  const cleaned = hex.replace(/\s+/g, '');
  let out = '';
  for (let i = 0; i + 1 < cleaned.length; i += 2) {
    const code = parseInt(cleaned.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function extractTextFromPdfStreamContent(decoded: string): string[] {
  const out: string[] = [];

  const litRegex = /\(([^()\\]{2,200})\)\s*(?:Tj|TJ)?/g;
  let lm: RegExpExecArray | null;
  while ((lm = litRegex.exec(decoded)) !== null) {
    const txt = lm[1].trim();
    if (txt && /[A-Za-z0-9]/.test(txt)) out.push(txt);
  }

  const hexRegex = /<([0-9A-Fa-f]{4,600})>\s*(?:Tj|TJ)?/g;
  let hm: RegExpExecArray | null;
  while ((hm = hexRegex.exec(decoded)) !== null) {
    const txt = decodeHexPdfString(hm[1]).trim();
    if (txt && /[A-Za-z0-9]/.test(txt)) out.push(txt);
  }

  return out;
}

export async function extractPdfClientSignals(bytes: Uint8Array): Promise<{
  fonts: string[];
  urls: string[];
  ocrExcerpt: string;
  decodedStreams: string[];
}> {
  const raw = bytesToBinaryString(bytes);

  const fonts = new Set<string>();
  const fontRegex = /\/BaseFont\s*\/([A-Za-z0-9_+\-]+)/g;
  let fm: RegExpExecArray | null;
  while ((fm = fontRegex.exec(raw)) !== null) {
    fonts.add(fm[1].replace(/^[A-Z]{6}\+/, ''));
  }

  const urls = new Set<string>();
  for (const u of raw.match(URL_REGEX) ?? []) {
    urls.add(u);
  }

  const textFragments: string[] = [];
  const decodedStreams: string[] = [];
  const streamRegex = /\bstream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm: RegExpExecArray | null;
  let streamCount = 0;

  while ((sm = streamRegex.exec(raw)) !== null && streamCount < 16) {
    streamCount++;
    const body = sm[1];
    let decoded = body;
    if (body.length > 4 && body.charCodeAt(0) === 0x78) {
      const startOffset = sm.index + (sm[0].startsWith('stream\r\n') ? 8 : 7);
      const inflated = await tryInflateStream(
        bytes.subarray(startOffset, startOffset + body.length)
      );
      if (inflated) decoded = inflated;
    }

    decodedStreams.push(decoded);
    const extracted = extractTextFromPdfStreamContent(decoded);
    textFragments.push(...extracted);

    const joinedChunk = extracted.join(' ');
    for (const u of `${decoded}\n${joinedChunk}`.match(URL_REGEX) ?? []) {
      urls.add(u);
    }
  }

  return {
    fonts: Array.from(fonts).slice(0, 20),
    urls: Array.from(urls).slice(0, 20),
    ocrExcerpt: textFragments.join('\n').slice(0, 2500),
    decodedStreams,
  };
}

export function runClientCategoryRules(
  text: string,
  fileName: string,
  categoryHint: string
): {
  documentType: string;
  extraChecks: ForensicCheck[];
  benignEdits: TriageDistinctionItem[];
  fraudulentIndicators: TriageDistinctionItem[];
} {
  const hay = `${fileName} ${text}`.toLowerCase();
  let documentType = categoryHint;
  if (!documentType || documentType === 'Auto-Detect') {
    if (/\b(aadhaar|aadhar|uidai|government of india|permanent account number|pan\s*card)\b/.test(hay))
      documentType = 'Government ID / Aadhaar';
    else if (/invoice|billed to|subtotal|total due|gstin/.test(hay)) documentType = 'Invoice';
    else if (/offer of employment|base compensation|salary|joining date|ctc/.test(hay))
      documentType = 'Offer Letter';
    else if (/approval|permit|application date|validity/.test(hay))
      documentType = 'Approval Document';
    else documentType = 'Certificate';
  }

  const extraChecks: ForensicCheck[] = [];
  const benignEdits: TriageDistinctionItem[] = [];
  const fraudulentIndicators: TriageDistinctionItem[] = [];

  LINE_MATH_REGEX.lastIndex = 0;
  let mathMatch: RegExpExecArray | null;
  while ((mathMatch = LINE_MATH_REGEX.exec(text)) !== null) {
    const qty = parseFloat(mathMatch[1]);
    const curr = mathMatch[2] || '';
    const unitPrice = parseFloat(mathMatch[3].replace(/,/g, ''));
    const stated = parseFloat(mathMatch[4].replace(/,/g, ''));
    const expected = Math.round(qty * unitPrice * 100) / 100;

    if (Math.abs(expected - stated) > 0.05) {
      const expMsg = `Line total shows ${curr}${stated.toLocaleString()}, but ${qty} × ${curr}${unitPrice.toLocaleString()} = ${curr}${expected.toLocaleString()}.`;
      extraChecks.push({
        id: `line-math-${extraChecks.length}`,
        title: 'Line-Item Arithmetic Verification',
        status: 'FLAG',
        region: 'Line-Item Totals Table',
        bbox: { x: 8, y: 34, w: 84, h: 18 },
        explanation: expMsg,
        reviewerAction:
          'Recalculate every line item and confirm the true payable total directly with the vendor.',
        source: 'forensic',
      });
      fraudulentIndicators.push({
        title: 'Broken Invoice Arithmetic',
        detail: expMsg,
        region: 'Line-Item Totals Table',
      });
    }
  }

  if (/reviewed by|received copy|file copy/.test(hay)) {
    benignEdits.push({
      title: 'Harmless Reviewer Stamp / Annotation',
      detail: 'Non-destructive reviewer note detected; does not obscure monetary or identity fields.',
      region: 'Page Margin',
    });
  }

  return { documentType, extraChecks, benignEdits, fraudulentIndicators };
}
