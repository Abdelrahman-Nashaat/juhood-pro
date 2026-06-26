// Adversarial DB verification for Phase 4 (tests framework + migration 0007 review guard).
// Proves: tests.enter gate, the DB-level review/approval guard (technician CANNOT approve via
// REST), cross-test SNAPSHOT immutability (editing a Proctor does not change a Field-Density's
// frozen MDD), the calibration-gate RPC, soft-delete, and audit.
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
  const base = `${URL}/rest/v1`, H = (e = {}) => ({ apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...e });
  return {
    sel: async (p) => { const r = await fetch(`${base}/${p}`, { headers: H() }); return { status: r.status, body: await r.json().catch(() => null) }; },
    ins: async (t, row, prefer = "return=representation") => { const r = await fetch(`${base}/${t}`, { method: "POST", headers: H({ Prefer: prefer }), body: JSON.stringify(row) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    upd: async (t, q, patch) => { const r = await fetch(`${base}/${t}?${q}`, { method: "PATCH", headers: H({ Prefer: "return=representation" }), body: JSON.stringify(patch) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    rpc: async (fn, a) => { const r = await fetch(`${base}/rpc/${fn}`, { method: "POST", headers: H(), body: JSON.stringify(a || {}) }); return { status: r.status, body: await r.json().catch(() => null) }; },
  };
}

const tok = {}; for (const [r, u] of Object.entries(USERS)) tok[r] = await login(u.email, u.pass);
const mgr = rest(tok.manager), eng = rest(tok.engineer), tech = rest(tok.technician), acc = rest(tok.accountant);

// a sample to attach tests to
const reqs = await eng.sel("service_requests?select=id,client_id,project_id&limit=1");
const reqId = reqs.body?.[0]?.id ?? null;
const sIns = await tech.ins("samples", { request_id: reqId, sample_type: "disturbed", description: "verify-tests" });
const sampleId = Array.isArray(sIns.body) ? sIns.body[0]?.id : sIns.body?.id;
check("technician can create a sample (tests.enter/requests.edit)", !!sampleId, JSON.stringify(sIns.body)?.slice(0, 160));

console.log("\n[tests.enter gate]");
const tIns = await tech.ins("tests", { sample_id: sampleId, request_id: reqId, test_key: "proctor", standard: "ASTM D698 (A)", raw_inputs: {}, computed: { mdd: 1.9, omc: 12 }, status: "in_progress" });
const proctorId = Array.isArray(tIns.body) ? tIns.body[0]?.id : tIns.body?.id;
check("technician CAN insert a test", !!proctorId, JSON.stringify(tIns.body)?.slice(0, 160));
const accIns = await acc.ins("tests", { sample_id: sampleId, test_key: "moisture", raw_inputs: {}, computed: {}, status: "pending" });
check("accountant CANNOT insert a test (no tests.enter)", accIns.status === 401 || accIns.status === 403 || /row-level|denied|permission/i.test(JSON.stringify(accIns.body)), `status=${accIns.status} ${JSON.stringify(accIns.body)?.slice(0, 120)}`);

console.log("\n[review/approval guard — migration 0007]");
// move to completed first (technician can, no review fields changing)
await tech.upd("tests", `id=eq.${proctorId}`, { status: "completed" });
const techApprove = await tech.upd("tests", `id=eq.${proctorId}`, { status: "approved", approved_by: USERS && null });
check("technician CANNOT set status=approved via REST (DB review guard)", techApprove.status >= 400 || /forbidden/i.test(JSON.stringify(techApprove.body)), `status=${techApprove.status} ${JSON.stringify(techApprove.body)?.slice(0, 140)}`);
const techReviewer = await tech.upd("tests", `id=eq.${proctorId}`, { reviewed_by: tok.technician ? null : null, status: "reviewed" });
check("technician CANNOT set status=reviewed via REST", techReviewer.status >= 400 || /forbidden/i.test(JSON.stringify(techReviewer.body)), `status=${techReviewer.status}`);
const engApprove = await eng.upd("tests", `id=eq.${proctorId}`, { status: "approved" });
check("engineer CAN approve (has tests.review)", engApprove.status < 300 && Array.isArray(engApprove.body) && engApprove.body[0]?.status === "approved", `status=${engApprove.status} ${JSON.stringify(engApprove.body)?.slice(0, 120)}`);

console.log("\n[approved test data is locked against non-reviewers]");
const techEditApproved = await tech.upd("tests", `id=eq.${proctorId}`, { computed: { mdd: 9.9 } });
check("technician CANNOT edit an APPROVED test's computed", techEditApproved.status >= 400 || /forbidden/i.test(JSON.stringify(techEditApproved.body)), `status=${techEditApproved.status}`);

console.log("\n[cross-test SNAPSHOT immutability]");
const fdIns = await tech.ins("tests", {
  sample_id: sampleId, request_id: reqId, test_key: "field_density", standard: "ASTM D1556",
  raw_inputs: { method: "sand_cone", mdd_ref: 1.9, mdd_source_test_id: proctorId, references: [{ source_test_id: proctorId, test_key: "proctor", snapshot: { mdd: 1.9 } }] },
  computed: { rc: 95 }, status: "in_progress",
});
const fdId = Array.isArray(fdIns.body) ? fdIns.body[0]?.id : fdIns.body?.id;
check("field_density created with frozen mdd_ref=1.9", !!fdId, JSON.stringify(fdIns.body)?.slice(0, 120));
const tlIns = await tech.ins("test_links", { test_id: fdId, source_test_id: proctorId, relation: "proctor_ref" }, "return=minimal");
check("test_links provenance row inserted", tlIns.status < 300, `status=${tlIns.status} ${JSON.stringify(tlIns.body)?.slice(0, 120)}`);
// Now "edit" the source Proctor's stored value (as engineer, since it's approved) — the snapshot must NOT move
await eng.upd("tests", `id=eq.${proctorId}`, { computed: { mdd: 1.5, omc: 12 } });
const fdAfter = await tech.sel(`tests?id=eq.${fdId}&select=raw_inputs`);
const frozen = fdAfter.body?.[0]?.raw_inputs?.mdd_ref;
check("field_density mdd_ref UNCHANGED (1.9) after Proctor edit → snapshot is frozen", frozen === 1.9, `mdd_ref=${frozen}`);

console.log("\n[calibration-gate RPC]");
const eqIns = await mgr.ins("equipment", { name_ar: "ميزان تحقق", category: "balance", requires_calibration: true });
const eqId = Array.isArray(eqIns.body) ? eqIns.body[0]?.id : eqIns.body?.id;
check("manager created equipment", !!eqId, JSON.stringify(eqIns.body)?.slice(0, 120));
const okNoCal = await mgr.rpc("equipment_calibration_ok", { p_equipment_id: eqId });
check("equipment_calibration_ok = false when no calibration", okNoCal.body === false, `=${JSON.stringify(okNoCal.body)}`);
await mgr.ins("calibrations", { equipment_id: eqId, calibrated_at: "2026-01-01", due_at: "2027-01-01", result: "pass" }, "return=minimal");
const okValid = await mgr.rpc("equipment_calibration_ok", { p_equipment_id: eqId });
check("equipment_calibration_ok = true with in-date calibration", okValid.body === true, `=${JSON.stringify(okValid.body)}`);
await mgr.ins("calibrations", { equipment_id: eqId, calibrated_at: "2020-01-01", due_at: "2021-01-01", result: "pass" }, "return=minimal");
const okLatestExpired = await mgr.rpc("equipment_calibration_ok", { p_equipment_id: eqId, p_on: "2026-06-26" });
check("equipment_calibration_ok still true (a valid cal covers the date)", okLatestExpired.body === true, `=${JSON.stringify(okLatestExpired.body)}`);

console.log("\n[soft-delete + audit]");
const del = await tech.rpc("app_soft_delete", { p_entity: "tests", p_id: fdId });
check("technician CANNOT soft-delete a test (needs requests.delete)", del.status >= 400 || /forbidden/i.test(JSON.stringify(del.body)), `status=${del.status} ${JSON.stringify(del.body)?.slice(0, 120)}`);
const delMgr = await mgr.rpc("app_soft_delete", { p_entity: "tests", p_id: fdId });
check("manager CAN soft-delete a test", delMgr.status < 300, `status=${delMgr.status}`);
const audit = await mgr.sel(`audit_log?entity_type=eq.tests&entity_id=eq.${proctorId}&select=action&order=created_at.desc&limit=5`);
check("audit_log captured test writes", Array.isArray(audit.body) && audit.body.length >= 1, `n=${audit.body?.length}`);

// cleanup
await mgr.rpc("app_soft_delete", { p_entity: "tests", p_id: proctorId });
await mgr.upd("equipment", `id=eq.${eqId}`, { deleted_at: new Date().toISOString() });

console.log(`\n=== TESTS RESULT: ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
