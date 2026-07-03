-- Juhood Pro — Migration 0014: make the ZATCA hash-chain identity write-once at the DB layer.
--
-- The chain-identity fields (zatca_icv, zatca_pih, zatca_hash, zatca_uuid) are assigned exactly
-- once, atomically, by zatca_commit_issue() (SECURITY DEFINER). After that they are the immutable
-- record of the signed invoice + its position in the per-EGS chain. finance.manage lets an
-- accountant UPDATE invoices via PostgREST, so without this guard a compromised/rogue accountant
-- JWT could rewrite an issued invoice's ICV/hash and fork the chain. This trigger forbids changing
-- any of the four once set — the commit RPC still works because it writes them while OLD is NULL.
--
-- Deliberately NOT frozen: zatca_status / zatca_xml / zatca_qr / zatca_cleared_at — these legally
-- transition after issuance (signed → cleared/reported, and clearance swaps in ZATCA's stamped XML
-- + re-generated QR).

create or replace function public.zatca_chain_immutable()
returns trigger language plpgsql as $$
begin
  if old.zatca_icv is not null and (
       new.zatca_icv  is distinct from old.zatca_icv
    or new.zatca_pih  is distinct from old.zatca_pih
    or new.zatca_hash is distinct from old.zatca_hash
    or new.zatca_uuid is distinct from old.zatca_uuid
  ) then
    raise exception 'zatca_chain_immutable: the ICV/PIH/hash/UUID of an issued invoice cannot be changed';
  end if;
  return new;
end $$;

drop trigger if exists trg_invoices_zatca_immutable on public.invoices;
-- Runs before the audit trigger fires; a raised exception aborts the whole UPDATE.
create trigger trg_invoices_zatca_immutable
  before update on public.invoices
  for each row execute function public.zatca_chain_immutable();
