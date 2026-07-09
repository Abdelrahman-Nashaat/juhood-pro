-- Juhood Pro — Migration 0016: in-app notifications (spec §4 «الإشعارات — تنبيهات للعمليات والمواعيد النهائية»)
--
-- Rows are written ONLY by the server (service role) from the relevant actions/cron;
-- recipients read their own rows and may mark them read. Realtime powers the bell.

create table if not exists public.notifications (
  id           bigint generated always as identity primary key,
  recipient_id uuid not null references public.employees(id) on delete cascade,
  kind         text not null,          -- request_created | test_review | test_decided | report_review | report_decided | payment_recorded | request_due
  title        text not null,
  body         text,
  entity_type  text,
  entity_id    text,
  href         text,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists notifications_recipient_idx on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications(recipient_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (recipient_id = auth.uid());

-- recipient may mark own rows read (the only client-side mutation)
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- no client insert/delete policies: service-role writes only

-- Realtime feed for the in-app bell
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;
