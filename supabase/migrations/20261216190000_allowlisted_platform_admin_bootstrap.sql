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

-- Remove table-level capabilities that bypass RLS or are never required by API roles.
revoke truncate, references, trigger on all tables in schema public from public, anon, authenticated;

alter table public.platform_admin_email_allowlist enable row level security;
revoke all on public.platform_admin_email_allowlist from public, anon, authenticated, service_role;
revoke all on public.platform_admins, public.admin_permissions, public.admin_user_permissions, public.admin_audit_logs
  from public, anon, authenticated;
revoke truncate, references, trigger on table public.platform_admins, public.admin_permissions, public.admin_user_permissions, public.admin_audit_logs
  from service_role;
-- Only the server-side service-role client can read the allowlist or administer access.
grant select on public.platform_admin_email_allowlist to service_role;
grant select, insert, update on public.platform_admins to service_role;
grant select on public.profiles, public.user_roles, public.seller_applications, public.seller_members, public.seller_stores to service_role;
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

create or replace function public.set_allowlisted_platform_admin_access(
  p_actor_user_id uuid,
  p_target_user_id uuid,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_admin_id uuid;
  v_target_email text;
  v_target_confirmed_at timestamptz;
  v_admin_id uuid;
  v_old_active boolean;
begin
  if p_actor_user_id is null or p_target_user_id is null or p_is_active is null then
    raise exception 'Actor, target and access state are required.' using errcode = '22023';
  end if;

  select pa.id into v_actor_admin_id
    from public.platform_admins pa
   where pa.user_id = p_actor_user_id and pa.is_active = true;
  if v_actor_admin_id is null then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;

  if p_is_active and p_actor_user_id = p_target_user_id then
    -- Re-affirming one's own access is harmless, but it must still be allowlisted.
    null;
  elsif not p_is_active and p_actor_user_id = p_target_user_id then
    raise exception 'Administrators cannot deactivate their own account.' using errcode = '42501';
  end if;

  select pg_catalog.lower(u.email), u.email_confirmed_at
    into v_target_email, v_target_confirmed_at
    from auth.users u
   where u.id = p_target_user_id and u.deleted_at is null;

  if v_target_email is null then
    raise exception 'Target Auth user not found.' using errcode = 'P0002';
  end if;

  select pa.id, pa.is_active into v_admin_id, v_old_active
    from public.platform_admins pa
   where pa.user_id = p_target_user_id
   for update;

  if p_is_active then
    if v_target_confirmed_at is null or not exists (
      select 1 from public.platform_admin_email_allowlist a
       where a.email = v_target_email
    ) then
      raise exception 'Only verified Synexis allowlisted accounts can be platform administrators.' using errcode = '42501';
    end if;

    insert into public.platform_admins (user_id, assigned_by, is_active)
    values (p_target_user_id, p_actor_user_id, true)
    on conflict (user_id) do update
      set assigned_by = excluded.assigned_by,
          is_active = true
    returning id into v_admin_id;

    insert into public.admin_permissions (permission_key, description)
    values
      ('users.read', 'View registered platform users and their roles.'),
      ('admins.manage', 'Manage allowlisted platform administrator access.'),
      ('seller_applications.review', 'Approve or reject seller applications.'),
      ('stores.read', 'View registered seller stores and memberships.'),
      ('audit.read', 'View platform administrative audit history.')
    on conflict (permission_key) do nothing;

    insert into public.admin_user_permissions (admin_id, permission_id, granted_by)
    select v_admin_id, p.id, p_actor_user_id
      from public.admin_permissions p
     where p.permission_key in (
       'users.read', 'admins.manage', 'seller_applications.review', 'stores.read', 'audit.read'
     )
    on conflict (admin_id, permission_id) do nothing;
  else
    if v_admin_id is null then
      raise exception 'Target user is not a platform administrator.' using errcode = 'P0002';
    end if;
    update public.platform_admins set is_active = false where id = v_admin_id;
  end if;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    p_actor_user_id,
    case when p_is_active then 'platform_admin_activated' else 'platform_admin_deactivated' end,
    'platform_admin',
    v_admin_id,
    pg_catalog.jsonb_build_object('user_id', p_target_user_id, 'email', v_target_email, 'is_active', coalesce(v_old_active, false)),
    pg_catalog.jsonb_build_object('user_id', p_target_user_id, 'email', v_target_email, 'is_active', p_is_active)
  );

  return pg_catalog.jsonb_build_object(
    'user_id', p_target_user_id,
    'email', v_target_email,
    'is_active', p_is_active,
    'admin_id', v_admin_id
  );
end;
$$;

revoke all on function public.set_allowlisted_platform_admin_access(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.set_allowlisted_platform_admin_access(uuid, uuid, boolean)
  to service_role;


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
