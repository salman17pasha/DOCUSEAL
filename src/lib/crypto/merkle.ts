import { hashPair } from './sha256';

export interface MerkleProofStep {
  position: 'left' | 'right';
  hash: string;
}

export interface MerkleTree {
  leaves: string[];
  levels: string[][];
  root: string;
}

/**
 * Build a SHA-256 Merkle tree from an ordered list of leaf hashes.
 * Handles 1 leaf and odd leaf counts cleanly by duplicating the trailing node at odd levels.
 */
export async function buildMerkleTree(leaves: string[]): Promise<MerkleTree> {
  const normalizedLeaves = leaves.map((h) => h.trim().toLowerCase()).filter(Boolean);

  if (normalizedLeaves.length === 0) {
    return { leaves: [], levels: [], root: '' };
  }

  const levels: string[][] = [normalizedLeaves];
  let currentLevel = normalizedLeaves;

  while (currentLevel.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : currentLevel[i];
      const parent = await hashPair(left, right);
      nextLevel.push(parent);
    }
    levels.push(nextLevel);
    currentLevel = nextLevel;
  }

  return {
    leaves: normalizedLeaves,
    levels,
    root: currentLevel[0],
  };
}

/**
 * Generate an inclusion proof path for `leafHash` within `tree`.
 * Returns ordered sibling steps from leaf level up to the root.
 */
export function getMerkleProof(tree: MerkleTree, leafHash: string): MerkleProofStep[] {
  const target = leafHash.trim().toLowerCase();
  let index = tree.leaves.indexOf(target);

  if (index === -1 || tree.levels.length <= 1) {
    return [];
  }

  const proof: MerkleProofStep[] = [];

  for (let levelIdx = 0; levelIdx < tree.levels.length - 1; levelIdx++) {
    const level = tree.levels[levelIdx];
    const isRightChild = index % 2 === 1;

    if (isRightChild) {
      proof.push({
        position: 'left',
        hash: level[index - 1],
      });
    } else {
      const siblingHash = index + 1 < level.length ? level[index + 1] : level[index];
      proof.push({
        position: 'right',
        hash: siblingHash,
      });
    }

    index = Math.floor(index / 2);
  }

  return proof;
}

/**
 * Recompute the Merkle root from `leafHash` and `proof`, then compare with `expectedRoot`.
 */
export async function verifyMerkleProof(
  leafHash: string,
  proof: MerkleProofStep[],
  expectedRoot: string
): Promise<boolean> {
  if (!leafHash || !expectedRoot) {
    return false;
  }

  let current = leafHash.trim().toLowerCase();
  const targetRoot = expectedRoot.trim().toLowerCase();

  for (const step of proof) {
    if (!step || !step.hash || (step.position !== 'left' && step.position !== 'right')) {
      return false;
    }
    current =
      step.position === 'left'
        ? await hashPair(step.hash, current)
        : await hashPair(current, step.hash);
  }

  return current === targetRoot;
}

