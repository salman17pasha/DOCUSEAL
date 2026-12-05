import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { ensureDemoLedgerSeeded } from '../data/demoBatches';
import {
  AnchoredBatch,
  LEDGER_STORAGE_KEY,
  VerificationReceipt,
  anchorBatchToLedger,
  loadAnchoredLedger,
} from '../lib/crypto/ledger';
import { MerkleProofStep, buildMerkleTree, getMerkleProof } from '../lib/crypto/merkle';
import { DocumentCategory } from '../lib/forensics/types';

export const ANCHORED_DOCS_STORAGE_KEY = 'docuseal_anchored_docs_v1';

const IDB_NAME = 'docuseal_anchored_blobs_db_v1';
const IDB_STORE = 'anchored_files';
const IDB_VERSION = 1;

/**
 * Module-scoped session file map so uploaded File blobs survive role switches
 * (Certificate Adder -> Sign Out -> Document Verifier) and tab switches instantly.
 */
const sessionFileMemoryMap = new Map<string, File>();

export interface AnchoredDocumentRecord {
  id: string;
  batchId: string;
  batchLabel: string;
  issuerName: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  docCategory: DocumentCategory;
  sha256Hash: string;
  merkleRoot: string;
  merkleProof: MerkleProofStep[];
  receiptJson: string;
  anchoredAt: string;
}

export interface StagedAnchoredFileInput {
  id?: string;
  file: File;
  fileName: string;
  fileType: string;
  fileSize: number;
  docCategory?: DocumentCategory;
  sha256Hash: string;
}

export interface RegisterAnchoredBatchInput {
  batchId: string;
  batchLabel: string;
  issuerName: string;
  files: StagedAnchoredFileInput[];
}

interface StoredBlobEntry {
  id: string;
  fileName: string;
  fileType: string;
  lastModified: number;
  buffer: ArrayBuffer;
}

interface AnchoredDocsContextValue {
  anchoredDocs: AnchoredDocumentRecord[];
  anchoredBatches: AnchoredBatch[];
  availableBlobIds: Set<string>;
  registerAnchoredBatch: (input: RegisterAnchoredBatchInput) => Promise<{
    batch: AnchoredBatch;
    records: AnchoredDocumentRecord[];
  }>;
  getAnchoredFile: (id: string) => Promise<File | null>;
  hasAnchoredFileBlob: (id: string) => boolean;
  refreshLedgerAndDocs: () => Promise<void>;
}

const AnchoredDocsContext = createContext<AnchoredDocsContextValue | null>(null);

export function inferDocCategory(
  fileName: string,
  batchLabel: string = ''
): DocumentCategory {
  const text = `${fileName} ${batchLabel}`.toLowerCase();
  if (/aadhaar|uidai|pan[_ -]?card|passport|gov[_ -]?id|voter|license/i.test(text)) {
    return 'Government ID / Aadhaar';
  }
  if (/invoice|receipt|billing|inv[-_0-9]|statement/i.test(text)) {
    return 'Invoice';
  }
  if (/offer|employment|appointment|joining|compensation/i.test(text)) {
    return 'Offer Letter';
  }
  if (/approval|permit|clearance|sanction|authorization|noc/i.test(text)) {
    return 'Approval Document';
  }
  if (/cert|diploma|degree|transcript|marksheet|internship|fellowship/i.test(text)) {
    return 'Certificate';
  }
  return 'Auto-Detect';
}

function loadAnchoredDocsFromStorage(): AnchoredDocumentRecord[] {
  try {
    const raw = localStorage.getItem(ANCHORED_DOCS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AnchoredDocumentRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.batchId === 'string' &&
        typeof item.fileName === 'string' &&
        typeof item.sha256Hash === 'string' &&
        typeof item.merkleRoot === 'string' &&
        typeof item.receiptJson === 'string'
    );
  } catch {
    return [];
  }
}

function saveAnchoredDocsToStorage(records: AnchoredDocumentRecord[]): void {
  try {
    localStorage.setItem(ANCHORED_DOCS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function openBlobDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putFileBlobInIdb(id: string, file: File): Promise<boolean> {
  try {
    const buffer = await file.arrayBuffer();
    const db = await openBlobDatabase();
    if (!db) return false;

    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const entry: StoredBlobEntry = {
          id,
          fileName: file.name,
          fileType: file.type,
          lastModified: file.lastModified,
          buffer,
        };
        store.put(entry);
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
      } catch {
        db.close();
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

async function getFileBlobFromIdb(id: string): Promise<File | null> {
  const db = await openBlobDatabase();
  if (!db) return null;

  return await new Promise<File | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        db.close();
        const entry = req.result as StoredBlobEntry | undefined;
        if (!entry || !entry.buffer) {
          resolve(null);
          return;
        }
        try {
          const restored = new File([entry.buffer], entry.fileName, {
            type: entry.fileType || 'application/octet-stream',
            lastModified: entry.lastModified || Date.now(),
          });
          resolve(restored);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function getAllBlobKeysFromIdb(): Promise<string[]> {
  const db = await openBlobDatabase();
  if (!db) return [];

  return await new Promise<string[]>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        db.close();
        const keys = Array.isArray(req.result)
          ? req.result.filter((k): k is string => typeof k === 'string')
          : [];
        resolve(keys);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export const AnchoredDocsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [anchoredDocs, setAnchoredDocs] = useState<AnchoredDocumentRecord[]>(() =>
    loadAnchoredDocsFromStorage()
  );
  const [anchoredBatches, setAnchoredBatches] = useState<AnchoredBatch[]>(() =>
    loadAnchoredLedger()
  );
  const [availableBlobIds, setAvailableBlobIds] = useState<Set<string>>(
    () => new Set(sessionFileMemoryMap.keys())
  );

  const syncBlobAvailability = useCallback(async () => {
    const idbKeys = await getAllBlobKeysFromIdb();
    const merged = new Set<string>(sessionFileMemoryMap.keys());
    for (const key of idbKeys) {
      merged.add(key);
    }
    setAvailableBlobIds(merged);
  }, []);

  const refreshLedgerAndDocs = useCallback(async () => {
    const seeded = await ensureDemoLedgerSeeded();
    setAnchoredBatches(seeded);
    setAnchoredDocs(loadAnchoredDocsFromStorage());
    await syncBlobAvailability();
  }, [syncBlobAvailability]);

  useEffect(() => {
    void refreshLedgerAndDocs();
  }, [refreshLedgerAndDocs]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === ANCHORED_DOCS_STORAGE_KEY ||
        event.key === LEDGER_STORAGE_KEY ||
        event.key === null
      ) {
        setAnchoredDocs(loadAnchoredDocsFromStorage());
        setAnchoredBatches(loadAnchoredLedger());
        void syncBlobAvailability();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncBlobAvailability]);

  const registerAnchoredBatch = useCallback(
    async (
      input: RegisterAnchoredBatchInput
    ): Promise<{ batch: AnchoredBatch; records: AnchoredDocumentRecord[] }> => {
      const cleanBatchId = input.batchId.trim() || `BATCH-${Date.now()}`;
      const cleanLabel = input.batchLabel.trim() || cleanBatchId;
      const cleanIssuer = input.issuerName.trim() || 'Unnamed Institutional Issuer';
      const anchoredAt = new Date().toISOString();

      const tree = await buildMerkleTree(input.files.map((f) => f.sha256Hash));

      const newBatch: AnchoredBatch = {
        batchId: cleanBatchId,
        batchLabel: cleanLabel,
        issuerName: cleanIssuer,
        merkleRoot: tree.root,
        leafCount: input.files.length,
        leaves: input.files.map((f) => ({
          fileName: f.fileName,
          docHash: f.sha256Hash,
        })),
        timestamp: anchoredAt,
        isDemo: false,
      };

      const updatedBatches = anchorBatchToLedger(newBatch);
      setAnchoredBatches(updatedBatches);

      const createdRecords: AnchoredDocumentRecord[] = [];
      const blobPersistTasks: Promise<boolean>[] = [];

      for (const sf of input.files) {
        const recordId = `${cleanBatchId}::${sf.sha256Hash}`;
        const proof = getMerkleProof(tree, sf.sha256Hash);
        const receipt: VerificationReceipt = {
          version: '1.0',
          docHash: sf.sha256Hash.trim().toLowerCase(),
          merkleRoot: tree.root,
          proof,
          batchId: cleanBatchId,
          batchLabel: cleanLabel,
          issuerName: cleanIssuer,
          timestamp: anchoredAt,
          fileName: sf.fileName,
        };

        const record: AnchoredDocumentRecord = {
          id: recordId,
          batchId: cleanBatchId,
          batchLabel: cleanLabel,
          issuerName: cleanIssuer,
          fileName: sf.fileName,
          fileType: sf.fileType || sf.file.type || 'application/octet-stream',
          fileSize: sf.fileSize || sf.file.size,
          docCategory: sf.docCategory ?? inferDocCategory(sf.fileName, cleanLabel),
          sha256Hash: sf.sha256Hash.trim().toLowerCase(),
          merkleRoot: tree.root,
          merkleProof: proof,
          receiptJson: JSON.stringify(receipt, null, 2),
          anchoredAt,
        };

        sessionFileMemoryMap.set(recordId, sf.file);
        blobPersistTasks.push(putFileBlobInIdb(recordId, sf.file));
        createdRecords.push(record);
      }

      const existingRecords = loadAnchoredDocsFromStorage();
      const createdIds = new Set(createdRecords.map((r) => r.id));
      const mergedRecords = [
        ...createdRecords,
        ...existingRecords.filter(
          (r) => !createdIds.has(r.id) && r.batchId !== cleanBatchId
        ),
      ];
      saveAnchoredDocsToStorage(mergedRecords);
      setAnchoredDocs(mergedRecords);

      setAvailableBlobIds((prev) => {
        const next = new Set(prev);
        for (const rec of createdRecords) {
          next.add(rec.id);
        }
        return next;
      });

      await Promise.all(blobPersistTasks);
      await syncBlobAvailability();

      return { batch: newBatch, records: createdRecords };
    },
    [syncBlobAvailability]
  );

  const getAnchoredFile = useCallback(async (id: string): Promise<File | null> => {
    const inMemory = sessionFileMemoryMap.get(id);
    if (inMemory) {
      return inMemory;
    }
    const fromIdb = await getFileBlobFromIdb(id);
    if (fromIdb) {
      sessionFileMemoryMap.set(id, fromIdb);
      setAvailableBlobIds((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      return fromIdb;
    }
    return null;
  }, []);

  const hasAnchoredFileBlob = useCallback(
    (id: string): boolean => {
      return sessionFileMemoryMap.has(id) || availableBlobIds.has(id);
    },
    [availableBlobIds]
  );

  return (
    <AnchoredDocsContext.Provider
      value={{
        anchoredDocs,
        anchoredBatches,
        availableBlobIds,
        registerAnchoredBatch,
        getAnchoredFile,
        hasAnchoredFileBlob,
        refreshLedgerAndDocs,
      }}
    >
      {children}
    </AnchoredDocsContext.Provider>
  );
};

export function useAnchoredDocs(): AnchoredDocsContextValue {
  const ctx = useContext(AnchoredDocsContext);
  if (!ctx) {
    throw new Error('useAnchoredDocs must be used within an AnchoredDocsProvider');
  }
  return ctx;
}
