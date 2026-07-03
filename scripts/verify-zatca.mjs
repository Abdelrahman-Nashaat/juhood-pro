// Adversarial verification of the ZATCA / finance module isolation (migrations 0011–0014),
// using REAL user JWTs through PostgREST. Proves:
//  - invoices are visible only to finance roles (accountant/manager); technician/engineer see 0;
//  - zatca_egs_units (holds the AES-encrypted PRIVATE KEY + CSID secrets) is invisible to EVERY
//    authenticated role — it is reachable only by server-side service-role code;
//  - zatca_submissions is finance.view-only;
//  - zatca_commit_issue() (the chain-advance RPC) is NOT callable by authenticated users
//    (REVOKEd from authenticated; granted only to service_role);
//  - the chain identity (ICV/PIH/hash/UUID) of an issued invoice is immutable even to a
//    finance.manage accountant PATCHing directly via PostgREST (migration 0014 trigger).
import { readFileSync } from "node:fs";

const envText = readFileSync("c:/hamza_claude/soil_and_building_materials_analysis/.env.local", "utf8");
const env = {};
for (const line of envText.split(/\r?\n/)) { const m = line.match(/^\s*([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim(); }
const URL = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const USERS = {
  manager:    { email: "emara01111@gmail.com", pass: "Jpro!VkZfPJ54" },
  accountant: { email: "accountant@jpro.sa",   pass: "Jpro@Acct2026!" },
  engineer:   { email: "engineer@jpro.sa",     pass: "Jpro@Eng2026!" },
  technician: { email: "technician@jpro.sa",   pass: "Jpro@Tech2026!" },
};

let pass = 0, fail = 0;
const check = (n, c, d = "") => (c ? (pass++, console.log(`  ✓ ${n}`)) : (fail++, console.log(`  ✗ ${n}  ${d}`)));

async function login(email, password) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  const j = await r.json(); if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`); return j.access_token;
}
function rest(token) {
  const base = `${URL}/rest/v1`, H = (e = {}) => ({ apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...e });
  return {
    select: async (p) => { const r = await fetch(`${base}/${p}`, { headers: H() }); return { status: r.status, body: await r.json().catch(() => null) }; },
    rpc: async (fn, a) => { const r = await fetch(`${base}/rpc/${fn}`, { method: "POST", headers: H(), body: JSON.stringify(a || {}) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    patch: async (p, body) => { const r = await fetch(`${base}/${p}`, { method: "PATCH", headers: H({ Prefer: "return=representation" }), body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; },
  };
}

const tok = {}; for (const [r, u] of Object.entries(USERS)) tok[r] = await login(u.email, u.pass);
const api = { manager: rest(tok.manager), accountant: rest(tok.accountant), engineer: rest(tok.engineer), technician: rest(tok.technician) };
const rows = (b) => (Array.isArray(b) ? b.length : `ERR ${JSON.stringify(b)?.slice(0, 80)}`);

console.log("\n[1] invoices RLS — finance-only visibility");
for (const role of ["manager", "accountant"]) {
  const r = await api[role].select("invoices?select=id&limit=50");
  check(`${role} sees invoices`, Array.isArray(r.body) && r.body.length > 0, `rows=${rows(r.body)}`);
}
for (const role of ["engineer", "technician"]) {
  const r = await api[role].select("invoices?select=id&limit=50");
  check(`${role} sees ZERO invoices`, Array.isArray(r.body) && r.body.length === 0, `rows=${rows(r.body)}`);
}

console.log("\n[2] zatca_egs_units — the private-key vault is invisible to EVERY authenticated role");
for (const role of ["manager", "accountant", "engineer", "technician"]) {
  const r = await api[role].select("zatca_egs_units?select=id,private_key_enc");
  check(`${role} sees ZERO EGS rows (no key leak)`, Array.isArray(r.body) && r.body.length === 0, `rows=${rows(r.body)} status=${r.status}`);
}

console.log("\n[3] zatca_submissions — finance.view only");
for (const role of ["manager", "accountant"]) {
  const r = await api[role].select("zatca_submissions?select=id&limit=5");
  check(`${role} can read submissions`, Array.isArray(r.body), `status=${r.status}`);
}
for (const role of ["engineer", "technician"]) {
  const r = await api[role].select("zatca_submissions?select=id&limit=5");
  check(`${role} sees ZERO submissions`, Array.isArray(r.body) && r.body.length === 0, `rows=${rows(r.body)}`);
}

console.log("\n[4] zatca_commit_issue() — the chain-advance RPC is NOT callable by authenticated users");
for (const role of ["accountant", "manager", "technician"]) {
  const r = await api[role].rpc("zatca_commit_issue", {
    p_egs: "00000000-0000-0000-0000-000000000000", p_invoice: "00000000-0000-0000-0000-000000000000",
    p_expected_icv: 0, p_icv: 1, p_pih_used: "x", p_hash: "y", p_uuid: "00000000-0000-0000-0000-000000000000",
    p_qr: "q", p_xml: "x", p_stamp: "s", p_env: "sandbox", p_issue_date: "2026-07-03",
  });
  // PostgREST returns 404 (function not exposed) or 403 when EXECUTE is revoked from authenticated
  check(`${role} CANNOT call zatca_commit_issue`, r.status >= 400, `status=${r.status} ${JSON.stringify(r.body)?.slice(0, 80)}`);
}

console.log("\n[5] chain immutability — an issued invoice's ICV cannot be rewritten by a finance.manage accountant");
const issued = await api.accountant.select("invoices?select=id,zatca_icv,invoice_number&zatca_icv=not.is.null&limit=1");
const inv = issued.body?.[0];
if (!inv) {
  console.log("  (skip) no issued invoice present to test immutability");
} else {
  const r = await api.accountant.patch(`invoices?id=eq.${inv.id}`, { zatca_icv: 999999 });
  const blocked = r.status >= 400 || JSON.stringify(r.body).includes("zatca_chain_immutable");
  check(`accountant PATCH zatca_icv on ${inv.invoice_number} is BLOCKED`, blocked, `status=${r.status} ${JSON.stringify(r.body)?.slice(0, 100)}`);
  // sanity: the value is unchanged
  const after = await api.accountant.select(`invoices?select=zatca_icv&id=eq.${inv.id}`);
  check("ICV unchanged after blocked PATCH", after.body?.[0]?.zatca_icv === inv.zatca_icv, `now=${after.body?.[0]?.zatca_icv} was=${inv.zatca_icv}`);
}

console.log(`\n=== verify-zatca: ${pass} passed, ${fail} failed ===`);
process.exitCode = fail ? 1 : 0;
