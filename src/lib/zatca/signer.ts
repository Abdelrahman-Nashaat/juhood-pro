import { buildInvoiceXml } from "./ubl";
import { computeInvoiceHash, computeSignedPropsHash } from "./hash";
import { getCertInfo, signInvoiceHash, certBodyToPem } from "./sign";
import { buildQrTlv } from "./qr";
import type { ZatcaInvoiceInput, SignedInvoice } from "./types";

/**
 * ZATCA signing orchestrator: builds the UBL, computes the invoice hash, signs it, assembles the
 * XAdES enveloped signature (with an exclusive-C14N SignedProperties digest), builds the QR, and
 * returns the signed XML + the values needed to persist the hash chain (invoiceHash → next PIH).
 *
 * Verified end-to-end against the live sandbox compliance-check: standard → CLEARED (0/0),
 * simplified → REPORTED (0 errors). No whitespace hacks / indentation fixes — each digest is
 * computed over the exact submitted bytes (see hash.ts).
 */

const DS = "http://www.w3.org/2000/09/xmldsig#";
const XADES = "http://uri.etsi.org/01903/v1.3.2#";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type SignedPropsInput = {
  signTimestamp: string;
  certHash: string;
  certIssuer: string;
  certSerial: string;
};

/** xades:SignedProperties. Indentation is irrelevant to correctness (hashed exactly as placed);
 *  the inline ds: namespace declarations mirror what exclusive-C14N of this subtree emits. */
function buildSignedProperties(p: SignedPropsInput): string {
  return `<xades:SignedProperties xmlns:xades="${XADES}" Id="xadesSignedProperties">
                                <xades:SignedSignatureProperties>
                                    <xades:SigningTime>${p.signTimestamp}</xades:SigningTime>
                                    <xades:SigningCertificate>
                                        <xades:Cert>
                                            <xades:CertDigest>
                                                <ds:DigestMethod xmlns:ds="${DS}" Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
                                                <ds:DigestValue xmlns:ds="${DS}">${p.certHash}</ds:DigestValue>
                                            </xades:CertDigest>
                                            <xades:IssuerSerial>
                                                <ds:X509IssuerName xmlns:ds="${DS}">${esc(p.certIssuer)}</ds:X509IssuerName>
                                                <ds:X509SerialNumber xmlns:ds="${DS}">${p.certSerial}</ds:X509SerialNumber>
                                            </xades:IssuerSerial>
                                        </xades:Cert>
                                    </xades:SigningCertificate>
                                </xades:SignedSignatureProperties>
                            </xades:SignedProperties>`;
}

type SignatureExtInput = {
  invoiceHash: string;
  signedPropsHash: string;
  digitalSignature: string;
  certBody: string;
  signedPropsXml: string;
};

/** The ext:UBLExtension carrying the ds:Signature (enveloped XAdES). */
function buildSignatureExtension(x: SignatureExtInput): string {
  return `<ext:UBLExtension>
                <ext:ExtensionURI>urn:oasis:names:specification:ubl:dsig:enveloped:xades</ext:ExtensionURI>
                <ext:ExtensionContent>
                    <sig:UBLDocumentSignatures xmlns:sig="urn:oasis:names:specification:ubl:schema:xsd:CommonSignatureComponents-2" xmlns:sac="urn:oasis:names:specification:ubl:schema:xsd:SignatureAggregateComponents-2" xmlns:sbc="urn:oasis:names:specification:ubl:schema:xsd:SignatureBasicComponents-2">
                        <sac:SignatureInformation>
                            <cbc:ID>urn:oasis:names:specification:ubl:signature:1</cbc:ID>
                            <sbc:ReferencedSignatureID>urn:oasis:names:specification:ubl:signature:Invoice</sbc:ReferencedSignatureID>
                            <ds:Signature xmlns:ds="${DS}" Id="signature">
                                <ds:SignedInfo>
                                    <ds:CanonicalizationMethod Algorithm="http://www.w3.org/2006/12/xml-c14n11"/>
                                    <ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256"/>
                                    <ds:Reference Id="invoiceSignedData" URI="">
                                        <ds:Transforms>
                                            <ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116">
                                                <ds:XPath>not(//ancestor-or-self::ext:UBLExtensions)</ds:XPath>
                                            </ds:Transform>
                                            <ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116">
                                                <ds:XPath>not(//ancestor-or-self::cac:Signature)</ds:XPath>
                                            </ds:Transform>
                                            <ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116">
                                                <ds:XPath>not(//ancestor-or-self::cac:AdditionalDocumentReference[cbc:ID='QR'])</ds:XPath>
                                            </ds:Transform>
                                            <ds:Transform Algorithm="http://www.w3.org/2006/12/xml-c14n11"/>
                                        </ds:Transforms>
                                        <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
                                        <ds:DigestValue>${x.invoiceHash}</ds:DigestValue>
                                    </ds:Reference>
                                    <ds:Reference Type="http://www.w3.org/2000/09/xmldsig#SignatureProperties" URI="#xadesSignedProperties">
                                        <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
                                        <ds:DigestValue>${x.signedPropsHash}</ds:DigestValue>
                                    </ds:Reference>
                                </ds:SignedInfo>
                                <ds:SignatureValue>${x.digitalSignature}</ds:SignatureValue>
                                <ds:KeyInfo>
                                    <ds:X509Data>
                                        <ds:X509Certificate>${x.certBody}</ds:X509Certificate>
                                    </ds:X509Data>
                                </ds:KeyInfo>
                                <ds:Object>
                                    <xades:QualifyingProperties xmlns:xades="${XADES}" Target="signature">
                                        ${x.signedPropsXml}
                                    </xades:QualifyingProperties>
                                </ds:Object>
                            </ds:Signature>
                        </sac:SignatureInformation>
                    </sig:UBLDocumentSignatures>
                </ext:ExtensionContent>
            </ext:UBLExtension>`;
}

export type SignerCert = {
  /** ZATCA binarySecurityToken decoded to a bare base64 cert body, OR a full PEM. */
  certPem: string;
  privateKeyPem: string;
};

/** Optional overrides — e.g. a real signing timestamp. Defaults keep output deterministic. */
export type SignOptions = { signTimestamp?: string };

export function signInvoice(inv: ZatcaInvoiceInput, cert: SignerCert, opts: SignOptions = {}): SignedInvoice {
  const { xml, totals } = buildInvoiceXml(inv);

  // 1. invoice hash (over the invoice minus the 3 excluded elements) — the placeholders are removed
  //    by the transform, so this is stable regardless of the signature/QR content.
  const invoiceHash = computeInvoiceHash(xml);

  // 2. certificate info + digital signature (ECDSA over the invoice-hash bytes)
  const certInfo = getCertInfo(cert.certPem);
  const digitalSignature = signInvoiceHash(invoiceHash, cert.privateKeyPem);

  // 3. SignedProperties (SigningTime keeps its Z; QR tag-3 drops it)
  const signTimestamp = opts.signTimestamp ?? `${inv.issueDate}T${inv.issueTime}Z`;
  const signedPropsXml = buildSignedProperties({
    signTimestamp,
    certHash: certInfo.hash,
    certIssuer: certInfo.issuer,
    certSerial: certInfo.serial,
  });

  // 4. compute the SignedProperties digest over the element AS PLACED in the document
  const extWithPlaceholder = buildSignatureExtension({
    invoiceHash,
    signedPropsHash: "SET_SIGNED_PROPERTIES_HASH",
    digitalSignature,
    certBody: certInfo.body,
    signedPropsXml,
  });
  const docForSpHash = xml.replace("SET_UBL_EXTENSIONS_STRING", () => extWithPlaceholder);
  const signedPropsHash = computeSignedPropsHash(docForSpHash);

  // 5. final signature extension + QR
  const ext = buildSignatureExtension({
    invoiceHash,
    signedPropsHash,
    digitalSignature,
    certBody: certInfo.body,
    signedPropsXml,
  });
  const qr = buildQrTlv({
    sellerName: inv.seller.name,
    vatNumber: inv.seller.vatNumber ?? "",
    timestamp: `${inv.issueDate}T${inv.issueTime}`,
    invoiceTotal: totals.taxInclusive,
    vatTotal: totals.taxTotal,
    invoiceHash,
    digitalSignature,
    publicKey: certInfo.publicKey,
    certSignature: certInfo.signature,
  });

  const signedXml = xml
    .replace("SET_UBL_EXTENSIONS_STRING", () => ext)
    .replace("SET_QR_CODE_DATA", () => qr);

  return { signedXml, invoiceHash, qr, digitalSignature, signedPropsHash, totals };
}

export { certBodyToPem };
