-- Juhood Pro — Migration 0015: close the self-signup privilege-escalation hole
--
-- handle_new_user() previously copied the role from raw_user_meta_data->>'role', which is
-- CLIENT-CONTROLLABLE on public auth.signUp (options.data) — anyone able to sign up could
-- mint themselves a 'manager' row. New auth users now ALWAYS start as 'technician' (least
-- privilege). The intended role is applied right after creation by the manager-gated,
-- service-role UPDATE in createEmployeeAction. Public signups are additionally disabled at
-- the Supabase Auth level (config: disable_signup=true, set via Management API).

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.employees (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    'technician'
  )
  on conflict (id) do nothing;
  return new;
end $$;
