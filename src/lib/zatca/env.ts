/**
 * ZATCA (Fatoora) environment configuration.
 *
 * The engine is environment-parameterized so going live is a config switch, not a code
 * change (plan decision: sandbox now, production gated on Hamza's Fatoora-portal OTP).
 * Base gateways verified reachable 2026-07 (the sandbox compliance endpoint responds and
 * accepts anonymous CSR validation).
 */
export type ZatcaEnv = "sandbox" | "simulation" | "production";

type EnvConfig = {
  base: string;
  /** Sandbox accepts a fixed OTP for the compliance CSID; simulation/production require a
   *  real per-device OTP generated from the Fatoora portal (Hamza) at onboarding. */
  fixedOtp?: string;
};

export const ZATCA_ENVS: Record<ZatcaEnv, EnvConfig> = {
  sandbox: {
    base: "https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal",
    fixedOtp: "123456",
  },
  simulation: { base: "https://gw-fatoora.zatca.gov.sa/e-invoicing/simulation" },
  production: { base: "https://gw-fatoora.zatca.gov.sa/e-invoicing/core" },
};

/** Endpoint paths relative to the environment base (confirmed against the Fatoora API in M1/M3). */
export const ZATCA_PATHS = {
  complianceCsid: "/compliance", // POST { csr } + OTP header → compliance CSID (CCSID)
  complianceCheck: "/compliance/invoices", // POST a signed sample invoice (onboarding validation)
  productionCsid: "/production/csids", // POST { compliance_request_id } (CCSID basic auth) → PCSID
  clearance: "/invoices/clearance/single", // POST standard (B2B) — ZATCA stamps + returns cleared XML
  reporting: "/invoices/reporting/single", // POST simplified (B2C) — reported within 24h
} as const;

export function activeZatcaEnv(): ZatcaEnv {
  const e = (process.env.ZATCA_ENV || "sandbox").toLowerCase();
  return e === "simulation" || e === "production" ? e : "sandbox";
}

export function zatcaUrl(env: ZatcaEnv, path: string): string {
  return ZATCA_ENVS[env].base + path;
}
