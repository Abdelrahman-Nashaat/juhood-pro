import { createHash, createSign, createPrivateKey, X509Certificate } from "node:crypto";
import { Certificate } from "@fidm/x509";

/**
 * ZATCA cryptographic-stamp primitives.
 *
 * The digital signature is ECDSA (secp256k1) over the SHA-256 of the invoice-hash BYTES — a ZATCA
 * quirk: it signs the invoice hash directly, not C14N(SignedInfo). Node's default DER encoding
 * clears ZATCA (do NOT force IEEE-P1363). Sign with a KeyObject (createPrivateKey) — a string-
 * wrapped PEM throws OpenSSL-3 "DECODER routines::unsupported".
 *
 * Node's crypto exposes the cert issuer/serial/hash but NOT the raw EC public-key point or the
 * cert signature bytes (needed for QR tags 8 & 9), so we read those via @fidm/x509 — the exact
 * path the proven reference used, so the bytes are inherited rather than guessed.
 */

export type CertInfo = {
  hash: string; // base64 of the HEX SHA-256 of the cert body (CertDigest in SignedProperties)
  issuer: string; // RFC2253 issuer, component order reversed to ZATCA's expectation
  serial: string; // decimal string
  publicKey: Buffer; // QR tag 8
  signature: Buffer; // QR tag 9
  body: string; // base64 cert body (no PEM header/footer) — goes in ds:X509Certificate
};

function cleanCert(pem: string): string {
  return pem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s+/g, "");
}

/** Wrap a bare base64 cert body (ZATCA's binarySecurityToken decoded) in PEM armor. */
export function certBodyToPem(body: string): string {
  return `-----BEGIN CERTIFICATE-----\n${body}\n-----END CERTIFICATE-----`;
}

export function getCertInfo(certPem: string): CertInfo {
  const body = cleanCert(certPem);
  const x509 = new X509Certificate(certPem);
  const cert = Certificate.fromPEM(Buffer.from(certPem));
  return {
    hash: Buffer.from(createHash("sha256").update(body).digest("hex"), "utf8").toString("base64"),
    issuer: x509.issuer.split("\n").reverse().join(", "),
    serial: BigInt(`0x${x509.serialNumber}`).toString(10),
    publicKey: cert.publicKeyRaw,
    signature: cert.signature,
    body,
  };
}

/** ECDSA-SHA256 (DER) over the invoice-hash bytes, base64-encoded → ds:SignatureValue + QR tag 7. */
export function signInvoiceHash(invoiceHashBase64: string, privateKeyPem: string): string {
  const key = createPrivateKey(privateKeyPem);
  const signer = createSign("sha256");
  signer.update(Buffer.from(invoiceHashBase64, "base64"));
  signer.end();
  return signer.sign(key).toString("base64");
}
