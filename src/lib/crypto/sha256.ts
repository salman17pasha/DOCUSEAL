/**
 * Client-side SHA-256 hashing utilities using the native Web Crypto API.
 * All hashing executes 100% locally in the browser; no file bytes leave the device.
 */

function bytesToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Compute lowercase hexadecimal SHA-256 digest of a File, ArrayBuffer, or Uint8Array.
 */
export async function hashFile(file: File | ArrayBuffer | Uint8Array): Promise<string> {
  let buffer: ArrayBuffer;

  if (file instanceof ArrayBuffer) {
    buffer = file;
  } else if (file instanceof Uint8Array) {
    buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  } else {
    buffer = await file.arrayBuffer();
  }

  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return bytesToHex(digest);
}

/**
 * Compute lowercase hexadecimal SHA-256 digest of a UTF-8 string.
 */
export async function hashString(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(digest);
}

/**
 * Deterministically hash an ordered pair of Merkle tree node hashes.
 * Order is strictly preserved (left vs. right) so positional Merkle proofs verify unambiguously.
 */
export async function hashPair(left: string, right: string): Promise<string> {
  const normalizedLeft = left.trim().toLowerCase();
  const normalizedRight = right.trim().toLowerCase();
  return hashString(`${normalizedLeft}:${normalizedRight}`);
}
