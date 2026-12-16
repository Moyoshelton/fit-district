-- Require password rotation for the four Synexis platform administrator accounts.
-- The requirement is cleared only by an actual Auth password-hash change.
create table if not exists public.user_password_change_requirements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default 'administrator_initial_password_rotation',
  created_at timestamptz not null default now()
);
alter table public.user_password_change_requirements enable row level security;
revoke all on public.user_password_change_requirements from public, anon, authenticated, service_role;
grant select, insert, delete on public.user_password_change_requirements to service_role;

create or replace function public.current_user_must_change_password()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_password_change_requirements r where r.user_id = (select auth.uid()));
$$;
revoke all on function public.current_user_must_change_password() from public, anon;
grant execute on function public.current_user_must_change_password() to authenticated;

create or replace function public.clear_password_change_requirement_after_auth_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.encrypted_password is not null and new.encrypted_password <> ''
     and new.encrypted_password is distinct from old.encrypted_password then
    delete from public.user_password_change_requirements where user_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.clear_password_change_requirement_after_auth_update() from public, anon, authenticated, service_role;
drop trigger if exists fit_district_clear_password_change_after_password_update on auth.users;
create trigger fit_district_clear_password_change_after_password_update
after update of encrypted_password on auth.users
for each row when (new.encrypted_password is distinct from old.encrypted_password)
execute function public.clear_password_change_requirement_after_auth_update();

insert into public.user_password_change_requirements (user_id, reason)
select u.id, 'synexis_platform_admin_initial_password_rotation'
from auth.users u
where lower(u.email) in ('cipher@synexistech.co.zw','shelton.moyo@synexistech.co.zw','admin@synexistech.co.zw','info@synexistech.co.zw')
and u.deleted_at is null
on conflict (user_id) do update set reason = excluded.reason;
