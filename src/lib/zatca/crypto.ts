// Server-only by nature: uses node:crypto and reads the non-public ZATCA_ENC_KEY, so it
// cannot run in (or leak to) the browser. Kept free of the `server-only` import purely so the
// crown-jewel encryption can be unit-tested directly (mirrors the Phase-5 testable-core split).
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * At-rest encryption for ZATCA EGS secrets (the secp256k1 private key + CSID secrets).
 *
 * The signing key is the crown jewel — whoever holds it can forge invoices as the company —
 * so it is NEVER stored in plaintext. It lives AES-256-GCM encrypted in zatca_egs_units
 * (a table with zero RLS policies, reachable only by the service-role server client), and is
 * decrypted only in-memory to sign. A DB dump alone cannot forge invoices.
 *
 * Stored form: base64( iv[12] | authTag[16] | ciphertext ). Key = base64(32 bytes) in
 * env ZATCA_ENC_KEY (server-only; gitignored). GCM's auth tag also detects tampering.
 */
function key(): Buffer {
  const b64 = process.env.ZATCA_ENC_KEY;
  if (!b64) throw new Error("ZATCA_ENC_KEY is not set (server-only 32-byte base64 key)");
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) throw new Error("ZATCA_ENC_KEY must decode to exactly 32 bytes");
  return k;
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

export function decryptSecret(stored: string): string {
  const buf = Buffer.from(stored, "base64");
  if (buf.length < 29) throw new Error("ZATCA secret ciphertext is malformed");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ct = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}
