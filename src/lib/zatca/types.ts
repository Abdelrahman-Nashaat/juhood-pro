/**
 * ZATCA invoice input model — the shape the UBL builder consumes. Deliberately decoupled from
 * the DB row types so the signing engine is pure and testable; the M3 action layer maps
 * `invoices`/`invoice_items`/`company_settings`/`clients` rows into this.
 */

/** ZATCA document type codes (UN/CEFACT 1001, ZATCA subset). */
export const ZATCA_DOC_TYPES = {
  invoice: "388",
  creditNote: "381", // corrects downward (issued in error / reduction)
  debitNote: "383", // corrects upward (additional charge)
} as const;
export type ZatcaDocType = (typeof ZATCA_DOC_TYPES)[keyof typeof ZATCA_DOC_TYPES];

/** InvoiceTypeCode `name` attribute — position 1-2 = transaction type, 3-7 = flags.
 *  0100000 = standard (B2B, clearance), 0200000 = simplified (B2C, reporting). */
export type ZatcaInvoiceCode = "0100000" | "0200000";

/** ZATCA payment means (UN/ECE 4461 subset) — required on credit/debit notes. */
export const ZATCA_PAYMENT_MEANS = {
  cash: "10",
  credit: "30",
  bankAccount: "42",
  bankCard: "48",
} as const;

export type ZatcaParty = {
  name: string;
  vatNumber?: string; // 15-digit VAT (required for a standard-invoice buyer; seller always has one)
  crn?: string; // commercial registration — only emitted as an "other ID" when genuinely present
  street: string;
  building: string;
  plot?: string;
  district: string;
  city: string;
  postalZone: string;
  additionalNo?: string;
};

export type ZatcaLineDiscount = { amount: number; reason?: string };

export type ZatcaLineItem = {
  id: string;
  name: string;
  quantity: number;
  taxExclusivePrice: number; // unit price before VAT
  vatPercent: number; // as a fraction, e.g. 0.15
  discounts?: ZatcaLineDiscount[];
  unitCode?: string; // defaults to PCE
};

export type ZatcaInvoiceInput = {
  invoiceCode: ZatcaInvoiceCode;
  docType: ZatcaDocType; // 388 / 381 / 383
  serialNumber: string; // cbc:ID
  uuid: string; // cbc:UUID — the EGS/document UUID
  issueDate: string; // YYYY-MM-DD (Asia/Riyadh)
  issueTime: string; // HH:mm:ss (Asia/Riyadh)
  supplyDate?: string; // KSA-5 supply date; defaults to issueDate (required for standard)
  icv: string | number; // invoice counter value (per-EGS, gap-free)
  pih: string; // previous invoice hash (base64)
  seller: ZatcaParty;
  buyer?: ZatcaParty; // required for standard (0100000); omitted for simplified
  lineItems: ZatcaLineItem[];
  /** For credit/debit notes only: the corrected invoice + the reason. */
  billingReference?: { originalSerial: string };
  noteReason?: string;
  paymentMeansCode?: string; // defaults to cash (10) on notes
};

/** Everything the signer produces + the values needed to persist the hash chain. */
export type SignedInvoice = {
  signedXml: string;
  invoiceHash: string; // base64 — becomes the next invoice's PIH
  qr: string; // base64 TLV
  digitalSignature: string; // base64 ECDSA (ds:SignatureValue) — persisted as zatca_stamp
  signedPropsHash: string;
  totals: { taxExclusive: string; taxTotal: string; taxInclusive: string };
};
