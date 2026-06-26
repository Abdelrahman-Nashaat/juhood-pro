-- Juhood Pro — Migration 0007: enforce the test review/approval gate at the DB layer.
-- The tests UPDATE RLS policy is gated by tests.enter, so without this a technician could
-- PATCH status='approved' / approved_by directly via REST, bypassing the app's tests.review
-- check. This BEFORE-UPDATE trigger requires tests.review for any review/approval state
-- change, and locks an APPROVED test's raw_inputs/computed against edits by non-reviewers.

create or replace function public.tests_review_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.status is distinct from old.status and new.status in ('reviewed','approved','rejected'))
     or (new.reviewed_by is distinct from old.reviewed_by)
     or (new.approved_by is distinct from old.approved_by)
     or (new.reviewed_at is distinct from old.reviewed_at)
     or (new.approved_at is distinct from old.approved_at)
     or (old.status = 'approved' and (
            new.raw_inputs is distinct from old.raw_inputs
         or new.computed is distinct from old.computed
         or new.passed is distinct from old.passed)) then
    if not public.has_permission('tests.review') then
      raise exception 'forbidden: review/approval requires the tests.review permission' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Run BEFORE the audit trigger; name chosen so it fires before trg_tests_audit alphabetically is irrelevant
-- (BEFORE triggers run before AFTER triggers regardless), but keep a clear name.
drop trigger if exists trg_tests_review_guard on public.tests;
create trigger trg_tests_review_guard before update on public.tests
  for each row execute function public.tests_review_guard();
