-- Juhood Pro — Migration 0013: ZATCA chain-safe issue (the irreversible-in-production core).
--
-- The signed-invoice hash chain (per-EGS ICV + PIH) must be gap-free and never rolled back on a
-- network failure. We advance it with OPTIMISTIC CONCURRENCY (a compare-and-set on the EGS tail)
-- rather than a held FOR UPDATE lock on a direct connection — correctness-equivalent for a serial
-- chain, but serverless-native (pure PostgREST via the service-role admin client, no held
-- connection). Supersedes the 0011 design note that prescribed a direct-connection FOR UPDATE tx.
--
-- zatca_commit_issue() is the single atomic step that (a) enforces idempotency, (b) CAS-advances
-- the chain, and (c) persists the signed invoice — all in one transaction, BEFORE any ZATCA
-- network call (clearance/reporting run afterwards and are retryable, never touching the chain).
--
-- TWO distinct failure reasons drive TWO distinct caller behaviours — collapsing them reintroduces
-- the gap:
--   * zatca_already_issued  → TERMINAL. This invoice already holds an ICV; a double-fire
--       (double-click / action retry / re-invoke) must NOT advance the chain again (which would
--       orphan an ICV = a gap). Caller returns the existing result; does not retry.
--   * zatca_chain_conflict  → RETRYABLE. A concurrent issue advanced the tail; the PIH we signed
--       against is stale. Caller re-reads the tail, re-signs, retries (bounded).
-- The idempotency check runs BEFORE the CAS so a same-invoice double-fire that also lost the tail
-- race surfaces as already_issued (terminal), not chain_conflict (which would re-sign pointlessly).

alter table public.invoices          add column if not exists zatca_signed_at       timestamptz;
alter table public.zatca_egs_units    add column if not exists production_request_id text;

-- belt-and-suspenders: no two issued invoices share an ICV within one EGS
create unique index if not exists invoices_egs_icv_uidx
  on public.invoices(zatca_egs_id, zatca_icv)
  where zatca_icv is not null;

create or replace function public.zatca_commit_issue(
  p_egs          uuid,
  p_invoice      uuid,
  p_expected_icv bigint,   -- the EGS tail we read + signed against
  p_icv          bigint,   -- p_expected_icv + 1
  p_pih_used     text,     -- the PIH embedded in this invoice (prev hash, or the ZATCA seed)
  p_hash         text,     -- this invoice's hash → becomes the next PIH
  p_uuid         uuid,
  p_qr           text,
  p_xml          text,
  p_stamp        text,     -- digital signature (ds:SignatureValue)
  p_env          text,
  p_issue_date   date
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_icv bigint;
  v_rows int;
begin
  -- (1) idempotency precondition — lock THIS invoice row; already-issued is terminal.
  select zatca_icv into v_existing_icv
    from public.invoices
    where id = p_invoice and deleted_at is null
    for update;
  if not found then
    raise exception 'zatca_invoice_not_found' using errcode = 'P0002';
  end if;
  if v_existing_icv is not null then
    raise exception 'zatca_already_issued' using errcode = 'P0001';
  end if;

  -- (2) CAS-advance the per-EGS chain tail — only if it is still exactly what we signed against.
  update public.zatca_egs_units
     set last_icv = p_icv, last_pih = p_hash
   where id = p_egs and is_active and last_icv = p_expected_icv;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'zatca_chain_conflict' using errcode = 'P0001';
  end if;

  -- (3) persist the signed invoice atomically with the chain advance (status draft → issued).
  update public.invoices set
    zatca_icv       = p_icv,
    zatca_pih       = p_pih_used,
    zatca_hash      = p_hash,
    zatca_uuid      = p_uuid,
    zatca_qr        = p_qr,
    zatca_xml       = p_xml,
    zatca_stamp     = p_stamp,
    zatca_status    = 'signed',      -- chain committed; clearance/reporting happens next, retryably
    zatca_env       = p_env,
    zatca_egs_id    = p_egs,
    zatca_signed_at = now(),
    issue_date      = p_issue_date,
    status          = case when status = 'draft' then 'issued'::invoice_status else status end
  where id = p_invoice;
end;
$$;

-- Server-only: reachable solely through the service-role admin client (finance.manage actions).
revoke all on function public.zatca_commit_issue(uuid,uuid,bigint,bigint,text,text,uuid,text,text,text,text,date) from public;
revoke all on function public.zatca_commit_issue(uuid,uuid,bigint,bigint,text,text,uuid,text,text,text,text,date) from anon;
revoke all on function public.zatca_commit_issue(uuid,uuid,bigint,bigint,text,text,uuid,text,text,text,text,date) from authenticated;
grant execute on function public.zatca_commit_issue(uuid,uuid,bigint,bigint,text,text,uuid,text,text,text,text,date) to service_role;
