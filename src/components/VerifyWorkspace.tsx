import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Database,
  Download,
  FileCheck2,
  FileJson,
  FileText,
  GitCompare,
  Info,
  Layers,
  Link2,
  Lock,
  PlayCircle,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  AnchoredDocumentRecord,
  useAnchoredDocs,
} from '../context/AnchoredDocsContext';
import { useLanguage } from '../i18n/LanguageContext';
import { VerificationReceipt, parseVerificationReceipt } from '../lib/crypto/ledger';
import {
  AiConfigMissingError,
  AiVisualTriageResult,
  runAiVisualTriage,
} from '../lib/forensics/aiVisualInspector';
import { analyzeDocument } from '../lib/forensics/analyzeDocument';
import { DocumentCategory, ForensicCheckStatus, ForensicReport } from '../lib/forensics/types';
import { AiVisualTriagePanel } from './AiVisualTriagePanel';
import { CornerReticles, TelemetrySparkline } from './CyberHudPrimitives';
import { LiquidTabs } from './LiquidTabs';
import { SideBySideDocumentViewer } from './SideBySideDocumentViewer';

export interface VerifyPreloadPayload {
  id: number;
  file: File;
  receipt?: VerificationReceipt | null;
  scenarioLabel?: string;
}

interface VerifyWorkspaceProps {
  preload?: VerifyPreloadPayload | null;
  compactExplanations?: boolean;
  defaultCategory?: DocumentCategory;
}

const CATEGORIES: DocumentCategory[] = [
  'Auto-Detect',
  'Government ID / Aadhaar',
  'Certificate',
  'Invoice',
  'Offer Letter',
  'Approval Document',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const VerifyWorkspace: React.FC<VerifyWorkspaceProps> = ({
  preload,
  compactExplanations = false,
  defaultCategory = 'Auto-Detect',
}) => {
  const { t, tCategory, tBadge, tCheck } = useLanguage();
  const { anchoredDocs, getAnchoredFile, hasAnchoredFileBlob } = useAnchoredDocs();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentCategory, setDocumentCategory] = useState<DocumentCategory>(defaultCategory);
  const [receipt, setReceipt] = useState<VerificationReceipt | null>(null);
  const [receiptText, setReceiptText] = useState<string>('');
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [showReceiptPaste, setShowReceiptPaste] = useState<boolean>(false);

  const [isDraggingDoc, setIsDraggingDoc] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [report, setReport] = useState<ForensicReport | null>(null);
  const [scenarioBanner, setScenarioBanner] = useState<string | null>(null);
  const [activeCheckId, setActiveCheckId] = useState<string | null>(null);

  const [merkleDrawerOpen, setMerkleDrawerOpen] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [loadingAnchoredId, setLoadingAnchoredId] = useState<string | null>(null);
  const [anchoredNotice, setAnchoredNotice] = useState<string | null>(null);
  const [pinnedCompareRecord, setPinnedCompareRecord] = useState<AnchoredDocumentRecord | null>(null);

  // Opt-in Gemini AI Visual & Layout Triage state (never triggered automatically)
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiResult, setAiResult] = useState<AiVisualTriageResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMissingConfig, setAiMissingConfig] = useState<boolean>(false);

  const docInputRef = useRef<HTMLInputElement>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const lastHandledPreloadIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setDocumentCategory(defaultCategory);
    }
  }, [defaultCategory, selectedFile]);

  const resetAiTriage = useCallback(() => {
    setAiLoading(false);
    setAiResult(null);
    setAiError(null);
    setAiMissingConfig(false);
  }, []);

  const runAnalysis = useCallback(
    async (file: File, activeReceipt: VerificationReceipt | null, category: DocumentCategory) => {
      setIsAnalyzing(true);
      try {
        const result = await analyzeDocument(file, activeReceipt, category);
        setReport(result);
        setActiveCheckId(result.checks[0]?.id ?? null);
        if (result.receipt || result.ledgerVerification) {
          setMerkleDrawerOpen(true);
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!preload || lastHandledPreloadIdRef.current === preload.id) return;
    lastHandledPreloadIdRef.current = preload.id;
    setSelectedFile(preload.file);
    const nextReceipt = preload.receipt ?? null;
    setReceipt(nextReceipt);
    setReceiptText(nextReceipt ? JSON.stringify(nextReceipt, null, 2) : '');
    setReceiptError(null);
    setPinnedCompareRecord(null);
    setAnchoredNotice(null);
    setScenarioBanner(preload.scenarioLabel ?? null);
    resetAiTriage();
    void runAnalysis(preload.file, nextReceipt, documentCategory);
  }, [preload, runAnalysis, documentCategory, resetAiTriage]);

  const handleDocumentSelected = async (file: File) => {
    setScenarioBanner(null);
    setSelectedFile(file);
    resetAiTriage();
    await runAnalysis(file, receipt, documentCategory);
  };

  const handleCategoryChange = async (cat: DocumentCategory) => {
    setDocumentCategory(cat);
    if (selectedFile) {
      await runAnalysis(selectedFile, receipt, cat);
    }
  };

  const handleReceiptJsonString = async (raw: string) => {
    setReceiptText(raw);
    if (!raw.trim()) {
      setReceipt(null);
      setReceiptError(null);
      if (selectedFile) await runAnalysis(selectedFile, null, documentCategory);
      return;
    }

    const parsed = parseVerificationReceipt(raw);
    if (!parsed.receipt) {
      setReceiptError(parsed.error ?? 'Invalid Verification Receipt JSON.');
      return;
    }

    setReceiptError(null);
    setReceipt(parsed.receipt);
    setShowReceiptPaste(false);
    if (selectedFile) {
      await runAnalysis(selectedFile, parsed.receipt, documentCategory);
    }
  };

  const handleReceiptFileUpload = async (file: File) => {
    const text = await file.text();
    await handleReceiptJsonString(text);
  };

  const handleClearReceipt = async () => {
    setReceipt(null);
    setReceiptText('');
    setReceiptError(null);
    setPinnedCompareRecord(null);
    setAnchoredNotice(null);
    if (selectedFile) {
      await runAnalysis(selectedFile, null, documentCategory);
    }
  };

  const handleClearAll = () => {
    setSelectedFile(null);
    setReceipt(null);
    setReceiptText('');
    setReceiptError(null);
    setReport(null);
    setScenarioBanner(null);
    setAnchoredNotice(null);
    setPinnedCompareRecord(null);
    setMerkleDrawerOpen(false);
    setActiveCheckId(null);
    resetAiTriage();
  };

  const handleLoadAndVerifyAnchoredRecord = async (record: AnchoredDocumentRecord) => {
    setLoadingAnchoredId(record.id);
    setPinnedCompareRecord(null);
    setReceiptError(null);
    try {
      const parsed = parseVerificationReceipt(record.receiptJson);
      const liveFile = await getAnchoredFile(record.id);

      if (!parsed.receipt) {
        setReceiptError(parsed.error ?? 'Stored receipt JSON could not be parsed.');
        return;
      }

      setReceipt(parsed.receipt);
      setReceiptText(record.receiptJson);

      if (!liveFile) {
        setAnchoredNotice(
          `Attached Merkle receipt for "${record.fileName}" (${record.batchId}). Re-drop the original file into the Document Dropzone below to complete SHA-256 verification.`
        );
        return;
      }

      const nextCat =
        record.docCategory && record.docCategory !== 'Auto-Detect'
          ? record.docCategory
          : documentCategory;
      if (nextCat !== documentCategory) {
        setDocumentCategory(nextCat);
      }

      setSelectedFile(liveFile);
      setScenarioBanner(`Anchored Record: ${record.fileName} (${record.batchId})`);
      setAnchoredNotice(
        `Loaded "${record.fileName}" + Merkle receipt from Issue & Anchor (${record.batchId}) and completed full SHA-256 + forensic audit.`
      );
      resetAiTriage();
      await runAnalysis(liveFile, parsed.receipt, nextCat);
    } finally {
      setLoadingAnchoredId(null);
    }
  };

  const handleCompareAgainstAnchoredRecord = async (record: AnchoredDocumentRecord) => {
    const parsed = parseVerificationReceipt(record.receiptJson);
    if (!parsed.receipt) {
      setReceiptError(parsed.error ?? 'Stored receipt JSON could not be parsed.');
      return;
    }

    setReceiptError(null);
    setReceipt(parsed.receipt);
    setReceiptText(record.receiptJson);
    setPinnedCompareRecord(record);
    setScenarioBanner(null);
    setAnchoredNotice(
      `Tamper Comparison Armed against "${record.fileName}" (${record.batchId} • Expected SHA-256: ${record.sha256Hash.slice(0, 14)}…). Drop or choose any modified copy in the Document Dropzone to inspect hash divergence and forensic flags.`
    );

    if (selectedFile && selectedFile.name !== record.fileName) {
      await runAnalysis(selectedFile, parsed.receipt, documentCategory);
      return;
    }

    // Clear stale original file so dropping or choosing a suspected copy stands out clearly
    if (selectedFile && selectedFile.name === record.fileName) {
      setSelectedFile(null);
      setReport(null);
      setActiveCheckId(null);
      resetAiTriage();
    }
  };

  const handleRunAiTriage = async () => {
    if (!selectedFile) return;
    setAiLoading(true);
    setAiError(null);
    setAiMissingConfig(false);
    try {
      const result = await runAiVisualTriage(selectedFile);
      setAiResult(result);
    } catch (err) {
      if (err instanceof AiConfigMissingError) {
        setAiMissingConfig(true);
      } else {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Unable to complete AI Visual & Layout Triage.'
        );
      }
    } finally {
      setAiLoading(false);
    }
  };

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadTriageReport = () => {
    if (!report) return;
    const payload = {
      exportedBy: 'DocuSeal Sentinel (Hybrid Forensics & Merkle Triage)',
      disclaimer:
        'Automated forensic & cryptographic triage assists manual verification and does not constitute legal proof.',
      document_type: report.documentType,
      triage_status: report.triageStatus,
      reviewer_summary: report.reviewerSummary,
      ...report,
      ...(aiResult ? { aiVisualTriage: aiResult } : {}),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triage-report-${report.metadata.fileName.replace(/[^a-z0-9._-]/gi, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const checkBadge = (status: ForensicCheckStatus) => {
    const label = tBadge(status);
    if (status === 'PASS') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#14532D]/35 bg-[#14532D]/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#14532D] dark:border-[#00F0FF]/50 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {label}
        </span>
      );
    }
    if (status === 'WARN') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#B45309]/35 bg-[#B45309]/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#B45309] dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-[#C084FC]">
          <AlertTriangle className="h-3.5 w-3.5" />
          {label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#BE123C]/35 bg-[#BE123C]/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]">
        <XCircle className="h-3.5 w-3.5" />
        {label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header + Live Privacy HUD */}
      <div className="cyber-panel relative flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <CornerReticles tone="amethyst" />
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#00F0FF]">
            <Radio className="h-3 w-3 ds-pulse-node" />
            <span>{t('verifyModuleTag')}</span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F3D24] dark:text-white sm:text-2xl">
            {t('verifyTitle')}
          </h1>
          <p className="mt-1 text-sm text-[#3D5245] dark:text-slate-300">
            {t('verifySubtitle')}
          </p>
        </div>

        <div className="glass-surface flex shrink-0 items-center gap-3 rounded-xl px-4 py-2.5 text-xs">
          <Lock className="h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
          <div>
            <div className="font-mono font-bold text-[#14532D] dark:text-[#00F0FF]">
              {t('localByDefault')}
            </div>
            <div className="text-[11px] text-[#3D5245] dark:text-slate-400">
              {t('aiOptInNote')}
            </div>
          </div>
          <TelemetrySparkline tone="cyan" />
        </div>
      </div>

      {/* Liquid Display Tabs for Document Category Mode */}
      <div className="cyber-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3D5245] dark:text-[#C084FC]">
          {t('categoryModeLabel')}
        </span>
        <LiquidTabs
          size="sm"
          ariaLabel={t('categoryModeLabel')}
          activeId={documentCategory}
          onSelect={(cat) => void handleCategoryChange(cat)}
          items={CATEGORIES.map((cat) => ({
            id: cat,
            label: tCategory(cat),
          }))}
        />
      </div>

      {scenarioBanner && (
        <div className="glass-surface flex items-center justify-between gap-3 rounded-xl border-[#14532D]/35 px-4 py-3 text-sm text-[#0F3D24] dark:border-[#00F0FF]/35 dark:text-slate-100">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
            <span>
              <strong className="font-mono text-xs uppercase text-[#14532D] dark:text-[#67E8F9]">
                Sandbox Loaded:{' '}
              </strong>
              {scenarioBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearAll}
            className="font-mono text-xs font-bold text-[#14532D] underline hover:text-[#0F3D24] dark:text-[#C084FC] dark:hover:text-[#00F0FF]"
          >
            RESET
          </button>
        </div>
      )}

      {/* Recently Anchored Records (Live Session & Ledger) */}
      <div className="cyber-panel-cyan relative rounded-2xl p-5">
        <CornerReticles tone="cyan" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#14532D] dark:text-[#00F0FF]">
              <Database className="h-3.5 w-3.5" />
              <span>LIVE ISSUE &amp; ANCHOR SYNC</span>
            </div>
            <h2 className="mt-1 font-sans text-base font-bold text-[#0F3D24] dark:text-white">
              Recently Anchored Records (Live Session &amp; Ledger)
            </h2>
            <p className="mt-0.5 text-xs text-[#3D5245] dark:text-slate-300">
              Files sealed in Batch Issuer &amp; Seal appear here automatically—load originals in one click or compare tampered copies.
            </p>
          </div>
          <span className="glass-surface inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1 font-mono text-[11px] font-bold text-[#14532D] sm:self-center dark:text-[#00F0FF]">
            <Sparkles className="h-3.5 w-3.5" />
            {anchoredDocs.length} RECORD{anchoredDocs.length === 1 ? '' : 'S'} SYNCED
          </span>
        </div>

        {anchoredDocs.length === 0 ? (
          <div className="glass-surface mt-4 rounded-xl border-dashed p-4 text-xs text-[#3D5245] dark:text-slate-400">
            No records have been anchored in <strong className="text-[#0F3D24] dark:text-white">Issue &amp; Anchor</strong> yet during this browser session. Switch to a Certificate Adder login to upload &amp; anchor documents, or explore pre-seeded batches in <strong className="text-[#0F3D24] dark:text-white">Anchored Ledger</strong>.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {anchoredDocs.map((rec) => {
              const hasLiveBlob = hasAnchoredFileBlob(rec.id);
              const isPinnedCompare = pinnedCompareRecord?.id === rec.id;
              const isLoadingThis = loadingAnchoredId === rec.id;
              return (
                <div
                  key={rec.id}
                  className={`glass-surface flex flex-col justify-between gap-3 rounded-xl p-4 transition ${
                    isPinnedCompare
                      ? 'ring-2 ring-[#B45309] dark:ring-[#FF2A6D]'
                      : 'hover:border-[#14532D]/45 dark:hover:border-[#00F0FF]/45'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 truncate text-sm font-bold text-[#0F3D24] dark:text-white">
                        <FileText className="h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
                        <span className="truncate">{rec.fileName}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          hasLiveBlob
                            ? 'border-[#14532D]/35 bg-[#14532D]/10 text-[#14532D] dark:border-[#00F0FF]/45 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]'
                            : 'border-[#B45309]/35 bg-[#B45309]/10 text-[#B45309] dark:border-[#A855F7]/45 dark:bg-[#A855F7]/15 dark:text-[#C084FC]'
                        }`}
                      >
                        {hasLiveBlob ? 'LIVE BLOB READY' : 'RECEIPT ONLY'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#3D5245] dark:text-slate-300">
                      <span className="font-semibold text-[#0F3D24] dark:text-slate-200">
                        {rec.batchLabel}
                      </span>
                      <span className="glass-surface rounded px-1.5 py-0.5 font-mono text-[10px] text-[#14532D] dark:text-[#C084FC]">
                        {rec.batchId}
                      </span>
                      <span className="glass-surface rounded px-1.5 py-0.5 font-mono text-[10px] text-[#3D5245] dark:text-slate-300">
                        {rec.docCategory}
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                        {formatBytes(rec.fileSize)}
                      </span>
                    </div>

                    <div className="space-y-1 pt-1 font-mono text-[11px]">
                      <div className="truncate text-[#3D5245] dark:text-slate-300">
                        SHA-256:{' '}
                        <span className="font-semibold text-[#14532D] dark:text-[#67E8F9]">
                          {rec.sha256Hash.slice(0, 12)}…{rec.sha256Hash.slice(-6)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="glass-surface inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold text-[#14532D] dark:text-[#00F0FF]">
                          MERKLE ROOT: {rec.merkleRoot.slice(0, 10)}…{rec.merkleRoot.slice(-4)}
                        </span>
                        <span className="text-[10px] text-[#64748B] dark:text-slate-400">
                          {new Date(rec.anchoredAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-900/10 pt-2.5 dark:border-[#8B5CF6]/20">
                    <button
                      type="button"
                      disabled={isLoadingThis}
                      onClick={() => void handleLoadAndVerifyAnchoredRecord(rec)}
                      className="magnetic-glow inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-2 font-mono text-[11px] font-bold text-white transition hover:bg-[#0F3D24] disabled:opacity-60 dark:bg-[#00F0FF] dark:text-[#030305] dark:hover:bg-[#67E8F9]"
                    >
                      <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                      {isLoadingThis ? 'Loading…' : 'Load & Verify Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCompareAgainstAnchoredRecord(rec)}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-[11px] font-bold transition ${
                        isPinnedCompare
                          ? 'border-[#B45309] bg-[#B45309]/15 text-[#B45309] dark:border-[#FF2A6D] dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]'
                          : 'glass-surface border-slate-900/20 text-[#0F3D24] hover:border-[#B45309]/60 hover:text-[#B45309] dark:border-[#A855F7]/45 dark:text-[#C084FC] dark:hover:border-[#FF2A6D]/60 dark:hover:text-[#FF2A6D]'
                      }`}
                    >
                      <GitCompare className="h-3.5 w-3.5 shrink-0" />
                      Compare Tampered Copy Against This Record
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {(anchoredNotice || pinnedCompareRecord) && (
        <div
          className={`flex flex-col gap-2.5 rounded-xl border px-4 py-3 text-xs backdrop-blur-md sm:flex-row sm:items-center sm:justify-between ${
            pinnedCompareRecord
              ? 'border-[#B45309]/45 bg-[#FEF3C7]/75 text-[#0F3D24] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/12 dark:text-slate-100'
              : 'border-[#14532D]/35 bg-[#EDE3D2]/85 text-[#0F3D24] dark:border-[#00F0FF]/45 dark:bg-[#00F0FF]/10 dark:text-slate-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {pinnedCompareRecord ? (
              <GitCompare className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309] dark:text-[#FF2A6D]" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
            )}
            <span>{anchoredNotice}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {pinnedCompareRecord && (
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="rounded-lg bg-[#B45309] px-3 py-1.5 font-mono text-[11px] font-bold text-white hover:bg-[#92400E] dark:bg-[#FF2A6D] dark:hover:bg-[#FF2A6D]/85"
              >
                Select Suspected Copy
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setAnchoredNotice(null);
                setPinnedCompareRecord(null);
              }}
              className="font-mono text-[11px] font-bold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Uploaders Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingDoc(true);
            }}
            onDragLeave={() => setIsDraggingDoc(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingDoc(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleDocumentSelected(file);
            }}
            onClick={() => docInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') docInputRef.current?.click();
            }}
            className={`cyber-panel-cyan relative flex h-full min-h-[195px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-6 text-center transition ${
              isDraggingDoc
                ? 'border-[#14532D] bg-[#14532D]/10 dark:border-[#00F0FF] dark:bg-[#00F0FF]/10'
                : 'border-slate-900/20 hover:border-[#14532D]/70 dark:border-[#8B5CF6]/45 dark:hover:border-[#00F0FF]/70'
            }`}
          >
            <CornerReticles tone="cyan" />

            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleDocumentSelected(file);
                e.target.value = '';
              }}
            />

            <div className="glass-surface relative z-10 mb-3 flex h-12 w-12 items-center justify-center rounded-full text-[#14532D] dark:text-[#00F0FF]">
              <Upload className="h-6 w-6" />
            </div>

            {selectedFile ? (
              <div className="relative z-10 space-y-1">
                <p className="font-mono text-sm font-bold text-[#14532D] dark:text-[#00F0FF]">
                  {selectedFile.name}
                </p>
                <p className="font-mono text-xs text-[#3D5245] dark:text-slate-300">
                  {formatBytes(selectedFile.size)} &bull; Click or drop another file to replace
                </p>
              </div>
            ) : (
              <div className="relative z-10 space-y-1">
                <p className="text-sm font-semibold text-[#0F3D24] dark:text-white">
                  {t('dropPrompt')}
                </p>
                <p className="font-mono text-xs text-[#3D5245] dark:text-[#C084FC]/85">
                  {t('dropSub')}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="cyber-panel relative flex h-full flex-col justify-between rounded-2xl p-5">
            <CornerReticles tone="amethyst" />
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileJson className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
                  <h2 className="font-sans text-sm font-bold text-[#0F3D24] dark:text-white">
                    {t('receiptOptionalTitle')}
                  </h2>
                </div>
                {receipt && (
                  <button
                    type="button"
                    onClick={handleClearReceipt}
                    className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#BE123C] hover:underline dark:text-[#FF2A6D]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    CLEAR
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-[#3D5245] dark:text-slate-300">
                {t('receiptOptionalSub')}
              </p>

              {receipt ? (
                <div className="glass-surface mt-3 rounded-xl p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#0F3D24] dark:text-white">
                    <span className="truncate">{receipt.batchLabel}</span>
                    <span className="glass-surface shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#14532D] dark:text-[#C084FC]">
                      {receipt.batchId}
                    </span>
                  </div>
                  <p className="mt-1 text-[#3D5245] dark:text-slate-300">
                    Issuer: {receipt.issuerName}
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-[#14532D] dark:text-[#00F0FF]">
                    Proof steps: {receipt.proof.length} &bull; Root:{' '}
                    {receipt.merkleRoot.slice(0, 16)}…
                  </p>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    ref={receiptInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleReceiptFileUpload(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => receiptInputRef.current?.click()}
                    className="magnetic-glow inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F3D24] dark:border-[#00F0FF]/40 dark:bg-[#0D0D14]/90 dark:text-[#00F0FF] dark:hover:bg-[#00F0FF]/10"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {t('uploadJsonReceipt')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReceiptPaste((prev) => !prev)}
                    className="glass-surface inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#0F3D24] hover:border-[#14532D]/50 dark:text-[#C084FC] dark:hover:border-[#00F0FF]/45 dark:hover:text-white"
                  >
                    {showReceiptPaste ? t('hidePasteBox') : t('pasteReceiptJson')}
                  </button>
                </div>
              )}

              {showReceiptPaste && !receipt && (
                <div className="mt-3 space-y-2">
                  <textarea
                    rows={4}
                    value={receiptText}
                    onChange={(e) => setReceiptText(e.target.value)}
                    placeholder='{"docHash": "...", "merkleRoot": "...", "proof": [...], "batchId": "...", "issuerName": "...", "timestamp": "..."}'
                    className="w-full rounded-lg border border-slate-900/15 bg-[#FAF6F0]/85 p-2.5 font-mono text-xs text-[#0F3D24] placeholder:text-slate-400 backdrop-blur-md focus:border-[#14532D] focus:outline-none dark:border-[#8B5CF6]/35 dark:bg-[#030305]/90 dark:text-[#67E8F9] dark:placeholder:text-slate-600 dark:focus:border-[#00F0FF]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleReceiptJsonString(receiptText)}
                    className="rounded-lg bg-[#14532D] px-3 py-1.5 font-mono text-xs font-bold text-white hover:bg-[#0F3D24] dark:bg-[#00F0FF] dark:text-[#030305] dark:hover:bg-[#67E8F9]"
                  >
                    {t('applyReceiptJson')}
                  </button>
                </div>
              )}

              {receiptError && (
                <p className="mt-2 font-mono text-xs font-medium text-[#BE123C] dark:text-[#FF2A6D]">
                  {receiptError}
                </p>
              )}
            </div>

            <div className="mt-3 border-t border-slate-900/10 pt-2.5 font-mono text-[11px] text-[#3D5245] dark:border-[#8B5CF6]/20 dark:text-slate-400">
              {t('autoMatchNote')}
            </div>
          </div>
        </div>
      </div>

      {/* Loading Indicator */}
      {isAnalyzing && (
        <div className="cyber-panel-cyan relative rounded-2xl p-8 text-center">
          <CornerReticles tone="cyan" />
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#14532D] border-t-transparent dark:border-[#00F0FF]" />
          <p className="mt-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#14532D] dark:text-[#00F0FF]">
            {t('analyzingBanner')}
          </p>
        </div>
      )}

      {/* Results View */}
      {!isAnalyzing && report && selectedFile && (
        <div className="space-y-6">
          {/* Triage Verdict Banner */}
          <div
            className={`relative rounded-2xl border p-5 backdrop-blur-xl sm:p-6 ${
              report.triageStatus === 'LIKELY_AUTHENTIC'
                ? 'border-[#14532D]/40 bg-gradient-to-r from-[#FAF6F0]/90 via-[#EDE3D2]/85 to-[#DCE7DF]/90 text-[#0F3D24] dark:border-[#00F0FF]/55 dark:from-[#0D0D14]/95 dark:via-[#071820]/80 dark:to-[#0D0D14]/95 dark:text-white'
                : report.triageStatus === 'NEEDS_MANUAL_VERIFICATION'
                  ? 'border-[#B45309]/40 bg-gradient-to-r from-[#FAF6F0]/90 via-[#FEF3C7]/75 to-[#EDE3D2]/90 text-[#0F3D24] dark:border-[#A855F7]/60 dark:from-[#0D0D14]/95 dark:via-[#170F26]/80 dark:to-[#0D0D14]/95 dark:text-white'
                  : 'border-[#BE123C]/45 bg-gradient-to-r from-[#FAF6F0]/90 via-[#FFF1F2]/85 to-[#EDE3D2]/90 text-[#0F3D24] dark:border-[#FF2A6D]/65 dark:from-[#0D0D14]/95 dark:via-[#220915]/80 dark:to-[#0D0D14]/95 dark:text-white'
            }`}
          >
            <CornerReticles
              tone={
                report.triageStatus === 'LIKELY_AUTHENTIC'
                  ? 'cyan'
                  : report.triageStatus === 'NEEDS_MANUAL_VERIFICATION'
                    ? 'amethyst'
                    : 'magenta'
              }
            />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 shrink-0">
                  {report.triageStatus === 'LIKELY_AUTHENTIC' ? (
                    <ShieldCheck className="h-8 w-8 text-[#14532D] dark:text-[#00F0FF]" />
                  ) : report.triageStatus === 'NEEDS_MANUAL_VERIFICATION' ? (
                    <AlertTriangle className="h-8 w-8 text-[#B45309] dark:text-[#A855F7]" />
                  ) : (
                    <ShieldAlert className="h-8 w-8 text-[#BE123C] dark:text-[#FF2A6D]" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                      {t('triageStatusLabel')}
                    </span>
                    <span
                      className={`rounded-md border px-2.5 py-0.5 font-mono text-xs font-bold ${
                        report.triageStatus === 'LIKELY_AUTHENTIC'
                          ? 'border-[#14532D]/35 bg-[#14532D]/10 text-[#14532D] dark:border-[#00F0FF]/50 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]'
                          : report.triageStatus === 'NEEDS_MANUAL_VERIFICATION'
                            ? 'border-[#B45309]/35 bg-[#B45309]/10 text-[#B45309] dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-[#C084FC]'
                            : 'border-[#BE123C]/40 bg-[#BE123C]/10 text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]'
                      }`}
                    >
                      {report.overallStatus === 'VERIFIED_ORIGINAL'
                        ? `VERIFIED ORIGINAL · ${t('verdictLikelyAuthentic')}`
                        : report.triageStatus === 'NEEDS_MANUAL_VERIFICATION'
                          ? t('verdictManualReview')
                          : t('verdictHighRisk')}
                    </span>
                    {report.ledgerVerification?.docHashMatchesReceipt &&
                      report.ledgerVerification?.merkleProofValid &&
                      report.ledgerVerification?.merkleRootMatchesLedger && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#14532D]/40 bg-[#14532D]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#14532D] dark:border-[#00F0FF]/55 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]">
                          <ShieldCheck className="h-3 w-3" />
                          CRYPTO SEAL: VERIFIED ORIGINAL
                        </span>
                      )}
                    <span className="glass-surface inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] text-[#3D5245] dark:text-[#67E8F9]">
                      <Cpu className="h-3 w-3" />
                      {report.hybridEngineSource}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-sans text-base font-bold text-[#0F3D24] dark:text-white sm:text-lg">
                    {report.reviewerSummary}
                  </h2>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTriageReport}
                  className="magnetic-glow inline-flex items-center gap-2 rounded-lg border border-[#14532D] bg-[#14532D] px-4 py-2.5 font-mono text-xs font-bold text-white hover:bg-[#0F3D24] dark:border-[#00F0FF]/45 dark:bg-[#030305]/85 dark:text-[#00F0FF] dark:hover:bg-[#00F0FF] dark:hover:text-[#030305]"
                >
                  <Download className="h-4 w-4" />
                  {t('downloadTriageReport')}
                </button>
              </div>
            </div>
          </div>

          {/* Cryptographic Comparison Diff vs Expected Anchored Record */}
          {report.receipt &&
            report.ledgerVerification &&
            (!report.ledgerVerification.docHashMatchesReceipt ||
              !report.ledgerVerification.merkleProofValid) && (
              <div className="rounded-2xl border border-[#BE123C]/45 bg-[#FFF1F2]/90 p-4 text-xs text-[#0F3D24] backdrop-blur-xl dark:border-[#FF2A6D]/60 dark:bg-[#220915]/85 dark:text-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#BE123C] dark:text-[#FF2A6D]">
                    <GitCompare className="h-4 w-4" />
                    SHA-256 &amp; MERKLE ROOT MISMATCH VS ANCHORED RECORD (
                    {report.receipt.batchId})
                  </div>
                  <span className="rounded border border-[#BE123C]/40 bg-[#BE123C]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/20 dark:text-[#FF2A6D]">
                    TAMPERED OR DIFFERENT FILE DETECTED
                  </span>
                </div>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div className="glass-surface rounded-xl p-3">
                    <p className="font-mono text-[10px] font-bold uppercase text-[#3D5245] dark:text-slate-400">
                      Expected Anchored Record ({
                      report.receipt.fileName ?? report.receipt.batchLabel})
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] font-semibold text-[#14532D] dark:text-[#00F0FF]">
                      SHA-256: {report.receipt.docHash}
                    </p>
                    <p className="mt-1 break-all font-mono text-[10px] text-[#3D5245] dark:text-[#C084FC]">
                      Merkle Root: {report.receipt.merkleRoot}
                    </p>
                  </div>
                  <div className="glass-surface rounded-xl p-3">
                    <p className="font-mono text-[10px] font-bold uppercase text-[#3D5245] dark:text-slate-400">
                      Dropped / Inspected Copy ({report.metadata.fileName})
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] font-semibold text-[#BE123C] dark:text-[#FF2A6D]">
                      SHA-256: {report.metadata.sha256}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-[#BE123C] dark:text-[#FF2A6D]">
                      Inclusion Proof: FAILED (leaf does not resolve to anchored Merkle root)
                    </p>
                  </div>
                </div>
              </div>
            )}

          {/* Side-by-Side Interactive Viewer + Explainable Triage Checks */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Column: Side-by-Side Document Viewer + Metadata & Pre-Checks */}
            <div className="space-y-5 lg:col-span-6">
              <SideBySideDocumentViewer
                file={selectedFile}
                report={report}
                activeCheckId={activeCheckId}
                onSelectCheck={(id) => setActiveCheckId(id)}
              />

              {/* Benign Edits vs. Fraudulent Tampering Breakdown */}
              <div className="cyber-panel relative rounded-2xl p-5">
                <CornerReticles tone="amethyst" />
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#0F3D24] dark:text-white">
                  {t('benignVsFraudTitle')}
                </h3>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="glass-surface rounded-xl border-[#14532D]/25 p-3.5 dark:border-[#00F0FF]/30">
                    <div className="font-mono text-[11px] font-bold uppercase text-[#14532D] dark:text-[#00F0FF]">
                      {t('benignTitle')} ({report.benignEdits.length})
                    </div>
                    <ul className="mt-2 space-y-2 text-xs text-[#3D5245] dark:text-slate-300">
                      {report.benignEdits.map((b, i) => (
                        <li key={`${b.title}-${i}`}>
                          <span className="font-semibold text-[#0F3D24] dark:text-white">
                            {b.title}:
                          </span>{' '}
                          {b.detail}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#BE123C]/25 bg-[#FFF1F2]/70 p-3.5 backdrop-blur-md dark:border-[#FF2A6D]/35 dark:bg-[#0D0D14]/85">
                    <div className="font-mono text-[11px] font-bold uppercase text-[#BE123C] dark:text-[#FF2A6D]">
                      {t('fraudTitle')} ({report.fraudulentIndicators.length})
                    </div>
                    {report.fraudulentIndicators.length === 0 ? (
                      <p className="mt-2 text-xs text-[#3D5245] dark:text-slate-400">
                        {t('noFraudSignals')}
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-2 text-xs text-[#3D5245] dark:text-slate-300">
                        {report.fraudulentIndicators.map((f, i) => (
                          <li key={`${f.title}-${i}`}>
                            <span className="font-semibold text-[#BE123C] dark:text-[#FF2A6D]">
                              {f.title}:
                            </span>{' '}
                            {f.detail}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* Extracted Metadata, Fonts & URLs Telemetry */}
              <div className="cyber-panel-cyan relative rounded-2xl p-5">
                <CornerReticles tone="cyan" />
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#0F3D24] dark:text-[#C084FC]">
                    <FileText className="h-4 w-4 text-[#14532D] dark:text-[#A855F7]" />
                    {t('extractedMetaTitle')}
                  </h3>
                  <Activity className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
                </div>

                <dl className="space-y-3 text-xs">
                  <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                    <dt className="font-mono text-[#3D5245] dark:text-slate-400">FILE_NAME</dt>
                    <dd className="max-w-[60%] truncate font-semibold text-[#0F3D24] dark:text-white">
                      {report.metadata.fileName}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                    <dt className="font-mono text-[#3D5245] dark:text-slate-400">BYTE_SIZE</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[#14532D] dark:text-[#67E8F9]">
                      {formatBytes(report.metadata.fileSizeBytes)}
                    </dd>
                  </div>
                  <div className="border-b border-slate-900/10 pb-2.5 dark:border-[#8B5CF6]/20">
                    <div className="flex items-center justify-between">
                      <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                        SHA-256_DIGEST
                      </dt>
                      <button
                        type="button"
                        onClick={() => void copyValue('meta-sha', report.metadata.sha256)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#14532D] hover:underline dark:text-[#00F0FF]"
                      >
                        {copiedKey === 'meta-sha' ? (
                          <>
                            <Check className="h-3 w-3" /> COPIED
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> COPY
                          </>
                        )}
                      </button>
                    </div>
                    <dd className="glass-surface mt-1 break-all rounded-lg p-2 font-mono text-[11px] text-[#14532D] dark:text-[#00F0FF]">
                      {report.metadata.sha256}
                    </dd>
                  </div>

                  {report.metadata.details?.kind === 'pdf' && (
                    <>
                      <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          PRODUCER / CREATOR
                        </dt>
                        <dd className="max-w-[60%] break-words text-right font-medium text-[#0F3D24] dark:text-white">
                          {report.metadata.details.producer || '—'} /{' '}
                          {report.metadata.details.creator || '—'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          CREATION / MOD
                        </dt>
                        <dd className="text-right font-mono text-[11px] text-[#14532D] dark:text-[#67E8F9]">
                          <div>{report.metadata.details.creationDate || 'Missing'}</div>
                          <div className="text-[#3D5245] dark:text-[#C084FC]">
                            {report.metadata.details.modificationDate || 'Missing'}
                          </div>
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          PAGES / %%EOF
                        </dt>
                        <dd className="tabular-nums font-mono font-bold text-[#0F3D24] dark:text-white">
                          {report.metadata.details.pageCount} page(s) &bull;{' '}
                          {report.metadata.details.eofCount} %%EOF
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          PAGE_DIMENSIONS (pt)
                        </dt>
                        <dd className="mt-1.5 flex flex-wrap gap-1.5">
                          {report.metadata.details.pageSizes.map((ps) => (
                            <span
                              key={ps.page}
                              className="glass-surface rounded px-2 py-0.5 font-mono text-[11px] text-[#0F3D24] dark:text-[#67E8F9]"
                            >
                              P{ps.page}: {ps.widthPt}×{ps.heightPt}
                            </span>
                          ))}
                        </dd>
                      </div>
                    </>
                  )}

                  {report.metadata.details?.kind === 'image' && (
                    <>
                      <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          FORMAT / RES
                        </dt>
                        <dd className="tabular-nums font-mono font-semibold text-[#0F3D24] dark:text-white">
                          {report.metadata.details.format} &bull; {report.metadata.details.width}×
                          {report.metadata.details.height}px
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          RATIO / DENSITY
                        </dt>
                        <dd className="tabular-nums font-mono font-medium text-[#14532D] dark:text-[#67E8F9]">
                          {report.metadata.details.aspectRatio} &bull;{' '}
                          {report.metadata.details.bytesPerPixel} B/px
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 border-b border-slate-900/10 pb-2 dark:border-[#8B5CF6]/20">
                        <dt className="font-mono text-[#3D5245] dark:text-slate-400">
                          EDITOR_SIGS
                        </dt>
                        <dd className="font-medium text-[#0F3D24] dark:text-white">
                          {report.metadata.details.detectedSoftware.length > 0
                            ? report.metadata.details.detectedSoftware.join(', ')
                            : 'None detected'}
                        </dd>
                      </div>
                    </>
                  )}

                  {report.precheckSignals.fonts.length > 0 && (
                    <div className="border-t border-slate-900/10 pt-2 dark:border-[#8B5CF6]/20">
                      <dt className="flex items-center gap-1.5 font-mono text-[#3D5245] dark:text-slate-400">
                        <Type className="h-3.5 w-3.5 text-[#14532D] dark:text-[#00F0FF]" />
                        EMBEDDED_FONTS ({report.precheckSignals.fonts.length})
                      </dt>
                      <dd className="mt-1.5 flex flex-wrap gap-1.5">
                        {report.precheckSignals.fonts.map((f) => (
                          <span
                            key={f}
                            className="glass-surface rounded px-2 py-0.5 font-mono text-[10px] text-[#0F3D24] dark:text-[#C084FC]"
                          >
                            {f}
                          </span>
                        ))}
                      </dd>
                    </div>
                  )}

                  {(report.precheckSignals.urls.length > 0 ||
                    report.precheckSignals.qrCodes.length > 0) && (
                    <div className="border-t border-slate-900/10 pt-2 dark:border-[#8B5CF6]/20">
                      <dt className="flex items-center gap-1.5 font-mono text-[#3D5245] dark:text-slate-400">
                        <Link2 className="h-3.5 w-3.5 text-[#14532D] dark:text-[#00F0FF]" />
                        URLS &amp; QR LINKS
                      </dt>
                      <dd className="mt-1.5 space-y-1 font-mono text-[11px] text-[#14532D] dark:text-[#00F0FF]">
                        {[...report.precheckSignals.qrCodes, ...report.precheckSignals.urls].map(
                          (u, i) => (
                            <div key={`${u}-${i}`} className="truncate">
                              {u}
                            </div>
                          )
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            {/* Right Column: Explainable Checks */}
            <div className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
                  <FileCheck2 className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
                  {t('explainableChecksTitle')} ({report.checks.length})
                </h3>
                {compactExplanations && (
                  <span className="glass-surface rounded px-2 py-0.5 font-mono text-[10px] text-[#3D5245] dark:text-slate-400">
                    {t('compactModePill')}
                  </span>
                )}
              </div>

              {report.checks.map((check) => {
                const isSelected = activeCheckId === check.id;
                const loc = tCheck(check);
                return (
                  <div
                    key={check.id}
                    onClick={() => setActiveCheckId(check.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setActiveCheckId(check.id);
                    }}
                    className={`cyber-panel relative cursor-pointer rounded-2xl p-4 transition ${
                      isSelected
                        ? 'ring-2 ring-[#14532D]/60 dark:ring-[#00F0FF]/55'
                        : 'hover:border-[#14532D]/45 dark:hover:border-[#00F0FF]/40'
                    }`}
                  >
                    <CornerReticles
                      tone={
                        check.status === 'PASS'
                          ? 'cyan'
                          : check.status === 'WARN'
                            ? 'amethyst'
                            : 'magenta'
                      }
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-[#0F3D24] dark:text-white">
                          {loc.title}
                        </h4>
                        {check.region && (
                          <span className="glass-surface mt-1 inline-block rounded px-2 py-0.5 font-mono text-[10px] text-[#3D5245] dark:text-[#C084FC]">
                            Region: {check.region}
                          </span>
                        )}
                      </div>
                      {checkBadge(check.status)}
                    </div>
                    {!compactExplanations && (
                      <p className="mt-2.5 text-sm leading-relaxed text-[#3D5245] dark:text-slate-300">
                        {loc.explanation}
                      </p>
                    )}
                    <div className="glass-surface mt-3 rounded-xl px-3.5 py-2.5 text-xs text-[#3D5245] dark:text-slate-300">
                      <span className="font-mono font-bold text-[#14532D] dark:text-[#00F0FF]">
                        {t('verificationTipLabel')}{' '}
                      </span>
                      {loc.reviewerAction}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Cryptographic Merkle Proof & Ledger Details Drawer */}
          <div className="cyber-panel relative overflow-hidden rounded-2xl">
            <CornerReticles tone="amethyst" />
            <button
              type="button"
              onClick={() => setMerkleDrawerOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-white/40 dark:hover:bg-[#13131E]/50"
            >
              <div className="flex items-center gap-3">
                <Layers className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />
                <div>
                  <h3 className="text-sm font-bold text-[#0F3D24] dark:text-white">
                    {t('merkleDrawerTitle')}
                  </h3>
                  <p className="font-mono text-xs text-[#3D5245] dark:text-slate-400">
                    {t('merkleDrawerSub')}
                  </p>
                </div>
              </div>
              {merkleDrawerOpen ? (
                <ChevronUp className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />
              ) : (
                <ChevronDown className="h-5 w-5 text-[#3D5245] dark:text-[#C084FC]" />
              )}
            </button>

            {merkleDrawerOpen && (
              <div className="space-y-5 border-t border-slate-900/10 bg-white/40 p-5 backdrop-blur-md dark:border-[#8B5CF6]/25 dark:bg-[#030305]/50">
                {report.receipt && report.ledgerVerification ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="glass-surface rounded-xl p-3.5">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                          Document Hash vs Receipt
                        </p>
                        <p
                          className={`mt-1 font-mono text-sm font-bold ${
                            report.ledgerVerification.docHashMatchesReceipt
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : 'text-[#BE123C] dark:text-[#FF2A6D]'
                          }`}
                        >
                          {report.ledgerVerification.docHashMatchesReceipt
                            ? 'Exact SHA-256 Match'
                            : 'Mismatch Detected'}
                        </p>
                      </div>

                      <div className="glass-surface rounded-xl p-3.5">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                          Merkle Inclusion Proof
                        </p>
                        <p
                          className={`mt-1 font-mono text-sm font-bold ${
                            report.ledgerVerification.merkleProofValid
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : 'text-[#BE123C] dark:text-[#FF2A6D]'
                          }`}
                        >
                          {report.ledgerVerification.merkleProofValid
                            ? `Valid (${report.receipt.proof.length} step${report.receipt.proof.length === 1 ? '' : 's'})`
                            : 'Failed Verification'}
                        </p>
                      </div>

                      <div className="glass-surface rounded-xl p-3.5">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                          Local Ledger Anchor
                        </p>
                        <p
                          className={`mt-1 font-mono text-sm font-bold ${
                            report.ledgerVerification.merkleRootMatchesLedger
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : 'text-[#B45309] dark:text-[#A855F7]'
                          }`}
                        >
                          {report.ledgerVerification.merkleRootMatchesLedger
                            ? `Anchored (${report.receipt.batchId})`
                            : 'Not Found in Local Ledger'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
                        Step-by-Step Verification Path
                      </h4>

                      <div className="glass-surface rounded-xl border-[#14532D]/30 p-3.5 dark:border-[#00F0FF]/30">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-mono text-xs font-bold text-[#14532D] dark:text-[#00F0FF]">
                            <span className="h-2 w-2 rounded-full bg-[#14532D] ds-pulse-node dark:bg-[#00F0FF]" />
                            1. Computed Document SHA-256 (Leaf)
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyValue('proof-leaf', report.metadata.sha256)}
                            className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#14532D] hover:underline dark:text-[#00F0FF]"
                          >
                            {copiedKey === 'proof-leaf' ? (
                              <>
                                <Check className="h-3 w-3" /> COPIED
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> COPY
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1.5 break-all font-mono text-xs text-[#0F3D24] dark:text-slate-200">
                          {report.metadata.sha256}
                        </p>
                        {!report.ledgerVerification.docHashMatchesReceipt && (
                          <p className="mt-1.5 break-all font-mono text-[11px] text-[#BE123C] dark:text-[#FF2A6D]">
                            Expected by receipt: {report.receipt.docHash}
                          </p>
                        )}
                      </div>

                      {report.receipt.proof.map((step, idx) => (
                        <React.Fragment key={`${step.hash}-${idx}`}>
                          <div className="flex flex-col items-center">
                            <div className="h-3 w-px bg-[#14532D]/25 ds-pulse-node dark:bg-gradient-to-b dark:from-[#00F0FF] dark:to-[#A855F7]" />
                            <ArrowDown className="h-4 w-4 text-[#14532D] dark:text-[#A855F7]" />
                          </div>
                          <div className="glass-surface rounded-xl p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-[#14532D] ds-pulse-node dark:bg-[#A855F7]" />
                                <span className="font-mono text-xs font-bold text-[#0F3D24] dark:text-white">
                                  Sibling Hash #{idx + 1}
                                </span>
                                <span className="glass-surface rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#3D5245] dark:text-[#C084FC]">
                                  Combine on {step.position}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void copyValue(`proof-step-${idx}`, step.hash)}
                                className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#14532D] hover:underline dark:text-[#00F0FF]"
                              >
                                {copiedKey === `proof-step-${idx}` ? (
                                  <>
                                    <Check className="h-3 w-3" /> COPIED
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" /> COPY
                                  </>
                                )}
                              </button>
                            </div>
                            <p className="mt-1.5 break-all font-mono text-xs text-[#3D5245] dark:text-slate-300">
                              {step.hash}
                            </p>
                          </div>
                        </React.Fragment>
                      ))}

                      <div className="flex flex-col items-center">
                        <div className="h-3 w-px bg-[#14532D]/25 ds-pulse-node dark:bg-gradient-to-b dark:from-[#A855F7] dark:to-[#00F0FF]" />
                        <ArrowDown className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
                      </div>

                      <div
                        className={`rounded-xl border p-3.5 backdrop-blur-md ${
                          report.ledgerVerification.merkleProofValid &&
                          report.ledgerVerification.merkleRootMatchesLedger
                            ? 'border-[#14532D]/40 bg-[#EDE3D2]/85 dark:border-[#00F0FF]/55 dark:bg-[#00F0FF]/10'
                            : 'glass-surface'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#0F3D24] dark:text-white">
                            Anchored Merkle Root ({report.receipt.batchLabel})
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyValue('proof-root', report.receipt!.merkleRoot)}
                            className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#14532D] hover:underline dark:text-[#00F0FF]"
                          >
                            {copiedKey === 'proof-root' ? (
                              <>
                                <Check className="h-3 w-3" /> COPIED
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> COPY
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1.5 break-all font-mono text-xs text-[#14532D] dark:text-[#67E8F9]">
                          {report.receipt.merkleRoot}
                        </p>
                        <p className="mt-1.5 font-mono text-[11px] text-[#3D5245] dark:text-slate-400">
                          Issuer: {report.receipt.issuerName} &bull; Anchored:{' '}
                          {report.receipt.timestamp}
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="glass-surface rounded-xl p-4 text-xs text-[#3D5245] dark:text-slate-300">
                    No Verification Receipt was attached and this document’s SHA-256 digest (
                    <code className="font-mono text-[#14532D] dark:text-[#00F0FF]">
                      {report.metadata.sha256.slice(0, 16)}…
                    </code>
                    ) was not found in the local anchored ledger. Upload or paste a{' '}
                    <code className="font-mono text-[#0F3D24] dark:text-[#C084FC]">.json</code>{' '}
                    receipt above to inspect the full Merkle proof path.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Opt-In AI Visual & Layout Triage Panel */}
          <AiVisualTriagePanel
            fileName={selectedFile.name}
            isLoading={aiLoading}
            result={aiResult}
            errorMessage={aiError}
            isConfigMissing={aiMissingConfig}
            compactMode={compactExplanations}
            onRunAiTriage={() => void handleRunAiTriage()}
          />
        </div>
      )}
    </div>
  );
};
