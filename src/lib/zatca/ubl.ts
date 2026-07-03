import Decimal from "decimal.js";
import type { ZatcaInvoiceInput, ZatcaLineItem } from "./types";

/**
 * UBL 2.1 invoice builder for ZATCA (Fatoora) Phase 2.
 *
 * We own the XML as a precisely-structured string rather than round-tripping a mutating parser.
 * The hash step (hash.ts) computes each digest over the EXACT bytes emitted here, so ZATCA's
 * re-canonicalization matches by construction — no whitespace hacks. Verified end-to-end against
 * the live sandbox compliance-check: standard (0100000) → CLEARED 0/0, simplified (0200000) →
 * REPORTED 0 errors. See src/lib/zatca/README notes / project memory for the full recipe.
 *
 * Element order follows UBL 2.1 (and the ZATCA-accepted layout): ...CustomerParty, Delivery,
 * [PaymentMeans], TaxTotal×2, LegalMonetaryTotal, InvoiceLine+. Money is rendered at 2 dp
 * (decimal.js) to satisfy the BR-DEC rules; tax subtotals are grouped by rate.
 */

const CURRENCY = "SAR";

function esc(s: string | number): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const money = (v: Decimal.Value): string => new Decimal(v).toFixed(2);

type ComputedLine = ZatcaLineItem & {
  discountTotal: Decimal;
  discountReason: string;
  taxable: Decimal;
  tax: Decimal;
  catId: string;
  percent: Decimal; // e.g. 15
};

function computeLine(li: ZatcaLineItem): ComputedLine {
  const discountTotal = (li.discounts ?? []).reduce((p, d) => p.plus(d.amount), new Decimal(0));
  const taxable = new Decimal(li.taxExclusivePrice).times(li.quantity).minus(discountTotal);
  const tax = taxable.times(li.vatPercent);
  return {
    ...li,
    discountTotal,
    discountReason: li.discounts?.find((d) => d.reason)?.reason ?? "Discount",
    taxable,
    tax,
    catId: li.vatPercent > 0 ? "S" : "O", // S = standard-rated, O = out-of-scope/zero
    percent: new Decimal(li.vatPercent).times(100),
  };
}

export type BuiltInvoice = {
  /** XML with SET_UBL_EXTENSIONS_STRING + SET_QR_CODE_DATA placeholders (filled by the signer). */
  xml: string;
  totals: { taxExclusive: string; taxTotal: string; taxInclusive: string };
};

export function buildInvoiceXml(inv: ZatcaInvoiceInput): BuiltInvoice {
  const isStandard = inv.invoiceCode === "0100000";
  const isNote = inv.docType !== "388";

  const lines = inv.lineItems.map(computeLine);
  const totalTaxable = lines.reduce((p, l) => p.plus(l.taxable), new Decimal(0));
  // per-line tax rounded to 2dp before summing (BR-KSA-DEC-02), then the invoice total to 2dp
  const totalTax = lines.reduce((p, l) => p.plus(new Decimal(l.tax.toFixed(2))), new Decimal(0));
  const taxInclusive = totalTaxable.plus(totalTax);

  // group tax subtotals by (category, percent)
  const groups = new Map<string, { catId: string; percent: Decimal; taxable: Decimal; tax: Decimal }>();
  for (const l of lines) {
    const key = `${l.catId}|${l.percent.toString()}`;
    const g = groups.get(key) ?? { catId: l.catId, percent: l.percent, taxable: new Decimal(0), tax: new Decimal(0) };
    g.taxable = g.taxable.plus(l.taxable);
    g.tax = g.tax.plus(new Decimal(l.tax.toFixed(2)));
    groups.set(key, g);
  }

  const billingReference = inv.billingReference
    ? `
    <cac:BillingReference>
        <cac:InvoiceDocumentReference>
            <cbc:ID>${esc(inv.billingReference.originalSerial)}</cbc:ID>
        </cac:InvoiceDocumentReference>
    </cac:BillingReference>`
    : "";

  const partyBlock = (p: NonNullable<ZatcaInvoiceInput["buyer"]>, wrapper: "AccountingSupplierParty" | "AccountingCustomerParty") => `
    <cac:${wrapper}>
        <cac:Party>${p.crn ? `
            <cac:PartyIdentification>
                <cbc:ID schemeID="CRN">${esc(p.crn)}</cbc:ID>
            </cac:PartyIdentification>` : ""}
            <cac:PostalAddress>
                <cbc:StreetName>${esc(p.street)}</cbc:StreetName>
                <cbc:BuildingNumber>${esc(p.building)}</cbc:BuildingNumber>${p.plot ? `
                <cbc:PlotIdentification>${esc(p.plot)}</cbc:PlotIdentification>` : ""}
                <cbc:CitySubdivisionName>${esc(p.district)}</cbc:CitySubdivisionName>
                <cbc:CityName>${esc(p.city)}</cbc:CityName>
                <cbc:PostalZone>${esc(p.postalZone)}</cbc:PostalZone>
                <cac:Country>
                    <cbc:IdentificationCode>SA</cbc:IdentificationCode>
                </cac:Country>
            </cac:PostalAddress>${p.vatNumber ? `
            <cac:PartyTaxScheme>
                <cbc:CompanyID>${esc(p.vatNumber)}</cbc:CompanyID>
                <cac:TaxScheme>
                    <cbc:ID>VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:PartyTaxScheme>` : ""}
            <cac:PartyLegalEntity>
                <cbc:RegistrationName>${esc(p.name)}</cbc:RegistrationName>
            </cac:PartyLegalEntity>
        </cac:Party>
    </cac:${wrapper}>`;

  const customerBlock = isStandard && inv.buyer
    ? partyBlock(inv.buyer, "AccountingCustomerParty")
    : `
    <cac:AccountingCustomerParty></cac:AccountingCustomerParty>`;

  const paymentMeans = isNote
    ? `
    <cac:PaymentMeans>
        <cbc:PaymentMeansCode>${esc(inv.paymentMeansCode ?? "10")}</cbc:PaymentMeansCode>
        <cbc:InstructionNote>${esc(inv.noteReason ?? "Correction")}</cbc:InstructionNote>
    </cac:PaymentMeans>`
    : "";

  const taxSubtotals = [...groups.values()].map((g) => `
        <cac:TaxSubtotal>
            <cbc:TaxableAmount currencyID="${CURRENCY}">${money(g.taxable)}</cbc:TaxableAmount>
            <cbc:TaxAmount currencyID="${CURRENCY}">${money(g.tax)}</cbc:TaxAmount>
            <cac:TaxCategory>
                <cbc:ID schemeAgencyID="6" schemeID="UN/ECE 5305">${g.catId}</cbc:ID>
                <cbc:Percent>${money(g.percent)}</cbc:Percent>
                <cac:TaxScheme>
                    <cbc:ID schemeAgencyID="6" schemeID="UN/ECE 5153">VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:TaxCategory>
        </cac:TaxSubtotal>`).join("");

  const invoiceLines = lines.map((l) => `
    <cac:InvoiceLine>
        <cbc:ID>${esc(l.id)}</cbc:ID>
        <cbc:InvoicedQuantity unitCode="${esc(l.unitCode ?? "PCE")}">${esc(l.quantity)}</cbc:InvoicedQuantity>
        <cbc:LineExtensionAmount currencyID="${CURRENCY}">${money(l.taxable)}</cbc:LineExtensionAmount>${l.discountTotal.gt(0) ? `
        <cac:AllowanceCharge>
            <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
            <cbc:AllowanceChargeReason>${esc(l.discountReason)}</cbc:AllowanceChargeReason>
            <cbc:Amount currencyID="${CURRENCY}">${money(l.discountTotal)}</cbc:Amount>
        </cac:AllowanceCharge>` : ""}
        <cac:TaxTotal>
            <cbc:TaxAmount currencyID="${CURRENCY}">${money(l.tax)}</cbc:TaxAmount>
            <cbc:RoundingAmount currencyID="${CURRENCY}">${money(l.taxable.plus(new Decimal(l.tax.toFixed(2))))}</cbc:RoundingAmount>
        </cac:TaxTotal>
        <cac:Item>
            <cbc:Name>${esc(l.name)}</cbc:Name>
            <cac:ClassifiedTaxCategory>
                <cbc:ID>${l.catId}</cbc:ID>
                <cbc:Percent>${money(l.percent)}</cbc:Percent>
                <cac:TaxScheme>
                    <cbc:ID>VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:ClassifiedTaxCategory>
        </cac:Item>
        <cac:Price>
            <cbc:PriceAmount currencyID="${CURRENCY}">${money(l.taxExclusivePrice)}</cbc:PriceAmount>
        </cac:Price>
    </cac:InvoiceLine>`).join("");

  const s = inv.seller;
  const supplyDate = inv.supplyDate ?? inv.issueDate;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
    <ext:UBLExtensions>SET_UBL_EXTENSIONS_STRING</ext:UBLExtensions>
    <cbc:ProfileID>reporting:1.0</cbc:ProfileID>
    <cbc:ID>${esc(inv.serialNumber)}</cbc:ID>
    <cbc:UUID>${esc(inv.uuid)}</cbc:UUID>
    <cbc:IssueDate>${esc(inv.issueDate)}</cbc:IssueDate>
    <cbc:IssueTime>${esc(inv.issueTime)}</cbc:IssueTime>
    <cbc:InvoiceTypeCode name="${inv.invoiceCode}">${esc(inv.docType)}</cbc:InvoiceTypeCode>
    <cbc:DocumentCurrencyCode>${CURRENCY}</cbc:DocumentCurrencyCode>
    <cbc:TaxCurrencyCode>${CURRENCY}</cbc:TaxCurrencyCode>${billingReference}
    <cac:AdditionalDocumentReference>
        <cbc:ID>ICV</cbc:ID>
        <cbc:UUID>${esc(inv.icv)}</cbc:UUID>
    </cac:AdditionalDocumentReference>
    <cac:AdditionalDocumentReference>
        <cbc:ID>PIH</cbc:ID>
        <cac:Attachment>
            <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${esc(inv.pih)}</cbc:EmbeddedDocumentBinaryObject>
        </cac:Attachment>
    </cac:AdditionalDocumentReference>
    <cac:AdditionalDocumentReference>
        <cbc:ID>QR</cbc:ID>
        <cac:Attachment>
            <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">SET_QR_CODE_DATA</cbc:EmbeddedDocumentBinaryObject>
        </cac:Attachment>
    </cac:AdditionalDocumentReference>
    <cac:Signature>
        <cbc:ID>urn:oasis:names:specification:ubl:signature:Invoice</cbc:ID>
        <cbc:SignatureMethod>urn:oasis:names:specification:ubl:dsig:enveloped:xades</cbc:SignatureMethod>
    </cac:Signature>${partyBlock(s, "AccountingSupplierParty")}${customerBlock}
    <cac:Delivery>
        <cbc:ActualDeliveryDate>${esc(supplyDate)}</cbc:ActualDeliveryDate>
    </cac:Delivery>${paymentMeans}
    <cac:TaxTotal>
        <cbc:TaxAmount currencyID="${CURRENCY}">${money(totalTax)}</cbc:TaxAmount>${taxSubtotals}
    </cac:TaxTotal>
    <cac:TaxTotal>
        <cbc:TaxAmount currencyID="${CURRENCY}">${money(totalTax)}</cbc:TaxAmount>
    </cac:TaxTotal>
    <cac:LegalMonetaryTotal>
        <cbc:LineExtensionAmount currencyID="${CURRENCY}">${money(totalTaxable)}</cbc:LineExtensionAmount>
        <cbc:TaxExclusiveAmount currencyID="${CURRENCY}">${money(totalTaxable)}</cbc:TaxExclusiveAmount>
        <cbc:TaxInclusiveAmount currencyID="${CURRENCY}">${money(taxInclusive)}</cbc:TaxInclusiveAmount>
        <cbc:AllowanceTotalAmount currencyID="${CURRENCY}">0.00</cbc:AllowanceTotalAmount>
        <cbc:PrepaidAmount currencyID="${CURRENCY}">0.00</cbc:PrepaidAmount>
        <cbc:PayableAmount currencyID="${CURRENCY}">${money(taxInclusive)}</cbc:PayableAmount>
    </cac:LegalMonetaryTotal>${invoiceLines}
</Invoice>`;

  return {
    xml,
    totals: { taxExclusive: money(totalTaxable), taxTotal: money(totalTax), taxInclusive: money(taxInclusive) },
  };
}
