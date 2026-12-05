import { MerkleProofStep, buildMerkleTree, getMerkleProof, verifyMerkleProof } from './merkle';
import { hashString } from './sha256';

export const LEDGER_STORAGE_KEY = 'docuseal_sentinel_ledger_v1';

/**
 * Portable JSON Verification Receipt schema shared between issuers and verifiers.
 */
export interface VerificationReceipt {
  version: '1.0';
  docHash: string;
  merkleRoot: string;
  proof: MerkleProofStep[];
  batchId: string;
  batchLabel: string;
  issuerName: string;
  timestamp: string;
  fileName?: string;
}

export interface BatchLeafRecord {
  fileName: string;
  docHash: string;
}

export interface AnchoredBatch {
  batchId: string;
  batchLabel: string;
  issuerName: string;
  merkleRoot: string;
  leafCount: number;
  leaves: BatchLeafRecord[];
  timestamp: string;
  isDemo?: boolean;
}

export interface LedgerVerificationResult {
  receiptValidFormat: boolean;
  docHashMatchesReceipt: boolean;
  merkleProofValid: boolean;
  anchoredBatch: AnchoredBatch | null;
  merkleRootMatchesLedger: boolean;
  computedRoot?: string;
  error?: string;
}

export function loadAnchoredLedger(): AnchoredBatch[] {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAnchoredLedger(batches: AnchoredBatch[]): void {
  try {
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(batches));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function anchorBatchToLedger(batch: AnchoredBatch): AnchoredBatch[] {
  const existing = loadAnchoredLedger();
  const filtered = existing.filter((b) => b.batchId !== batch.batchId);
  const updated = [batch, ...filtered];
  saveAnchoredLedger(updated);
  return updated;
}

export function findBatchByRootOrId(
  merkleRoot?: string,
  batchId?: string
): AnchoredBatch | null {
  const batches = loadAnchoredLedger();
  const normRoot = merkleRoot?.trim().toLowerCase();

  if (batchId && normRoot) {
    const exact = batches.find(
      (b) => b.batchId === batchId && b.merkleRoot.toLowerCase() === normRoot
    );
    if (exact) return exact;
  }

  if (normRoot) {
    const byRoot = batches.find((b) => b.merkleRoot.toLowerCase() === normRoot);
    if (byRoot) return byRoot;
  }

  if (batchId) {
    return batches.find((b) => b.batchId === batchId) ?? null;
  }

  return null;
}

export function findBatchContainingDocHash(docHash: string): {
  batch: AnchoredBatch;
  leafIndex: number;
} | null {
  const target = docHash.trim().toLowerCase();
  const batches = loadAnchoredLedger();
  for (const batch of batches) {
    const idx = batch.leaves.findIndex((l) => l.docHash.toLowerCase() === target);
    if (idx !== -1) {
      return { batch, leafIndex: idx };
    }
  }
  return null;
}

export function parseVerificationReceipt(rawJson: string): {
  receipt: VerificationReceipt | null;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { receipt: null, error: 'Receipt JSON must be an object.' };
    }

    const requiredStringFields = ['docHash', 'merkleRoot', 'batchId', 'issuerName', 'timestamp'] as const;
    for (const field of requiredStringFields) {
      if (typeof parsed[field] !== 'string' || !parsed[field].trim()) {
        return { receipt: null, error: `Receipt is missing required field "${field}".` };
      }
    }

    if (!Array.isArray(parsed.proof)) {
      return { receipt: null, error: 'Receipt "proof" field must be an array.' };
    }

    for (const step of parsed.proof) {
      if (
        !step ||
        (step.position !== 'left' && step.position !== 'right') ||
        typeof step.hash !== 'string'
      ) {
        return { receipt: null, error: 'Receipt proof contains an invalid step entry.' };
      }
    }

    return {
      receipt: {
        version: typeof parsed.version === 'string' ? (parsed.version as '1.0') : '1.0',
        docHash: parsed.docHash.trim().toLowerCase(),
        merkleRoot: parsed.merkleRoot.trim().toLowerCase(),
        proof: parsed.proof,
        batchId: parsed.batchId.trim(),
        batchLabel:
          typeof parsed.batchLabel === 'string' && parsed.batchLabel.trim()
            ? parsed.batchLabel.trim()
            : parsed.batchId.trim(),
        issuerName: parsed.issuerName.trim(),
        timestamp: parsed.timestamp.trim(),
        fileName: typeof parsed.fileName === 'string' ? parsed.fileName : undefined,
      },
    };
  } catch {
    return { receipt: null, error: 'Invalid JSON syntax in Verification Receipt.' };
  }
}

export async function verifyDocumentAgainstReceipt(
  actualDocHash: string,
  receipt: VerificationReceipt
): Promise<LedgerVerificationResult> {
  const normActual = actualDocHash.trim().toLowerCase();
  const normReceiptDoc = receipt.docHash.trim().toLowerCase();
  const normReceiptRoot = receipt.merkleRoot.trim().toLowerCase();

  const docHashMatchesReceipt = normActual === normReceiptDoc;
  const merkleProofValid = await verifyMerkleProof(normActual, receipt.proof, normReceiptRoot);

  const anchoredBatch = findBatchByRootOrId(normReceiptRoot, receipt.batchId);
  const merkleRootMatchesLedger = Boolean(
    anchoredBatch && anchoredBatch.merkleRoot.toLowerCase() === normReceiptRoot
  );

  return {
    receiptValidFormat: true,
    docHashMatchesReceipt,
    merkleProofValid,
    anchoredBatch,
    merkleRootMatchesLedger,
  };
}

/**
 * Helper to create a receipt for any leaf inside an anchored batch.
 */
export async function buildReceiptFromBatch(
  batch: AnchoredBatch,
  docHash: string,
  fileName?: string
): Promise<VerificationReceipt | null> {
  const leaves = batch.leaves.map((l) => l.docHash);
  const tree = await buildMerkleTree(leaves);
  const norm = docHash.trim().toLowerCase();
  if (!tree.leaves.includes(norm)) {
    return null;
  }
  const proof = getMerkleProof(tree, norm);
  return {
    version: '1.0',
    docHash: norm,
    merkleRoot: tree.root,
    proof,
    batchId: batch.batchId,
    batchLabel: batch.batchLabel,
    issuerName: batch.issuerName,
    timestamp: batch.timestamp,
    fileName,
  };
}

/**
 * Helper used for deterministic demo hash generation.
 */
export async function createDeterministicLeafHash(label: string): Promise<string> {
  return hashString(`docuseal-demo-leaf::${label}`);
}

