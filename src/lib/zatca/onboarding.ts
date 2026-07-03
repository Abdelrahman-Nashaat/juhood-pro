import "server-only";
import rs from "jsrsasign";
import { type ZatcaEnv, zatcaUrl, ZATCA_PATHS, ZATCA_ENVS } from "./env";

/**
 * ZATCA EGS onboarding: generate the secp256k1 key + a ZATCA-compliant CSR (pure Node — no
 * OpenSSL at runtime, so it works on Vercel), then exchange it for a compliance CSID.
 *
 * The CSR recipe was verified end-to-end against the live sandbox: DN order CN,OU,O,C with
 * ONLY the certificateTemplateName extension + a SAN directoryName; extra basicConstraints/
 * keyUsage or a reversed DN make the gateway reject with a generic "Invalid Request". The
 * template name is environment-specific (the #1 cause of sandbox 400s).
 */
const TEMPLATE_NAME: Record<ZatcaEnv, string> = {
  sandbox: "TSTZATCA-Code-Signing",
  simulation: "PREZATCA-Code-Signing",
  production: "ZATCA-Code-Signing",
};

// SAN directoryName attribute OIDs (jsrsasign doesn't know these names, so pass OIDs directly).
const OID_SN = "2.5.4.4"; // surname → EGS serial (1-solution|2-model|3-uuid)
const OID_UID = "0.9.2342.19200300.100.1.1"; // VAT registration number
const OID_TITLE = "2.5.4.12"; // invoice type flags (e.g. 1100 = standard+simplified)
const OID_REG_ADDRESS = "2.5.4.26"; // registeredAddress → branch/seller location
const OID_BUSINESS_CATEGORY = "2.5.4.15"; // businessCategory → industry

export type EgsInfo = {
  commonName: string; // CN — EGS/taxpayer-provided free-text id
  organizationUnit: string; // OU — branch name (or 10-digit branch id for group VAT)
  organizationName: string; // O — taxpayer (company) name
  solutionName: string; // SN part 1
  model: string; // SN part 2
  serialUuid: string; // SN part 3 (unique per device)
  vatNumber: string; // UID — 15-digit VAT
  location: string; // registeredAddress
  industry: string; // businessCategory
  invoiceTypeFlags?: string; // title, default "1100" (standard + simplified)
};

export type GeneratedCsr = { privateKeyPem: string; csrPem: string };

export function generateEgsKeyAndCsr(env: ZatcaEnv, egs: EgsInfo): GeneratedCsr {
  const KEYUTIL = rs.KEYUTIL;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const KJUR = rs.KJUR as any;
  const kp = KEYUTIL.generateKeypair("EC", "secp256k1");
  const privateKeyPem = KEYUTIL.getPEM(kp.prvKeyObj, "PKCS8PRV");
  const sn = `1-${egs.solutionName}|2-${egs.model}|3-${egs.serialUuid}`;

  const csr = new KJUR.asn1.csr.CertificationRequest({
    subject: {
      array: [
        [{ type: "CN", value: egs.commonName, ds: "utf8" }],
        [{ type: "OU", value: egs.organizationUnit, ds: "utf8" }],
        [{ type: "O", value: egs.organizationName, ds: "utf8" }],
        [{ type: "C", value: "SA" }],
      ],
    },
    sbjpubkey: kp.pubKeyObj,
    extreq: [
      { extname: "1.3.6.1.4.1.311.20.2", extn: { utf8str: { str: TEMPLATE_NAME[env] } } },
      {
        extname: "subjectAltName",
        array: [
          {
            dn: {
              array: [
                [{ type: OID_SN, value: sn, ds: "utf8" }],
                [{ type: OID_UID, value: egs.vatNumber, ds: "utf8" }],
                [{ type: OID_TITLE, value: egs.invoiceTypeFlags ?? "1100", ds: "utf8" }],
                [{ type: OID_REG_ADDRESS, value: egs.location, ds: "utf8" }],
                [{ type: OID_BUSINESS_CATEGORY, value: egs.industry, ds: "utf8" }],
              ],
            },
          },
        ],
      },
    ],
    sigalg: "SHA256withECDSA",
    sbjprvkey: kp.prvKeyObj,
  });
  return { privateKeyPem, csrPem: csr.getPEM() };
}

export type ComplianceCsid = { csid: string; secret: string; requestId: string };

/** Exchange a CSR for a compliance CSID. Sandbox uses a fixed OTP; simulation/production
 *  require a per-device OTP generated from the Fatoora portal. */
export async function requestComplianceCsid(
  env: ZatcaEnv,
  csrPem: string,
  otp?: string,
): Promise<ComplianceCsid> {
  const effectiveOtp = otp || ZATCA_ENVS[env].fixedOtp;
  if (!effectiveOtp) throw new Error("OTP is required for this environment");
  const res = await fetch(zatcaUrl(env, ZATCA_PATHS.complianceCsid), {
    method: "POST",
    headers: { "Accept-Version": "V2", OTP: effectiveOtp, "Content-Type": "application/json" },
    body: JSON.stringify({ csr: Buffer.from(csrPem, "utf8").toString("base64") }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`ZATCA compliance CSID failed (${res.status}): ${text.slice(0, 300)}`);
  const json = JSON.parse(text) as { binarySecurityToken: string; secret: string; requestID: number | string };
  if (!json.binarySecurityToken) throw new Error("ZATCA response missing binarySecurityToken");
  return { csid: json.binarySecurityToken, secret: json.secret, requestId: String(json.requestID) };
}

export type ProductionCsid = { csid: string; secret: string; requestId: string };

/**
 * Exchange a compliance CSID for a PRODUCTION CSID (PCSID) — the credential required by the
 * clearance/reporting endpoints. This is a per-ENVIRONMENT onboarding stage (it runs in the
 * sandbox too, with the compliance CSID + its requestID as Basic auth), NOT the real-production
 * gate — that gate is only the compliance step of the `production` environment, which needs a
 * Fatoora-portal OTP from Hamza. The sandbox developer-portal issues the PCSID directly from the
 * compliance requestID (no prior compliance-document submission required).
 */
export async function requestProductionCsid(
  env: ZatcaEnv,
  complianceCsid: string,
  complianceSecret: string,
  complianceRequestId: string,
): Promise<ProductionCsid> {
  // Basic auth = base64( base64(compliance cert body) : compliance secret )
  const basic = Buffer.from(`${complianceCsid}:${complianceSecret}`).toString("base64");
  const res = await fetch(zatcaUrl(env, ZATCA_PATHS.productionCsid), {
    method: "POST",
    headers: {
      "Accept-Version": "V2",
      "Content-Type": "application/json",
      Authorization: `Basic ${basic}`,
    },
    body: JSON.stringify({ compliance_request_id: complianceRequestId }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`ZATCA production CSID failed (${res.status}): ${text.slice(0, 300)}`);
  const json = JSON.parse(text) as { binarySecurityToken: string; secret: string; requestID: number | string };
  if (!json.binarySecurityToken) throw new Error("ZATCA production CSID response missing binarySecurityToken");
  return { csid: json.binarySecurityToken, secret: json.secret, requestId: String(json.requestID) };
}
