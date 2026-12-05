import { GoogleGenAI, Type } from '@google/genai';

interface IncomingImagePart {
  base64: string;
  mimeType?: string;
}

interface RequestLike {
  method?: string;
  body?: unknown;
}

interface ResponseLike {
  status: (code: number) => ResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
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

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      errorCode: 'MISSING_GEMINI_KEY',
      error: 'Server GEMINI_API_KEY environment variable is not configured.',
    });
    return;
  }

  try {
    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body) as { images?: IncomingImagePart[]; fileName?: string })
        : ((req.body ?? {}) as { images?: IncomingImagePart[]; fileName?: string });

    const images = Array.isArray(body.images) ? body.images : [];
    const fileName = typeof body.fileName === 'string' ? body.fileName : 'document';

    if (images.length === 0 || !images[0]?.base64) {
      res.status(400).json({ error: 'At least one base64 document image is required.' });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });

    const parts = [
      {
        text: `Inspect the rendered document page(s) for "${fileName}". Carefully evaluate:
- Micro-Typography & Kerning Shifts (12-digit Aadhaar numbers, DOBs, names, PIN codes, background haloing, misaligned baselines)
- Portrait Photo & Emblem/Header Splicing (edge haloing, mismatched grain/blur around face portrait, Ashoka pillar, UIDAI header, or seals)
- QR Code Distortion & Pasted QR Blocks (stretched aspect ratio, low-resolution QR paste boundaries)
- Internal Content, Seals & Logic (invoice math, dates, stamps)
Frame all outputs strictly as forensic/visual indicators to assist manual verification (e.g. mAadhaar QR scan or direct issuer check). Return JSON only.`,
      },
      ...images.slice(0, 2).map((img) => ({
        inlineData: {
          data: img.base64,
          mimeType: img.mimeType || 'image/jpeg',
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
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.status(200).json({
      ...parsed,
      executionMode: 'SERVER_PROXY',
      model: 'gemini-2.5-flash',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini AI triage request failed.';
    res.status(500).json({ error: message });
  }
}
