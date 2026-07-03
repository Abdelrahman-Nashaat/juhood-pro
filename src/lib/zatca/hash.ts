import { createHash } from "node:crypto";
import { DOMParser } from "@xmldom/xmldom";
import { C14nCanonicalization, ExclusiveCanonicalization } from "xml-crypto";

/**
 * ZATCA hashing. The governing principle: compute every digest over the EXACT bytes we submit,
 * canonicalized the same way ZATCA re-canonicalizes them — so a match is by construction, not by
 * hand-tuned whitespace. Verified byte-exact against the sandbox (a one-byte content tamper with
 * the digest untouched is rejected `invalid-invoice-hash`).
 *
 *  - Invoice hash: remove ext:UBLExtensions + cac:Signature + cac:AdditionalDocumentReference[QR],
 *    then INCLUSIVE C14N (matches the SignedInfo c14n11 + the reference transforms), SHA-256,
 *    base64 of the RAW digest.
 *  - SignedProperties hash: EXCLUSIVE C14N of the placed xades:SignedProperties element (emits only
 *    the used xades/ds namespaces), SHA-256, then base64 of the HEX digest (a ZATCA quirk — the two
 *    references are encoded differently; the cert digest is base64-of-hex too, see sign.ts).
 */

const INCLUSIVE = new C14nCanonicalization();
const EXCLUSIVE = new ExclusiveCanonicalization();
// xml-crypto's process(node, options) — options are all optional at runtime; {} is the inclusive/
// exclusive default. Cast keeps us off the internal option surface.
const c14n = (node: Node, canon: C14nCanonicalization | ExclusiveCanonicalization): string =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  canon.process(node as any, {} as any);

function parse(xml: string): Document {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new DOMParser().parseFromString(xml, "text/xml") as any as Document;
}

function firstByLocal(node: Node, local: string): Element | null {
  const stack: Node[] = [node];
  while (stack.length) {
    const n = stack.shift()!;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (n.nodeType === 1 && (n as any).localName === local) return n as Element;
    const kids = n.childNodes;
    for (let i = 0; i < (kids?.length ?? 0); i++) stack.push(kids[i]);
  }
  return null;
}

/** Invoice hash (base64 of the raw SHA-256) over the canonicalized invoice minus the 3 excluded
 *  elements. This value is the DigestValue of the first ds:Reference AND the next invoice's PIH. */
export function computeInvoiceHash(invoiceXml: string): string {
  const doc = parse(invoiceXml);
  const root = doc.documentElement;
  const toRemove: Element[] = [];
  const kids = root.childNodes;
  for (let i = 0; i < kids.length; i++) {
    const c = kids[i];
    if (c.nodeType !== 1) continue;
    const el = c as Element;
    if (el.localName === "UBLExtensions" || el.localName === "Signature") {
      toRemove.push(el);
    } else if (el.localName === "AdditionalDocumentReference") {
      const id = firstByLocal(el, "ID");
      if (id && id.textContent === "QR") toRemove.push(el);
    }
  }
  toRemove.forEach((n) => root.removeChild(n));
  const canonical = c14n(root, INCLUSIVE);
  return createHash("sha256").update(canonical, "utf8").digest("base64");
}

/** SignedProperties hash (base64 of the HEX SHA-256) over the EXCLUSIVE-C14N of the placed
 *  xades:SignedProperties element in the (near-)final document. */
export function computeSignedPropsHash(fullDocXml: string): string {
  const doc = parse(fullDocXml);
  const sp = firstByLocal(doc, "SignedProperties");
  if (!sp) throw new Error("SignedProperties element not found");
  const canonical = c14n(sp, EXCLUSIVE);
  const hex = createHash("sha256").update(canonical, "utf8").digest("hex");
  return Buffer.from(hex, "utf8").toString("base64");
}
