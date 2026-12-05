import { ElaHotspot, ForensicCheck, TriageBadgeStatus, TriageDistinctionItem } from '../forensics/types';

export interface BackendAnalyzeResponse {
  engine: 'PYTHON_FASTAPI_LLM' | 'PYTHON_FASTAPI_DETERMINISTIC';
  sha256: string;
  llm_result: {
    document_type: string;
    triage_status: TriageBadgeStatus;
    checks: {
      check_name: string;
      status: 'PASS' | 'WARNING' | 'FAIL';
      region: string;
      bbox?: { x: number; y: number; w: number; h: number } | null;
      explanation: string;
      verification_tip: string;
    }[];
    reviewer_summary: string;
    benign_edits?: TriageDistinctionItem[];
    fraudulent_indicators?: TriageDistinctionItem[];
  };
  prechecks: {
    kind: string;
    metadata: Record<string, unknown>;
    fonts: string[];
    urls: string[];
    qr_codes: string[];
    eof_count: number;
    page_dimensions: { page: number; widthPt: number; heightPt: number }[];
    ocr_text_excerpt: string;
    ela_heatmap_data_url?: string | null;
    page_preview_data_url?: string | null;
    ela_hotspots?: ElaHotspot[];
    ela_mean_error?: number;
    ela_max_error?: number;
  };
}

export async function callHybridBackendAnalyze(
  file: File,
  documentTypeHint: string
): Promise<BackendAnalyzeResponse | null> {
  if (typeof window === 'undefined') return null;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);

  try {
    const form = new FormData();
    form.append('file', file);
    if (documentTypeHint && documentTypeHint !== 'Auto-Detect') {
      form.append('document_type_hint', documentTypeHint);
    }

    const res = await fetch('/api/analyze', {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as BackendAnalyzeResponse;
    if (!data || !data.llm_result) return null;
    return data;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function mapBackendChecksToForensicChecks(
  backendChecks: BackendAnalyzeResponse['llm_result']['checks']
): ForensicCheck[] {
  return backendChecks.map((ch, idx) => ({
    id: `hybrid-check-${idx}`,
    title: ch.check_name,
    status: ch.status === 'FAIL' ? 'FLAG' : ch.status === 'WARNING' ? 'WARN' : 'PASS',
    explanation: ch.explanation,
    reviewerAction: ch.verification_tip,
    region: ch.region,
    bbox: ch.bbox ?? undefined,
    source: 'hybrid-llm',
  }));
}
