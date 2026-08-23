-- ============================================================================
-- 0029 — an index for the question the lab actually asks of the scan log
--
-- certificate_scans had two indexes, both for lookups the *system* makes:
--   (certificate_id, created_at)  — the per-certificate history
--   (ip, created_at)              — the 60-per-24h rate bucket
--
-- Neither serves "how many verifications happened across the whole lab in the last
-- 30 days, and how many of them found nothing" — a scan of the table. At 56 rows that
-- is free, which is exactly why it would ship unnoticed and degrade silently later:
-- this table grows on every public scan and nothing prunes it.
--
-- The partial index on result='not_found' is separate on purpose. Those rows are the
-- only fraud/typo signal the lab has — a document presented that this lab never issued
-- — and they carry no certificate_id, so they appear in no per-certificate view. The
-- lab-wide count is the only place they surface at all.
-- ============================================================================

create index if not exists cert_scans_time_idx
  on public.certificate_scans (created_at desc);

create index if not exists cert_scans_notfound_idx
  on public.certificate_scans (created_at desc)
  where result = 'not_found';
