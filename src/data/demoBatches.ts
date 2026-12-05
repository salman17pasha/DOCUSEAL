import {
  AnchoredBatch,
  VerificationReceipt,
  buildReceiptFromBatch,
  createDeterministicLeafHash,
  loadAnchoredLedger,
  saveAnchoredLedger,
} from '../lib/crypto/ledger';
import { buildMerkleTree } from '../lib/crypto/merkle';
import { hashFile } from '../lib/crypto/sha256';
import {
  buildAuthenticCertificatePdfBytes,
  buildOriginalOfferLetterPdfBytes,
} from '../lib/sandbox/samplePdfs';

let seedPromise: Promise<void> | null = null;

export async function ensureDemoLedgerSeeded(): Promise<AnchoredBatch[]> {
  const existing = loadAnchoredLedger();
  const has104 = existing.some((b) => b.batchId === 'BATCH-104');
  const has088 = existing.some((b) => b.batchId === 'BATCH-088');
  const has112 = existing.some((b) => b.batchId === 'BATCH-112');

  if (has104 && has088 && has112) {
    return existing;
  }

  if (!seedPromise) {
    seedPromise = (async () => {
      const current = loadAnchoredLedger();
      const seededBatches: AnchoredBatch[] = [...current];

      if (!current.some((b) => b.batchId === 'BATCH-104')) {
        const originalOfferBytes = await buildOriginalOfferLetterPdfBytes();
        const originalOfferHash = await hashFile(originalOfferBytes);
        const hrLeaves = [
          { fileName: 'TechNova_Offer_Letter_Aarav_Mehta.pdf', docHash: originalOfferHash },
          {
            fileName: 'TechNova_Offer_Letter_Sofia_Reyes.pdf',
            docHash: await createDeterministicLeafHash('BATCH-104-SOFIA-REYES'),
          },
          {
            fileName: 'TechNova_Offer_Letter_Devon_Brooks.pdf',
            docHash: await createDeterministicLeafHash('BATCH-104-DEVON-BROOKS'),
          },
          {
            fileName: 'TechNova_Offer_Letter_Hana_Sato.pdf',
            docHash: await createDeterministicLeafHash('BATCH-104-HANA-SATO'),
          },
        ];
        const tree104 = await buildMerkleTree(hrLeaves.map((l) => l.docHash));
        seededBatches.push({
          batchId: 'BATCH-104',
          batchLabel: 'TechNova HR Offer Letters — Batch #104',
          issuerName: 'TechNova Solutions Inc. (People Operations)',
          merkleRoot: tree104.root,
          leafCount: hrLeaves.length,
          leaves: hrLeaves,
          timestamp: '2026-10-28T14:05:00.000Z',
          isDemo: true,
        });
      }

      if (!current.some((b) => b.batchId === 'BATCH-088')) {
        const polyLeaves = [
          {
            fileName: 'StatePoly_Diploma_2026_001.pdf',
            docHash: await createDeterministicLeafHash('BATCH-088-001'),
          },
          {
            fileName: 'StatePoly_Diploma_2026_002.pdf',
            docHash: await createDeterministicLeafHash('BATCH-088-002'),
          },
          {
            fileName: 'StatePoly_Transcript_2026_003.pdf',
            docHash: await createDeterministicLeafHash('BATCH-088-003'),
          },
        ];
        const tree088 = await buildMerkleTree(polyLeaves.map((l) => l.docHash));
        seededBatches.push({
          batchId: 'BATCH-088',
          batchLabel: 'State Polytechnic Academic Certificates — Batch #88',
          issuerName: 'State Polytechnic University — Office of the Registrar',
          merkleRoot: tree088.root,
          leafCount: polyLeaves.length,
          leaves: polyLeaves,
          timestamp: '2026-09-18T11:20:00.000Z',
          isDemo: true,
        });
      }

      if (!current.some((b) => b.batchId === 'BATCH-112')) {
        const certBytes = await buildAuthenticCertificatePdfBytes();
        const certHash = await hashFile(certBytes);
        const cohortLeaves = [
          {
            fileName: 'Meridian_Internship_Certificate_Maya_Lin.pdf',
            docHash: certHash,
          },
          {
            fileName: 'Meridian_Internship_Certificate_Liam_OConnor.pdf',
            docHash: await createDeterministicLeafHash('BATCH-112-LIAM'),
          },
          {
            fileName: 'Meridian_Internship_Certificate_Nadia_Patel.pdf',
            docHash: await createDeterministicLeafHash('BATCH-112-NADIA'),
          },
        ];
        const tree112 = await buildMerkleTree(cohortLeaves.map((l) => l.docHash));
        seededBatches.push({
          batchId: 'BATCH-112',
          batchLabel: 'Meridian Civic Internship Certificates — Batch #112',
          issuerName: 'Meridian Civic Fellowship Program',
          merkleRoot: tree112.root,
          leafCount: cohortLeaves.length,
          leaves: cohortLeaves,
          timestamp: '2026-10-15T10:35:00.000Z',
          isDemo: true,
        });
      }

      saveAnchoredLedger(seededBatches);
    })();
  }

  await seedPromise;
  return loadAnchoredLedger();
}

export async function getSandboxAuthenticReceipt(): Promise<VerificationReceipt | null> {
  const batches = await ensureDemoLedgerSeeded();
  const batch112 = batches.find((b) => b.batchId === 'BATCH-112');
  if (!batch112 || batch112.leaves.length === 0) return null;
  return buildReceiptFromBatch(
    batch112,
    batch112.leaves[0].docHash,
    batch112.leaves[0].fileName
  );
}

export async function getSandboxOriginalOfferReceipt(): Promise<VerificationReceipt | null> {
  const batches = await ensureDemoLedgerSeeded();
  const batch104 = batches.find((b) => b.batchId === 'BATCH-104');
  if (!batch104 || batch104.leaves.length === 0) return null;
  return buildReceiptFromBatch(
    batch104,
    batch104.leaves[0].docHash,
    batch104.leaves[0].fileName
  );
}
