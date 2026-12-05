import { GoogleGenAI, Type } from '@google/genai';
import { renderDocumentPagesBase64 } from './pageRenderer';

export type AiTriageLevel =
  | 'LOW_RISK'
  | 'NEEDS_MANUAL_REVIEW'
  | 'HIGH_TAMPER_SUSPICION';

export type AiVisualCheckStatus = 'PASS' | 'WARN' | 'FLAG';

export interface AiVisualCheck {
  area: string;
  status: AiVisualCheckStatus;
  finding: string;
  manualTip: string;
}

export interface AiVisualTriageResult {
  documentType: string;
  triageLevel: AiTriageLevel;
  plainEnglishSummary: string;
  visualChecks: AiVisualCheck[];
  executionMode: 'SERVER_PROXY' | 'LOCAL_CLIENT_FALLBACK';
  model: string;
}

export class AiConfigMissingError extends Error {
  constructor(message = 'Neither server GEMINI_API_KEY nor local VITE_GEMINI_API_KEY is configured.') {
    super(message);
    this.name = 'AiConfigMissingError';
  }
}

const AI_TRIAGE_SYSTEM_INSTRUCTION = `You are an objective multimodal document forensics assistant for DocuSeal Sentinel.
Your role is to inspect rendered document images (including Government IDs, Aadhaar cards, PAN cards, academic certificates, invoices, and offer letters) for subtle, hard-to-spot tampering indicators and suggest practical manual verification steps.
CRITICAL FRAMING: Never claim 100% certainty or legal proof of authenticity or forgery. Frame every observation as a forensic/visual indicator to guide manual human verification (for example, cross-checking via official mAadhaar / UIDAI Secure QR scanning or direct issuer verification).

Inspect every document carefully across these specific dimensions:
1. Micro-Typography & Kerning Shifts: examine Aadhaar numbers (12 digits), DOBs, names, PIN codes, roll numbers, and totals for subtle baseline shifts, uneven digit spacing/kerning, differing stroke thickness/font rendering, or rectangular background color/grain haloing around patched characters.
2. Portrait Photo & Emblem/Header Splicing: examine portrait photos and official headers/emblems (Ashoka pillar, UIDAI logo, university crests) for cut-and-paste edge haloing, sharp pasted borders, or mismatched sharpness/grain/JPEG blockiness compared to the surrounding card or page background.
3. QR Code Distortion & Pasted QR Blocks: inspect QR codes for aspect-ratio stretching, disproportionate pixelation/blur compared to crisp adjacent text, clipped quiet zones, or misaligned pasted QR squares.
4. Official Seals, Signatures & Internal Logic: inspect copied/pasted stamps or signatures, contradictory dates, invalid ID/PAN patterns, or invoice arithmetic errors.

Explicitly distinguish harmless whole-page scanner grain, normal camera skew, and non-destructive reviewer notes from localized fraudulent alterations. Return strictly valid JSON matching the required schema with clear, non-technical plain-English findings.`;

const AI_TRIAGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    documentType: {
      type: Type.STRING,
      description:
        'Detected category such as Government ID / Aadhaar Card, PAN Card, Academic Certificate, Invoice, or Offer Letter.',
    },
    triageLevel: {
      type: Type.STRING,
      enum: ['LOW_RISK', 'NEEDS_MANUAL_REVIEW', 'HIGH_TAMPER_SUSPICION'],
    },
    plainEnglishSummary: {
      type: Type.STRING,
      description:
        'Two-sentence plain-English forensic summary highlighting visual indicators and reminding the reviewer to confirm via manual/official channels.',
    },
    visualChecks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          area: { type: Type.STRING },
          status: {
            type: Type.STRING,
            enum: ['PASS', 'WARN', 'FLAG'],
          },
          finding: { type: Type.STRING },
          manualTip: { type: Type.STRING },
        },
        required: ['area', 'status', 'finding', 'manualTip'],
      },
    },
  },
  required: ['documentType', 'triageLevel', 'plainEnglishSummary', 'visualChecks'],
};

function normalizeAiTriagePayload(
  raw: Record<string, unknown>,
  executionMode: 'SERVER_PROXY' | 'LOCAL_CLIENT_FALLBACK'
): AiVisualTriageResult {
  const validLevels: AiTriageLevel[] = [
    'LOW_RISK',
    'NEEDS_MANUAL_REVIEW',
    'HIGH_TAMPER_SUSPICION',
  ];
  const validStatuses: AiVisualCheckStatus[] = ['PASS', 'WARN', 'FLAG'];

  const rawLevel = String(raw.triageLevel || 'NEEDS_MANUAL_REVIEW');
  const triageLevel: AiTriageLevel = validLevels.includes(rawLevel as AiTriageLevel)
    ? (rawLevel as AiTriageLevel)
    : 'NEEDS_MANUAL_REVIEW';

  const rawChecks = Array.isArray(raw.visualChecks) ? raw.visualChecks : [];
  const visualChecks: AiVisualCheck[] = rawChecks
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const st = String(item.status || 'WARN').toUpperCase();
      return {
        area: String(item.area || `Visual Check #${idx + 1}`),
        status: validStatuses.includes(st as AiVisualCheckStatus)
          ? (st as AiVisualCheckStatus)
          : 'WARN',
        finding: String(item.finding || 'No detailed finding returned.'),
        manualTip: String(
          item.manualTip ||
            'Verify this section directly via official mAadhaar/QR verification or the issuing organization.'
        ),
      };
    });

  return {
    documentType: String(raw.documentType || 'Uploaded Document'),
    triageLevel,
    plainEnglishSummary: String(
      raw.plainEnglishSummary ||
        'Visual layout inspection completed. Use these forensic indicators to guide manual verification with the issuer or official mAadhaar/QR verifier.'
    ),
    visualChecks,
    executionMode,
    model: 'gemini-2.5-flash',
  };
}

/**
 * Run opt-in AI Visual & Layout Triage on an uploaded PDF or image.
 * 1) Renders page(s) locally to JPEG Base64 via pageRenderer.ts
 * 2) Tries the secure serverless route `/api/ai-triage` first
 * 3) Falls back cleanly in local Vite dev mode when `VITE_GEMINI_API_KEY` is configured
 */
export async function runAiVisualTriage(file: File): Promise<AiVisualTriageResult> {
  const images = await renderDocumentPagesBase64(file);

  // 1. Attempt Vercel / server-side proxy endpoint first
  let proxyFailureReason: string | null = null;
  try {
    const res = await fetch('/api/ai-triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        images,
        fileName: file.name,
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as Record<string, unknown>;
      return normalizeAiTriagePayload(data, 'SERVER_PROXY');
    }

    if (contentType.includes('application/json')) {
      const errJson = (await res.json()) as { errorCode?: string; error?: string };
      proxyFailureReason = errJson.error || `Proxy returned HTTP ${res.status}`;
      if (res.status === 400) {
        throw new Error(proxyFailureReason);
      }
    } else {
      proxyFailureReason = `Proxy route /api/ai-triage unavailable (HTTP ${res.status}).`;
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('At least one base64')) {
      throw err;
    }
    proxyFailureReason =
      err instanceof Error ? err.message : 'Unable to reach /api/ai-triage.';
  }

  // 2. Local Vite dev fallback if VITE_GEMINI_API_KEY is present
  const localApiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!localApiKey) {
    throw new AiConfigMissingError(
      proxyFailureReason ||
        'Neither server GEMINI_API_KEY nor local VITE_GEMINI_API_KEY is configured.'
    );
  }

  const ai = new GoogleGenAI({ apiKey: localApiKey });
  const parts = [
    {
      text: `Inspect the rendered document page(s) for "${file.name}". Carefully evaluate:
- Micro-Typography & Kerning Shifts (12-digit Aadhaar numbers, DOBs, names, PIN codes, background haloing, misaligned baselines)
- Portrait Photo & Emblem/Header Splicing (edge haloing, mismatched grain/blur around face portrait, Ashoka pillar, UIDAI header, or seals)
- QR Code Distortion & Pasted QR Blocks (stretched aspect ratio, low-resolution QR paste boundaries)
- Internal Content, Seals & Logic (invoice math, dates, stamps)
Frame all outputs strictly as forensic/visual indicators to assist manual verification (e.g. mAadhaar QR scan or direct issuer check). Return JSON only.`,
    },
    ...images.slice(0, 2).map((img) => ({
      inlineData: {
        data: img.base64,
        mimeType: img.mimeType,
      },
    })),
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: parts,
    config: {
      systemInstruction: AI_TRIAGE_SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: AI_TRIAGE_RESPONSE_SCHEMA,
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty visual triage response.');
  }

  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  return normalizeAiTriagePayload(parsed, 'LOCAL_CLIENT_FALLBACK');
}
