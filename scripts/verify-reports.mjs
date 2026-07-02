// Adversarial DB verification for Phase 5 (report engine + migration 0009 guard).
// Proves: reports.edit RLS (technician/accountant blocked), the approval guard
// (reports.approve required; an APPROVED report's content is immutable via REST),
// reports.delete gate, anon cannot SELECT reports, and audit captured report writes.
import { readFileSync } from "node:fs";
const env = {};
for (const line of readFileSync("c:/hamza_claude/soil_and_building_materials_analysis/.env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const URL = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const USERS = {
  manager: { email: "emara01111@gmail.com", pass: "Jpro!VkZfPJ54" },
  engineer: { email: "engineer@jpro.sa", pass: "Jpro@Eng2026!" },
  technician: { email: "technician@jpro.sa", pass: "Jpro@Tech2026!" },
  accountant: { email: "accountant@jpro.sa", pass: "Jpro@Acct2026!" },
};
let pass = 0, fail = 0;
const check = (n, c, d = "") => c ? (pass++, console.log(`  ✓ ${n}`)) : (fail++, console.log(`  ✗ ${n}  ${d}`));
async function login(email, password) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const j = await r.json(); if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`); return j.access_token;
}
function rest(token) {
  const base = `${URL}/rest/v1`, H = (e = {}) => ({ apikey: ANON, Authorization: `Bearer ${token ?? ANON}`, "Content-Type": "application/json", ...e });
  return {
    sel: async (p) => { const r = await fetch(`${base}/${p}`, { headers: H() }); return { status: r.status, body: await r.json().catch(() => null) }; },
    ins: async (t, row, prefer = "return=representation") => { const r = await fetch(`${base}/${t}`, { method: "POST", headers: H({ Prefer: prefer }), body: JSON.stringify(row) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    upd: async (t, q, patch) => { const r = await fetch(`${base}/${t}?${q}`, { method: "PATCH", headers: H({ Prefer: "return=representation" }), body: JSON.stringify(patch) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    rpc: async (fn, a) => { const r = await fetch(`${base}/rpc/${fn}`, { method: "POST", headers: H(), body: JSON.stringify(a || {}) }); return { status: r.status, body: await r.json().catch(() => null) }; },
  };
}

const tok = {}; for (const [r, u] of Object.entries(USERS)) tok[r] = await login(u.email, u.pass);
const mgr = rest(tok.manager), eng = rest(tok.engineer), tech = rest(tok.technician), acc = rest(tok.accountant);
const anon = rest(null);

console.log("[reports.edit RLS gate]");
const engIns = await eng.ins("reports", { report_type: "single_test", title: "verify-reports E2E", content: { blocks: [] } });
const reportId = Array.isArray(engIns.body) ? engIns.body[0]?.id : engIns.body?.id;
check("engineer CAN create a report (reports.edit)", !!reportId, JSON.stringify(engIns.body)?.slice(0, 160));
const techIns = await tech.ins("reports", { report_type: "single_test", title: "nope", content: { blocks: [] } });
check("technician CANNOT create a report (no reports.edit)", techIns.status >= 400 || /row-level|denied|permission/i.test(JSON.stringify(techIns.body)), `status=${techIns.status}`);
const accIns = await acc.ins("reports", { report_type: "single_test", title: "nope", content: { blocks: [] } });
check("accountant CANNOT create a report (no reports.edit)", accIns.status >= 400 || /row-level|denied|permission/i.test(JSON.stringify(accIns.body)), `status=${accIns.status}`);

console.log("\n[draft edit + approval guard — migration 0009]");
const engEditDraft = await eng.upd("reports", `id=eq.${reportId}`, { content: { blocks: [{ id: "b1", type: "heading", level: 2, textAr: "x" }] } });
check("engineer CAN edit a DRAFT report's content", engEditDraft.status < 300 && Array.isArray(engEditDraft.body), `status=${engEditDraft.status}`);
const techApprove = await tech.upd("reports", `id=eq.${reportId}`, { status: "approved" });
check("technician CANNOT approve a report via REST (no reports.edit → RLS)", techApprove.status >= 400 || (Array.isArray(techApprove.body) && techApprove.body.length === 0), `status=${techApprove.status}`);
const engApprove = await eng.upd("reports", `id=eq.${reportId}`, { status: "approved" });
check("engineer CAN approve (reports.approve)", engApprove.status < 300 && Array.isArray(engApprove.body) && engApprove.body[0]?.status === "approved", `status=${engApprove.status} ${JSON.stringify(engApprove.body)?.slice(0, 120)}`);

console.log("\n[APPROVED report is immutable]");
const engEditApproved = await eng.upd("reports", `id=eq.${reportId}`, { content: { blocks: [{ id: "hacked", type: "heading", level: 1, textAr: "tampered" }] } });
check("engineer CANNOT edit an APPROVED report's content (guard immutability)", engEditApproved.status >= 400 || /forbidden|immutable/i.test(JSON.stringify(engEditApproved.body)), `status=${engEditApproved.status} ${JSON.stringify(engEditApproved.body)?.slice(0, 140)}`);
const engFork = await eng.upd("reports", `id=eq.${reportId}`, { status: "draft", version: 2 });
check("engineer CAN fork an approved report back to draft (legal exit)", engFork.status < 300 && Array.isArray(engFork.body) && engFork.body[0]?.status === "draft", `status=${engFork.status}`);

console.log("\n[anon isolation + delete gate + audit]");
const anonSel = await anon.sel(`reports?id=eq.${reportId}&select=id`);
check("anon CANNOT SELECT reports (RLS authenticated-only)", Array.isArray(anonSel.body) && anonSel.body.length === 0, `n=${anonSel.body?.length} status=${anonSel.status}`);
const techDel = await tech.rpc("app_soft_delete", { p_entity: "reports", p_id: reportId });
check("technician CANNOT soft-delete a report (needs reports.delete)", techDel.status >= 400 || /forbidden/i.test(JSON.stringify(techDel.body)), `status=${techDel.status}`);
const mgrDel = await mgr.rpc("app_soft_delete", { p_entity: "reports", p_id: reportId });
check("manager CAN soft-delete a report", mgrDel.status < 300, `status=${mgrDel.status} ${JSON.stringify(mgrDel.body)?.slice(0, 120)}`);
const audit = await mgr.sel(`audit_log?entity_type=eq.reports&entity_id=eq.${reportId}&select=action&order=created_at.desc&limit=5`);
check("audit_log captured report writes", Array.isArray(audit.body) && audit.body.length >= 1, `n=${audit.body?.length}`);

console.log(`\n=== REPORTS RESULT: ${pass} passed, ${fail} failed ===`);
process.exitCode = fail ? 1 : 0;
