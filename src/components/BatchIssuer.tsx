import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Eye,
  FilePlus2,
  GitBranch,
  Layers,
  Lock,
  PlayCircle,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { inferDocCategory, useAnchoredDocs } from '../context/AnchoredDocsContext';
import { useLanguage } from '../i18n/LanguageContext';
import {
  VerificationReceipt,
  buildReceiptFromBatch,
  parseVerificationReceipt,
} from '../lib/crypto/ledger';
import { MerkleTree, buildMerkleTree, getMerkleProof } from '../lib/crypto/merkle';
import { hashFile } from '../lib/crypto/sha256';
import { DocumentCategory } from '../lib/forensics/types';
import { CornerReticles } from './CyberHudPrimitives';

interface StagedFile {
  id: string;
  file: File;
  fileName: string;
  fileType: string;
  fileSize: number;
  docCategory: DocumentCategory;
  docHash: string;
}

interface BatchIssuerProps {
  readOnly?: boolean;
  onVerifyWithReceipt?: (file: File, receipt: VerificationReceipt) => void;
  onLedgerUpdated?: (count: number) => void;
}

export const BatchIssuer: React.FC<BatchIssuerProps> = ({
  readOnly = false,
  onVerifyWithReceipt,
  onLedgerUpdated,
}) => {
  const { t } = useLanguage();
  const [issuerName, setIssuerName] = useState<string>('Civic Community College — Registrar');
  const [batchLabel, setBatchLabel] = useState<string>(
    'Fall 2026 Graduate Certificates — Batch #201'
  );
  const [batchId, setBatchId] = useState<string>(
    () => `BATCH-${Math.floor(200 + Math.random() * 700)}`
  );

  const {
    anchoredBatches,
    anchoredDocs,
    registerAnchoredBatch,
    getAnchoredFile,
    hasAnchoredFileBlob,
    refreshLedgerAndDocs,
  } = useAnchoredDocs();

  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [merkleTree, setMerkleTree] = useState<MerkleTree | null>(null);
  const [isHashing, setIsHashing] = useState<boolean>(false);
  const [isAnchoring, setIsAnchoring] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [lastAnchoredId, setLastAnchoredId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<string>('');
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onLedgerUpdated?.(anchoredBatches.length);
  }, [anchoredBatches.length, onLedgerUpdated]);

  useEffect(() => {
    if (readOnly || stagedFiles.length === 0) {
      setMerkleTree(null);
      return;
    }
    let cancelled = false;
    void buildMerkleTree(stagedFiles.map((f) => f.docHash)).then((tree) => {
      if (!cancelled) setMerkleTree(tree);
    });
    return () => {
      cancelled = true;
    };
  }, [stagedFiles, readOnly]);

  const handleAddFiles = async (files: FileList | File[]) => {
    if (readOnly) return;
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setIsHashing(true);
    setLastAnchoredId(null);
    try {
      const hashed: StagedFile[] = await Promise.all(
        fileArray.map(async (file, idx) => ({
          id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
          file,
          fileName: file.name,
          fileType: file.type || 'application/octet-stream',
          fileSize: file.size,
          docCategory: inferDocCategory(file.name, batchLabel),
          docHash: await hashFile(file),
        }))
      );

      setStagedFiles((prev) => {
        const existingHashes = new Set(prev.map((p) => p.docHash));
        const uniqueNew = hashed.filter((h) => !existingHashes.has(h.docHash));
        return [...prev, ...uniqueNew];
      });
    } finally {
      setIsHashing(false);
    }
  };

  const removeStagedFile = (id: string) => {
    if (readOnly) return;
    setLastAnchoredId(null);
    setStagedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleAnchorBatch = async () => {
    if (readOnly || !merkleTree || !merkleTree.root || stagedFiles.length === 0 || isAnchoring) {
      return;
    }
    const cleanBatchId = batchId.trim() || `BATCH-${Date.now()}`;
    const cleanIssuer = issuerName.trim() || 'Unnamed Institutional Issuer';
    const cleanLabel = batchLabel.trim() || cleanBatchId;

    setIsAnchoring(true);
    try {
      await registerAnchoredBatch({
        batchId: cleanBatchId,
        batchLabel: cleanLabel,
        issuerName: cleanIssuer,
        files: stagedFiles.map((f) => ({
          id: f.id,
          file: f.file,
          fileName: f.fileName,
          fileType: f.fileType,
          fileSize: f.fileSize,
          docCategory: f.docCategory,
          sha256Hash: f.docHash,
        })),
      });
      setLastAnchoredId(cleanBatchId);
      setExpandedBatchId(cleanBatchId);
    } finally {
      setIsAnchoring(false);
    }
  };

  const buildReceiptForFile = (staged: StagedFile): VerificationReceipt | null => {
    if (!merkleTree || !merkleTree.root) return null;
    const proof = getMerkleProof(merkleTree, staged.docHash);
    const anchored = anchoredBatches.find(
      (b) => b.batchId === batchId.trim() && b.merkleRoot === merkleTree.root
    );

    return {
      version: '1.0',
      docHash: staged.docHash,
      merkleRoot: merkleTree.root,
      proof,
      batchId: batchId.trim() || 'BATCH-CUSTOM',
      batchLabel: batchLabel.trim() || batchId.trim() || 'Custom Batch',
      issuerName: issuerName.trim() || 'Unnamed Institutional Issuer',
      timestamp: anchored?.timestamp ?? new Date().toISOString(),
      fileName: staged.fileName,
    };
  };

  const downloadReceipt = (staged: StagedFile) => {
    const receipt = buildReceiptForFile(staged);
    if (!receipt) return;
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${staged.fileName.replace(/\.[^.]+$/, '')}-receipt.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const isCurrentBatchAnchored = Boolean(
    merkleTree?.root &&
      anchoredBatches.some(
        (b) => b.batchId === batchId.trim() && b.merkleRoot === merkleTree.root
      )
  );

  const normalizedQuery = ledgerFilter.trim().toLowerCase();
  const visibleBatches = normalizedQuery
    ? anchoredBatches.filter(
        (b) =>
          b.batchId.toLowerCase().includes(normalizedQuery) ||
          b.batchLabel.toLowerCase().includes(normalizedQuery) ||
          b.issuerName.toLowerCase().includes(normalizedQuery) ||
          b.merkleRoot.toLowerCase().includes(normalizedQuery)
      )
    : anchoredBatches;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="cyber-panel relative rounded-2xl p-5">
        <CornerReticles tone={readOnly ? 'cyan' : 'amethyst'} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#C084FC]">
              <Radio className="h-3 w-3 text-[#14532D] ds-pulse-node dark:text-[#00F0FF]" />
              <span>
                {readOnly
                  ? 'MODULE 03 // READ-ONLY ANCHORED LEDGER EXPLORER'
                  : 'MODULE 01 // MERKLE BATCH SEALING & LEDGER ANCHOR'}
              </span>
            </div>
            <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F3D24] dark:text-white sm:text-2xl">
              {readOnly ? t('ledgerTitle') : t('issuerTitle')}
            </h1>
            <p className="mt-1 text-sm text-[#3D5245] dark:text-slate-300">
              {readOnly ? t('ledgerSub') : t('issuerSub')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {readOnly && (
              <div className="glass-surface inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-[11px] font-bold text-[#3D5245] dark:text-[#C084FC]">
                <Lock className="h-3.5 w-3.5 text-[#14532D] dark:text-[#00F0FF]" />
                <span>READ-ONLY MODE</span>
              </div>
            )}
            <div className="glass-surface inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-mono text-xs font-bold text-[#14532D] dark:text-[#00F0FF]">
              <Database className="h-4 w-4" />
              <span>{anchoredBatches.length} ANCHORED BATCHES</span>
            </div>
          </div>
        </div>
      </div>

      {/* Read-only notice for Document Verifier role */}
      {readOnly && (
        <div className="glass-surface flex items-start gap-2.5 rounded-xl border-[#14532D]/30 px-4 py-3 text-xs text-[#0F3D24] dark:border-[#00F0FF]/30 dark:text-slate-200">
          <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
          <span>
            <strong className="font-mono uppercase text-[#14532D] dark:text-[#00F0FF]">
              {t('roleBadgeVerifier')}:{' '}
            </strong>
            You can search, expand, and copy anchored batch Merkle roots and leaf hashes below.
            Adding documents or anchoring new roots requires <strong>{t('roleBadgeIssuer')}</strong>.
          </span>
        </div>
      )}

      {/* Issuer Metadata + Multi-File Picker (strictly hidden when readOnly) */}
      {!readOnly && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="cyber-panel relative space-y-4 rounded-2xl p-5 lg:col-span-5">
            <CornerReticles tone="amethyst" />
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
              1. Batch Metadata Parameters
            </h2>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="issuer-name"
                  className="block font-mono text-xs font-semibold text-[#3D5245] dark:text-slate-300"
                >
                  ISSUER_NAME
                </label>
                <input
                  id="issuer-name"
                  type="text"
                  value={issuerName}
                  onChange={(e) => setIssuerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-900/15 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] backdrop-blur-md focus:border-[#14532D] focus:outline-none dark:border-[#8B5CF6]/35 dark:bg-[#030305]/90 dark:text-white dark:focus:border-[#00F0FF]"
                  placeholder="e.g., Meridian University Registrar"
                />
              </div>

              <div>
                <label
                  htmlFor="batch-label"
                  className="block font-mono text-xs font-semibold text-[#3D5245] dark:text-slate-300"
                >
                  BATCH_LABEL
                </label>
                <input
                  id="batch-label"
                  type="text"
                  value={batchLabel}
                  onChange={(e) => setBatchLabel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-900/15 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] backdrop-blur-md focus:border-[#14532D] focus:outline-none dark:border-[#8B5CF6]/35 dark:bg-[#030305]/90 dark:text-white dark:focus:border-[#00F0FF]"
                  placeholder="e.g., Spring 2026 Offer Letters — Batch #12"
                />
              </div>

              <div>
                <label
                  htmlFor="batch-id"
                  className="block font-mono text-xs font-semibold text-[#3D5245] dark:text-slate-300"
                >
                  BATCH_ID
                </label>
                <input
                  id="batch-id"
                  type="text"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-900/15 bg-[#FAF6F0]/85 px-3 py-2 font-mono text-sm text-[#14532D] backdrop-blur-md focus:border-[#14532D] focus:outline-none dark:border-[#8B5CF6]/35 dark:bg-[#030305]/90 dark:text-[#00F0FF] dark:focus:border-[#00F0FF]"
                  placeholder="BATCH-201"
                />
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleAddFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`glass-surface relative mt-4 flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed p-5 text-center transition ${
                isDragging
                  ? 'border-[#14532D] bg-[#14532D]/10 dark:border-[#00F0FF] dark:bg-[#00F0FF]/10'
                  : 'border-slate-900/20 hover:border-[#14532D]/70 dark:border-[#8B5CF6]/45 dark:hover:border-[#00F0FF]/70'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleAddFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <FilePlus2 className="relative z-10 h-7 w-7 text-[#14532D] dark:text-[#00F0FF]" />
              <p className="relative z-10 mt-2 text-xs font-semibold text-[#0F3D24] dark:text-white">
                {isHashing ? 'Hashing files locally…' : 'Select or drop multiple files to seal'}
              </p>
              <p className="relative z-10 mt-0.5 font-mono text-[11px] text-[#3D5245] dark:text-[#C084FC]/85">
                SHA-256 computed locally per file
              </p>
            </div>
          </div>

          {/* Live Staged Files & Merkle Tree Hierarchy */}
          <div className="cyber-panel-cyan relative space-y-5 rounded-2xl p-5 lg:col-span-7">
            <CornerReticles tone="cyan" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
                2. Live SHA-256 Leaves &amp; Merkle Root
              </h2>

              {merkleTree && merkleTree.root && (
                <button
                  type="button"
                  disabled={isAnchoring}
                  onClick={() => void handleAnchorBatch()}
                  className={`magnetic-glow inline-flex items-center gap-2 rounded-lg px-4 py-2 font-mono text-xs font-bold shadow-sm transition disabled:opacity-60 ${
                    isCurrentBatchAnchored
                      ? 'border border-[#14532D]/40 bg-[#EDE3D2]/90 text-[#14532D] dark:border-[#00F0FF]/55 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]'
                      : 'bg-[#14532D] text-white hover:bg-[#0F3D24] dark:bg-[#00F0FF] dark:text-[#030305] dark:hover:bg-[#67E8F9]'
                  }`}
                >
                  {isCurrentBatchAnchored ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      {t('anchoredDoneBtn')}
                    </>
                  ) : (
                    <>
                      <Anchor className="h-4 w-4" />
                      {t('anchorMerkleBtn')}
                    </>
                  )}
                </button>
              )}
            </div>

            {lastAnchoredId && (
              <div className="flex flex-col gap-2 rounded-xl border border-[#14532D]/35 bg-[#EDE3D2]/85 px-3.5 py-3 text-xs font-medium text-[#0F3D24] backdrop-blur-md sm:flex-row sm:items-center sm:justify-between dark:border-[#00F0FF]/45 dark:bg-[#00F0FF]/10 dark:text-[#67E8F9]">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
                  <span>
                    Batch <strong className="text-[#14532D] dark:text-white">{lastAnchoredId}</strong>{' '}
                    anchored with SHA-256 leaves, Merkle proof &amp; live file blobs.
                  </span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#14532D]/40 bg-[#14532D]/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#14532D] dark:border-[#00F0FF]/55 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]">
                  <Sparkles className="h-3 w-3" />
                  Synced to Verify &amp; Audit &amp; Anchored Ledger
                </span>
              </div>
            )}

            {stagedFiles.length === 0 ? (
              <div className="glass-surface rounded-xl border-dashed p-8 text-center font-mono text-xs text-[#3D5245] dark:text-slate-400">
                Add 1 or more documents on the left to compute their SHA-256 digests and build the
                Merkle Tree hierarchy.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  {stagedFiles.map((sf, idx) => (
                    <div
                      key={sf.id}
                      className="glass-surface flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="glass-surface rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#14532D] dark:text-[#00F0FF]">
                            LEAF #{idx + 1}
                          </span>
                          <span className="truncate text-xs font-semibold text-[#0F3D24] dark:text-white">
                            {sf.fileName}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-[#3D5245] dark:text-slate-400">
                          SHA-256:{' '}
                          <span className="text-[#14532D] dark:text-[#67E8F9]">{sf.docHash}</span>
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyText(`leaf-${sf.id}`, sf.docHash)}
                          className="glass-surface inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#0F3D24] hover:border-[#14532D]/50 dark:text-slate-200 dark:hover:border-[#00F0FF]/50"
                        >
                          {copiedKey === `leaf-${sf.id}` ? (
                            <Check className="h-3 w-3 text-[#14532D] dark:text-[#00F0FF]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Hash
                        </button>

                        <button
                          type="button"
                          onClick={() => downloadReceipt(sf)}
                          className="glass-surface inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#3D5245] hover:border-[#14532D]/50 hover:text-[#14532D] dark:text-[#C084FC] dark:hover:text-white"
                        >
                          <Download className="h-3 w-3" />
                          Receipt .json
                        </button>

                        {onVerifyWithReceipt && (
                          <button
                            type="button"
                            onClick={() => {
                              const receipt = buildReceiptForFile(sf);
                              if (receipt) onVerifyWithReceipt(sf.file, receipt);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] px-2.5 py-1.5 font-mono text-[11px] font-bold text-white hover:bg-[#0F3D24] dark:bg-[#00F0FF] dark:text-[#030305] dark:hover:bg-[#67E8F9]"
                          >
                            Verify
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => removeStagedFile(sf.id)}
                          aria-label={`Remove ${sf.fileName}`}
                          className="rounded-lg p-1.5 text-[#3D5245] hover:bg-[#BE123C]/10 hover:text-[#BE123C] dark:text-slate-400 dark:hover:bg-[#FF2A6D]/15 dark:hover:text-[#FF2A6D]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {merkleTree && merkleTree.levels.length > 0 && (
                  <div className="glass-surface rounded-xl p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#14532D] dark:text-[#00F0FF]">
                        <GitBranch className="h-4 w-4 text-[#14532D] dark:text-[#A855F7]" />
                        MERKLE TREE HIERARCHY ({merkleTree.levels.length} level
                        {merkleTree.levels.length === 1 ? '' : 's'})
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText('batch-root', merkleTree.root)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#14532D] hover:underline dark:text-[#00F0FF]"
                      >
                        {copiedKey === 'batch-root' ? (
                          <>
                            <Check className="h-3 w-3" /> ROOT COPIED
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> COPY ROOT
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-3">
                      {[...merkleTree.levels].reverse().map((level, revIdx) => {
                        const originalLevelIdx = merkleTree.levels.length - 1 - revIdx;
                        const isRoot = originalLevelIdx === merkleTree.levels.length - 1;
                        const isLeaf = originalLevelIdx === 0;

                        return (
                          <div key={originalLevelIdx} className="space-y-1.5">
                            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                              <span
                                className={`h-2 w-2 rounded-full ds-pulse-node ${
                                  isRoot
                                    ? 'bg-[#14532D] dark:bg-[#00F0FF]'
                                    : 'bg-[#64748B] dark:bg-[#A855F7]'
                                }`}
                              />
                              {isRoot
                                ? 'Merkle Root (Anchored Digest)'
                                : isLeaf
                                  ? `Leaf Hashes (Level 0 — ${level.length} document${level.length === 1 ? '' : 's'})`
                                  : `Intermediate Nodes (Level ${originalLevelIdx})`}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {level.map((nodeHash, nodeIdx) => (
                                <div
                                  key={`${originalLevelIdx}-${nodeIdx}-${nodeHash}`}
                                  className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${
                                    isRoot
                                      ? 'w-full border-[#14532D]/40 bg-[#EDE3D2]/85 text-[#14532D] dark:border-[#00F0FF]/55 dark:bg-gradient-to-r dark:from-[#8B5CF6]/25 dark:to-[#00F0FF]/15 dark:text-[#00F0FF]'
                                      : 'glass-surface text-[#3D5245] dark:text-[#C084FC]'
                                  }`}
                                >
                                  {isRoot ? (
                                    <span className="break-all">{nodeHash}</span>
                                  ) : (
                                    <span>
                                      #{nodeIdx + 1}: {nodeHash.slice(0, 12)}…{nodeHash.slice(-6)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Anchored Ledger Registry */}
      <div className="cyber-panel relative rounded-2xl p-5">
        <CornerReticles tone="amethyst" />
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />
            <div>
              <h2 className="font-sans text-sm font-bold text-[#0F3D24] dark:text-white">
                Anchored Batch Ledger (Local Browser Registry)
              </h2>
              <p className="text-xs text-[#3D5245] dark:text-slate-400">
                Pre-seeded institutional batches plus any custom anchored batch roots
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#3D5245] dark:text-slate-400" />
              <input
                type="search"
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value)}
                placeholder="Filter batch ID, issuer, root..."
                aria-label="Filter anchored batches"
                className="rounded-lg border border-slate-900/15 bg-[#FAF6F0]/85 py-1.5 pl-8 pr-3 font-mono text-xs text-[#0F3D24] placeholder:text-slate-400 backdrop-blur-md focus:border-[#14532D] focus:outline-none dark:border-[#8B5CF6]/35 dark:bg-[#030305]/90 dark:text-white dark:focus:border-[#00F0FF]"
              />
            </div>

            <button
              type="button"
              onClick={() => void refreshLedgerAndDocs()}
              className="glass-surface rounded-lg px-3 py-1.5 font-mono text-xs font-bold text-[#14532D] hover:border-[#14532D]/50 dark:text-[#00F0FF]"
            >
              REFRESH
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleBatches.map((batch) => {
            const isExpanded = expandedBatchId === batch.batchId;
            const isSyncedLive = !batch.isDemo || anchoredDocs.some((d) => d.batchId === batch.batchId);
            return (
              <div
                key={batch.batchId}
                className="glass-surface flex flex-col justify-between rounded-xl p-4 transition hover:border-[#14532D]/45 dark:hover:border-[#00F0FF]/45"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="glass-surface rounded px-2 py-0.5 font-mono text-[10px] font-bold text-[#14532D] dark:text-[#00F0FF]">
                      {batch.batchId}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#3D5245] dark:text-[#C084FC]">
                      {batch.leafCount} doc{batch.leafCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  {isSyncedLive && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#14532D]/35 bg-[#14532D]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#14532D] dark:border-[#00F0FF]/45 dark:bg-[#00F0FF]/12 dark:text-[#00F0FF]">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>Synced to Verify &amp; Audit &amp; Anchored Ledger</span>
                    </div>
                  )}
                  <h3 className="mt-2 text-sm font-bold text-[#0F3D24] dark:text-white">
                    {batch.batchLabel}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#3D5245] dark:text-slate-400">
                    {batch.issuerName}
                  </p>
                </div>

                <div className="mt-3 space-y-1.5 border-t border-slate-900/10 pt-2.5 dark:border-[#8B5CF6]/20">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                      Anchored Merkle Root
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(`root-${batch.batchId}`, batch.merkleRoot)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#14532D] hover:underline dark:text-[#00F0FF]"
                    >
                      {copiedKey === `root-${batch.batchId}` ? (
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
                  <p className="break-all font-mono text-[11px] text-[#14532D] dark:text-[#67E8F9]">
                    {batch.merkleRoot}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <p className="font-mono text-[10px] text-[#64748B] dark:text-slate-500">
                      Anchored: {new Date(batch.timestamp).toLocaleString()}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBatchId(isExpanded ? null : batch.batchId)
                      }
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#14532D] hover:underline dark:text-[#C084FC]"
                    >
                      <span>{isExpanded ? 'Hide Leaves' : 'Inspect Leaves'}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="glass-surface mt-2 space-y-2 rounded-lg p-2.5">
                      {batch.leaves.map((leaf, i) => {
                        const docId = `${batch.batchId}::${leaf.docHash.trim().toLowerCase()}`;
                        const syncedDoc = anchoredDocs.find((d) => d.id === docId);
                        const hasLiveBlob = hasAnchoredFileBlob(docId);
                        return (
                          <div
                            key={`${leaf.docHash}-${i}`}
                            className="space-y-1 border-b border-slate-900/10 pb-2 text-[10px] last:border-b-0 last:pb-0 dark:border-[#8B5CF6]/20"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold text-[#0F3D24] dark:text-slate-200">
                                #{i + 1} {leaf.fileName}
                              </span>
                              {syncedDoc && (
                                <span className="shrink-0 rounded bg-[#14532D]/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#14532D] dark:bg-[#8B5CF6]/20 dark:text-[#C084FC]">
                                  {syncedDoc.docCategory}
                                </span>
                              )}
                            </div>
                            <div className="truncate font-mono text-[#14532D] dark:text-[#67E8F9]">
                              {leaf.docHash}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const receiptObj = syncedDoc
                                    ? parseVerificationReceipt(syncedDoc.receiptJson).receipt
                                    : await buildReceiptFromBatch(batch, leaf.docHash, leaf.fileName);
                                  if (!receiptObj) return;
                                  const blob = new Blob([JSON.stringify(receiptObj, null, 2)], {
                                    type: 'application/json',
                                  });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `${leaf.fileName.replace(/\.[^.]+$/, '')}-receipt.json`;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-slate-900/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#3D5245] hover:border-[#14532D] hover:text-[#14532D] dark:border-[#8B5CF6]/35 dark:text-[#C084FC] dark:hover:text-white"
                              >
                                <Download className="h-2.5 w-2.5" />
                                Receipt
                              </button>
                              {readOnly && onVerifyWithReceipt && hasLiveBlob && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const liveFile = await getAnchoredFile(docId);
                                    if (!liveFile) return;
                                    const receiptObj = syncedDoc
                                      ? parseVerificationReceipt(syncedDoc.receiptJson).receipt
                                      : await buildReceiptFromBatch(batch, leaf.docHash, leaf.fileName);
                                    if (receiptObj) {
                                      onVerifyWithReceipt(liveFile, receiptObj);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded bg-[#14532D] px-2 py-0.5 font-mono text-[9px] font-bold text-white hover:bg-[#0F3D24] dark:bg-[#00F0FF] dark:text-[#030305] dark:hover:bg-[#67E8F9]"
                                >
                                  <PlayCircle className="h-2.5 w-2.5" />
                                  Load &amp; Verify Now
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
