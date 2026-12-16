-- Allowlisted, verified Synexis platform administrator bootstrap.
-- This is additive: it never creates Auth users, changes passwords, or changes seller roles.
-- An address is promoted only after Supabase Auth confirms ownership of that exact email.

create table if not exists public.platform_admin_email_allowlist (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint platform_admin_email_allowlist_lowercase_check
    check (email = lower(btrim(email)) and email like '%@synexistech.co.zw')
);

insert into public.platform_admin_email_allowlist (email)
values
  ('admin@synexistech.co.zw'),
  ('info@synexistech.co.zw'),
  ('cipher@synexistech.co.zw'),
  ('shelton.moyo@synexistech.co.zw')
on conflict (email) do nothing;

alter table public.platform_admin_email_allowlist enable row level security;
revoke all on public.platform_admin_email_allowlist from public, anon, authenticated, service_role;
-- Only the server-side service-role client can read the allowlist or administer access.
grant select on public.platform_admin_email_allowlist to service_role;
grant select, insert, update on public.platform_admins to service_role;
grant select, insert on public.admin_permissions, public.admin_user_permissions to service_role;

create or replace function public.grant_allowlisted_platform_admin(
  p_user_id uuid,
  p_email text,
  p_email_confirmed_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  if p_user_id is null or p_email_confirmed_at is null or p_email is null then
    return;
  end if;

  if not exists (
    select 1
      from public.platform_admin_email_allowlist a
     where a.email = pg_catalog.lower(pg_catalog.btrim(p_email))
  ) then
    return;
  end if;

  -- Do not trust caller-supplied identity values: re-check the stable Auth user ID.
  if not exists (
    select 1
      from auth.users u
     where u.id = p_user_id
       and pg_catalog.lower(u.email) = pg_catalog.lower(pg_catalog.btrim(p_email))
       and u.email_confirmed_at is not null
       and u.deleted_at is null
  ) then
    return;
  end if;

  insert into public.platform_admins (user_id, assigned_by, is_active)
  values (p_user_id, null, true)
  on conflict (user_id) do nothing
  returning id into v_admin_id;

  -- Existing inactive administrator records are intentionally not reactivated.
  if v_admin_id is null then
    return;
  end if;

  insert into public.admin_permissions (permission_key, description)
  values
    ('users.read', 'View registered platform users and their roles.'),
    ('admins.manage', 'Manage allowlisted platform administrator access.'),
    ('seller_applications.review', 'Approve or reject seller applications.'),
    ('stores.read', 'View registered seller stores and memberships.'),
    ('audit.read', 'View platform administrative audit history.')
  on conflict (permission_key) do nothing;

  insert into public.admin_user_permissions (admin_id, permission_id, granted_by)
  select v_admin_id, p.id, null
    from public.admin_permissions p
   where p.permission_key in (
     'users.read', 'admins.manage', 'seller_applications.review', 'stores.read', 'audit.read'
   )
  on conflict (admin_id, permission_id) do nothing;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    null,
    'platform_admin_auto_assigned',
    'platform_admin',
    v_admin_id,
    null,
    pg_catalog.jsonb_build_object(
      'user_id', p_user_id,
      'email', pg_catalog.lower(pg_catalog.btrim(p_email)),
      'source', 'verified_email_allowlist'
    )
  );
end;
$$;

revoke all on function public.grant_allowlisted_platform_admin(uuid, text, timestamptz)
  from public, anon, authenticated, service_role;

create or replace function public.on_auth_user_verified_platform_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.grant_allowlisted_platform_admin(
    new.id,
    new.email,
    new.email_confirmed_at
  );
  return new;
end;
$$;

revoke all on function public.on_auth_user_verified_platform_admin()
  from public, anon, authenticated, service_role;

drop trigger if exists fit_district_platform_admin_after_auth_insert on auth.users;
create trigger fit_district_platform_admin_after_auth_insert
after insert on auth.users
for each row
execute function public.on_auth_user_verified_platform_admin();

drop trigger if exists fit_district_platform_admin_after_auth_update on auth.users;
create trigger fit_district_platform_admin_after_auth_update
after update of email, email_confirmed_at on auth.users
for each row
when (new.email is distinct from old.email or new.email_confirmed_at is distinct from old.email_confirmed_at)
execute function public.on_auth_user_verified_platform_admin();

-- Backfill only accounts that already exist, are verified, and exactly match the allowlist.
do $$
declare
  v_user record;
begin
  for v_user in
    select u.id, u.email, u.email_confirmed_at
      from auth.users u
      join public.platform_admin_email_allowlist a
        on a.email = pg_catalog.lower(u.email)
     where u.email_confirmed_at is not null
       and u.deleted_at is null
  loop
    perform public.grant_allowlisted_platform_admin(
      v_user.id,
      v_user.email,
      v_user.email_confirmed_at
    );
  end loop;
end;
$$;
