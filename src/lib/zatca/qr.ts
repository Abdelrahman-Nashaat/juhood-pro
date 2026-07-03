/**
 * ZATCA Phase-2 QR (BR-KSA-27): a base64 TLV of 9 tags. Each tag is
 * [tag-number][byte-length][value-bytes]. Tags 1-5 are the human/phase-1 fields; 6-9 are the
 * cryptographic-stamp fields that make the QR self-verifiable for a simplified invoice.
 *
 * Tag 3 (timestamp) must equal IssueDate + "T" + IssueTime with NO trailing "Z" — a "Z" trips the
 * KSA-25 QR-timestamp warning even though the XAdES SigningTime keeps its "Z".
 */

export type QrFields = {
  sellerName: string;
  vatNumber: string;
  timestamp: string; // `${issueDate}T${issueTime}` (no Z)
  invoiceTotal: string; // TaxInclusiveAmount (2 dp)
  vatTotal: string; // total VAT (2 dp)
  invoiceHash: string; // base64
  digitalSignature: string; // base64
  publicKey: Buffer; // raw EC public key (cert)
  certSignature: Buffer; // cert signature bytes
};

function tlv(tags: Array<string | Buffer>): Buffer {
  return Buffer.concat(
    tags.map((t, i) => {
      const value = Buffer.isBuffer(t) ? t : Buffer.from(t, "utf8");
      return Buffer.concat([Buffer.from([i + 1, value.length]), value]);
    }),
  );
}

export function buildQrTlv(f: QrFields): string {
  return tlv([
    f.sellerName,
    f.vatNumber,
    f.timestamp,
    f.invoiceTotal,
    f.vatTotal,
    f.invoiceHash,
    Buffer.from(f.digitalSignature, "utf8"),
    f.publicKey,
    f.certSignature,
  ]).toString("base64");
}
