import { describe, it, expect, beforeAll } from "vitest";
import { createVerify, X509Certificate } from "node:crypto";
import rs from "jsrsasign";
import { signInvoice } from "./signer";
import { computeInvoiceHash } from "./hash";
import type { ZatcaInvoiceInput } from "./types";

/**
 * ZATCA signing golden tests (offline, deterministic). The authoritative gate for this engine is
 * the live sandbox compliance-check (standard → CLEARED 0/0, simplified → REPORTED 0 errors) +
 * the byte-flip experiment, both run during the M2 build. These tests lock that verified behavior
 * so a later refactor that silently changes the canonical bytes fails loudly (Tier-A anchor):
 *   - invoice hash is byte-stable (inline snapshot),
 *   - the digital signature verifies against the certificate's public key,
 *   - the QR is a well-formed 9-tag TLV,
 *   - tampering hashed content changes the recomputed hash (offline mirror of the sandbox gate),
 *   - structural invariants (type code, grouped subtotals, 2-dp money, buyer presence).
 */

// throwaway self-signed secp256k1 cert+key — only exercises cert-info extraction + signing/verify.
function makeCert(): { certPem: string; privateKeyPem: string; x509: X509Certificate } {
  const KEYUTIL = rs.KEYUTIL;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const KJUR = rs.KJUR as any;
  const kp = KEYUTIL.generateKeypair("EC", "secp256k1");
  const privateKeyPem = KEYUTIL.getPEM(kp.prvKeyObj, "PKCS8PRV");
  const cert = new KJUR.asn1.x509.Certificate({
    version: 3,
    serial: { int: 987654321 },
    issuer: { str: "/CN=Juhood Test CA/O=Juhood Pro/C=SA" },
    notbefore: "240101000000Z",
    notafter: "340101000000Z",
    subject: { str: "/CN=Juhood EGS" },
    sbjpubkey: kp.pubKeyObj,
    ext: [{ extname: "basicConstraints", cA: false }],
    sigalg: "SHA256withECDSA",
    cakey: kp.prvKeyObj,
  });
  const certPem = cert.getPEM();
  return { certPem, privateKeyPem, x509: new X509Certificate(certPem) };
}

const SELLER = {
  name: "Juhood Pro Co Ltd", vatNumber: "399999999900003", crn: "2050000000",
  street: "King Fahd Road", building: "1234", plot: "1234", district: "Al Faisaliyah", city: "Dammam", postalZone: "32234",
};
const BUYER = {
  name: "Al-Rajhi Contracting Est", vatNumber: "300000000000003",
  street: "Olaya Street", building: "7", district: "Al Olaya", city: "Riyadh", postalZone: "12244",
};
const BASE = {
  docType: "388" as const, uuid: "6f4d20e0-6bfe-4a80-9389-7dabe6620f14",
  issueDate: "2024-02-29", issueTime: "11:40:40", icv: "1",
  pih: "NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==",
  seller: SELLER,
};
const SIMPLIFIED: ZatcaInvoiceInput = {
  ...BASE, invoiceCode: "0200000", serialNumber: "JPR-SIM-0001",
  lineItems: [{ id: "1", name: "Soil compaction test", quantity: 1, taxExclusivePrice: 1000, vatPercent: 0.15 }],
};
const STANDARD: ZatcaInvoiceInput = {
  ...BASE, invoiceCode: "0100000", serialNumber: "JPR-STD-0001", buyer: BUYER,
  lineItems: [
    { id: "1", name: "Soil compaction test", quantity: 2, taxExclusivePrice: 500, vatPercent: 0.15 },
    { id: "2", name: "Concrete cube test", quantity: 1, taxExclusivePrice: 300, vatPercent: 0.15 },
  ],
};

function parseTlv(b64: string): Buffer[] {
  const buf = Buffer.from(b64, "base64");
  const out: Buffer[] = [];
  let i = 0;
  while (i < buf.length) {
    const len = buf[i + 1];
    out.push(buf.subarray(i + 2, i + 2 + len));
    i += 2 + len;
  }
  return out;
}

let cert: ReturnType<typeof makeCert>;
beforeAll(() => {
  cert = makeCert();
});

describe("ZATCA UBL + hash", () => {
  it("simplified: correct type code, empty customer party, 2-dp totals, stable invoice hash", () => {
    const { signedXml, invoiceHash, totals } = signInvoice(SIMPLIFIED, cert);
    expect(signedXml).toContain('<cbc:InvoiceTypeCode name="0200000">388</cbc:InvoiceTypeCode>');
    expect(signedXml).toContain("<cac:AccountingCustomerParty></cac:AccountingCustomerParty>");
    expect(signedXml).toContain('<cbc:TaxInclusiveAmount currencyID="SAR">1150.00</cbc:TaxInclusiveAmount>');
    expect(totals).toEqual({ taxExclusive: "1000.00", taxTotal: "150.00", taxInclusive: "1150.00" });
    // invoice hash depends only on invoice content (not the cert/key) → true golden
    expect(invoiceHash).toMatchInlineSnapshot(`"32hiTcPfs/HC/h5YsbLAg0mTXWeZ8wW/kC3XGNh7/GU="`);
  });

  it("standard: buyer present, supply date, one grouped tax subtotal, stable invoice hash", () => {
    const { signedXml, invoiceHash, totals } = signInvoice(STANDARD, cert);
    expect(signedXml).toContain('<cbc:InvoiceTypeCode name="0100000">388</cbc:InvoiceTypeCode>');
    expect(signedXml).toContain("<cbc:RegistrationName>Al-Rajhi Contracting Est</cbc:RegistrationName>");
    expect(signedXml).toContain("<cac:Delivery>");
    expect(signedXml).toContain("<cbc:ActualDeliveryDate>2024-02-29</cbc:ActualDeliveryDate>");
    // both lines are 15% → grouped into exactly ONE TaxSubtotal (not one-per-line)
    expect((signedXml.match(/<cac:TaxSubtotal>/g) ?? []).length).toBe(1);
    expect(totals).toEqual({ taxExclusive: "1300.00", taxTotal: "195.00", taxInclusive: "1495.00" });
    expect(invoiceHash).toMatchInlineSnapshot(`"EZj9VwekYmzJhR47njUHEzvRklS/urgQ6w1W79lEVdA="`);
  });

  it("invoice hash is deterministic", () => {
    expect(signInvoice(STANDARD, cert).invoiceHash).toBe(signInvoice(STANDARD, cert).invoiceHash);
  });
});

describe("ZATCA signature + QR", () => {
  it("digital signature verifies against the certificate public key (ECDSA-SHA256 over the invoice hash)", () => {
    const { signedXml, invoiceHash } = signInvoice(STANDARD, cert);
    const sigValue = signedXml.match(/<ds:SignatureValue>([^<]+)<\/ds:SignatureValue>/)![1];
    const v = createVerify("sha256");
    v.update(Buffer.from(invoiceHash, "base64"));
    v.end();
    expect(v.verify(cert.x509.publicKey, Buffer.from(sigValue, "base64"))).toBe(true);
  });

  it("QR is a 9-tag TLV: seller/VAT/timestamp(no Z)/total/vat/hash present", () => {
    const { qr, invoiceHash } = signInvoice(STANDARD, cert);
    const tags = parseTlv(qr);
    expect(tags.length).toBe(9);
    expect(tags[0].toString("utf8")).toBe("Juhood Pro Co Ltd");
    expect(tags[1].toString("utf8")).toBe("399999999900003");
    expect(tags[2].toString("utf8")).toBe("2024-02-29T11:40:40"); // no trailing Z (KSA-25)
    expect(tags[3].toString("utf8")).toBe("1495.00");
    expect(tags[4].toString("utf8")).toBe("195.00");
    expect(tags[5].toString("utf8")).toBe(invoiceHash);
  });

  it("byte-flip: tampering hashed content changes the recomputed invoice hash (offline gate mirror)", () => {
    const { signedXml, invoiceHash } = signInvoice(STANDARD, cert);
    const tampered = signedXml.replace("Soil compaction test", "Soil compaction tesX");
    expect(tampered).not.toBe(signedXml);
    expect(computeInvoiceHash(tampered)).not.toBe(invoiceHash);
  });
});

describe("ZATCA credit note", () => {
  it("emits BillingReference, PaymentMeans and the 381 code", () => {
    const note: ZatcaInvoiceInput = {
      ...STANDARD, docType: "381", serialNumber: "JPR-CN-0001",
      billingReference: { originalSerial: "JPR-STD-0001" }, noteReason: "Cancelled by customer",
    };
    const { signedXml } = signInvoice(note, cert);
    expect(signedXml).toContain('<cbc:InvoiceTypeCode name="0100000">381</cbc:InvoiceTypeCode>');
    expect(signedXml).toContain("<cac:BillingReference>");
    expect(signedXml).toContain("<cbc:ID>JPR-STD-0001</cbc:ID>");
    expect(signedXml).toContain("<cbc:InstructionNote>Cancelled by customer</cbc:InstructionNote>");
  });
});
