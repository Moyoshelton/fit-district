-- FIT DISTRICT production-readiness: seller operations and finance.
-- Additive migration: preserves existing marketplace records. Apply only after the
-- original 20261210220610 baseline has been recovered and the ordered chain reviewed.

do $$
begin
  if to_regclass('public.seller_applications') is null
     or to_regclass('public.seller_stores') is null
     or to_regclass('public.seller_members') is null
     or to_regclass('public.seller_orders') is null
     or to_regclass('public.orders') is null
     or to_regclass('public.payments') is null
     or to_regclass('public.refunds') is null
     or to_regclass('public.platform_admins') is null
     or to_regclass('public.admin_audit_logs') is null then
    raise exception 'FIT DISTRICT baseline is incomplete: required seller, order, payment or admin tables are missing.';
  end if;
end;
$$;

-- Seller onboarding review state. Existing application submissions remain intact.
alter table public.seller_applications
  add column if not exists status text not null default 'pending',
  add column if not exists reviewed_by uuid references auth.users(id),
  add column if not exists reviewed_at timestamptz,
  add column if not exists rejection_reason text,
  add column if not exists store_id uuid references public.seller_stores(id);

alter table public.seller_applications
  drop constraint if exists seller_applications_review_status_check;
alter table public.seller_applications
  add constraint seller_applications_review_status_check
  check (status in ('pending', 'approved', 'rejected', 'suspended')) not valid;

-- Preserve the existing application lifecycle and its store relationship when
-- introducing the compatibility status column on the established MVP schema.
update public.seller_applications sa
   set status = sa.application_status::text,
       store_id = coalesce(sa.store_id, ss.id)
  from public.seller_stores ss
 where ss.application_id = sa.id;

update public.seller_applications sa
   set status = sa.application_status::text
 where sa.status is distinct from sa.application_status::text;

create index if not exists seller_applications_status_created_idx
  on public.seller_applications (status, created_at);

-- Store creation is performed atomically with the application decision. The
-- insert maps only columns that exist in the recovered baseline; omitted columns
-- retain their database defaults. Missing required baseline columns fail closed.
create or replace function public.review_seller_application(
  p_application_id uuid,
  p_admin_user_id uuid,
  p_decision text,
  p_rejection_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.seller_applications%rowtype;
  v_store_id uuid;
  v_payload jsonb;
  v_columns text[];
  v_values text[];
  v_membership_columns text[];
  v_membership_values text[];
  v_reason text;
  v_slug text;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.platform_admins pa
    where pa.user_id = p_admin_user_id and pa.is_active = true
  ) then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;

  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject.' using errcode = '22023';
  end if;

  v_reason := nullif(pg_catalog.btrim(coalesce(p_rejection_reason, '')), '');
  if p_decision = 'reject' and (v_reason is null or pg_catalog.length(v_reason) > 1000) then
    raise exception 'A rejection reason of 1–1000 characters is required.' using errcode = '22023';
  end if;

  select * into v_application
  from public.seller_applications
  where id = p_application_id
  for update;

  if not found or v_application.status <> 'pending' then
    raise exception 'Only pending seller applications can be reviewed.' using errcode = 'P0001';
  end if;

  if p_decision = 'reject' then
    update public.seller_applications
       set status = 'rejected',
           application_status = 'rejected',
           reviewed_by = p_admin_user_id,
           reviewed_at = pg_catalog.now(),
           rejection_reason = v_reason
     where id = p_application_id;

    insert into public.admin_audit_logs (
      admin_user_id, action, entity_type, entity_id, old_values, new_values
    ) values (
      p_admin_user_id, 'seller_application_rejected', 'seller_application', p_application_id,
      pg_catalog.jsonb_build_object('status', 'pending'),
      pg_catalog.jsonb_build_object('status', 'rejected', 'rejection_reason', v_reason)
    );

    return pg_catalog.jsonb_build_object(
      'application_id', p_application_id,
      'status', 'rejected'
    );
  end if;

  if v_application.user_id is null
     or pg_catalog.length(pg_catalog.btrim(coalesce(v_application.business_name, ''))) < 2 then
    raise exception 'The application is missing its owner or business name.' using errcode = '22023';
  end if;

  v_slug := pg_catalog.btrim(
    pg_catalog.regexp_replace(pg_catalog.lower(v_application.business_name), '[^a-z0-9]+', '-', 'g'),
    '-'
  ) || '-' || pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 8);

  v_payload := pg_catalog.jsonb_build_object(
    'owner_id', v_application.user_id,
    'name', v_application.business_name,
    'slug', v_slug,
    'status', 'approved',
    'description', v_application.description,
    'contact_email', v_application.contact_email,
    'contact_phone', v_application.contact_phone,
    'email', v_application.contact_email,
    'phone', v_application.contact_phone
  );

  select
    pg_catalog.array_agg(pg_catalog.quote_ident(c.column_name) order by c.ordinal_position),
    pg_catalog.array_agg(
      pg_catalog.format('(pg_catalog.jsonb_populate_record(null::public.seller_stores, $1)).%I', c.column_name)
      order by c.ordinal_position
    )
  into v_columns, v_values
  from information_schema.columns c
  where c.table_schema = 'public'
    and c.table_name = 'seller_stores'
    and c.column_name = any (array[
      'owner_id', 'name', 'slug', 'status', 'description', 'contact_email', 'contact_phone', 'email', 'phone'
    ])
    and c.is_generated = 'NEVER'
    and c.is_identity = 'NO';

  if v_columns is null
     or not ('owner_id' = any(v_columns))
     or not ('name' = any(v_columns))
     or not ('slug' = any(v_columns))
     or not ('status' = any(v_columns)) then
    raise exception 'Seller store baseline is missing owner_id, name, slug or status.';
  end if;

  execute pg_catalog.format(
    'insert into public.seller_stores (%s) select %s returning id',
    pg_catalog.array_to_string(v_columns, ', '),
    pg_catalog.array_to_string(v_values, ', ')
  )
  into v_store_id
  using v_payload;

  v_payload := pg_catalog.jsonb_build_object(
    'store_id', v_store_id,
    'user_id', v_application.user_id,
    'role', 'owner',
    'access_role', 'owner',
    'created_by', v_application.user_id,
    'added_by', v_application.user_id
  );

  select
    pg_catalog.array_agg(pg_catalog.quote_ident(c.column_name) order by c.ordinal_position),
    pg_catalog.array_agg(
      pg_catalog.format('(pg_catalog.jsonb_populate_record(null::public.seller_members, $1)).%I', c.column_name)
      order by c.ordinal_position
    )
  into v_membership_columns, v_membership_values
  from information_schema.columns c
  where c.table_schema = 'public'
    and c.table_name = 'seller_members'
    and c.column_name = any (array['store_id', 'user_id', 'role', 'access_role', 'created_by', 'added_by'])
    and c.is_generated = 'NEVER'
    and c.is_identity = 'NO';

  if v_membership_columns is null
     or not ('store_id' = any(v_membership_columns))
     or not ('user_id' = any(v_membership_columns)) then
    raise exception 'Seller membership baseline is missing store_id or user_id.';
  end if;

  execute pg_catalog.format(
    'insert into public.seller_members (%s) select %s',
    pg_catalog.array_to_string(v_membership_columns, ', '),
    pg_catalog.array_to_string(v_membership_values, ', ')
  )
  using v_payload;

  update public.seller_applications
     set status = 'approved',
         application_status = 'approved',
         reviewed_by = p_admin_user_id,
         reviewed_at = pg_catalog.now(),
         rejection_reason = null,
         store_id = v_store_id
   where id = p_application_id;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    p_admin_user_id, 'seller_application_approved', 'seller_application', p_application_id,
    pg_catalog.jsonb_build_object('status', 'pending'),
    pg_catalog.jsonb_build_object('status', 'approved', 'store_id', v_store_id)
  );

  return pg_catalog.jsonb_build_object(
    'application_id', p_application_id,
    'status', 'approved',
    'store_id', v_store_id
  );
end;
$$;

revoke all on function public.review_seller_application(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.review_seller_application(uuid, uuid, text, text)
  to service_role;

-- Seller fulfilment history and lifecycle timestamps.
alter table public.seller_orders
  add column if not exists processing_at timestamptz,
  add column if not exists shipped_at timestamptz,
  add column if not exists delivered_at timestamptz;

create table if not exists public.seller_order_status_events (
  id uuid primary key default gen_random_uuid(),
  seller_order_id uuid not null references public.seller_orders(id) on delete restrict,
  changed_by uuid not null references auth.users(id),
  from_status text not null,
  to_status text not null,
  note text,
  created_at timestamptz not null default now(),
  constraint seller_order_status_events_transition_check
    check (to_status in ('processing', 'shipped', 'delivered'))
);

create index if not exists seller_order_status_events_order_created_idx
  on public.seller_order_status_events (seller_order_id, created_at desc);

alter table public.seller_order_status_events enable row level security;

drop policy if exists "Store members view seller order status history"
  on public.seller_order_status_events;
create policy "Store members view seller order status history"
on public.seller_order_status_events
for select
to authenticated
using (
  exists (
    select 1
    from public.seller_orders so
    join public.seller_members sm on sm.store_id = so.store_id
    where so.id = seller_order_status_events.seller_order_id
      and sm.user_id = (select auth.uid())
  )
);

drop policy if exists "Customers view their seller order status history"
  on public.seller_order_status_events;
create policy "Customers view their seller order status history"
on public.seller_order_status_events
for select
to authenticated
using (
  exists (
    select 1
    from public.seller_orders so
    join public.orders o on o.id = so.order_id
    where so.id = seller_order_status_events.seller_order_id
      and o.user_id = (select auth.uid())
  )
);

grant select on public.seller_order_status_events to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.seller_order_status_events from anon, authenticated, service_role;

create or replace function public.update_seller_order_fulfilment(
  p_seller_order_id uuid,
  p_next_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_order public.seller_orders%rowtype;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_next_status is null or p_next_status not in ('processing', 'shipped', 'delivered') then
    raise exception 'Unsupported fulfilment status.' using errcode = '22023';
  end if;
  if v_note is not null and pg_catalog.length(v_note) > 1000 then
    raise exception 'Fulfilment note is too long.' using errcode = '22023';
  end if;

  select so.* into v_order
  from public.seller_orders so
  join public.seller_stores ss on ss.id = so.store_id and ss.status = 'approved'
  join public.seller_members sm on sm.store_id = so.store_id and sm.user_id = v_user_id
  where so.id = p_seller_order_id
  for update of so;

  if not found then
    raise exception 'Seller order not found or store access denied.' using errcode = '42501';
  end if;

  if not (
    (v_order.status = 'pending' and p_next_status = 'processing')
    or (v_order.status = 'processing' and p_next_status = 'shipped')
    or (v_order.status = 'shipped' and p_next_status = 'delivered')
  ) then
    raise exception 'Invalid fulfilment transition from % to %.', v_order.status, p_next_status
      using errcode = '55000';
  end if;

  if p_next_status = 'processing' and not exists (
    select 1 from public.payments p
    where p.order_id = v_order.order_id and p.status = 'succeeded'
  ) then
    raise exception 'A successful payment is required before fulfilment can begin.' using errcode = '55000';
  end if;

  update public.seller_orders
     set status = p_next_status,
         processing_at = case when p_next_status = 'processing' then pg_catalog.now() else processing_at end,
         shipped_at = case when p_next_status = 'shipped' then pg_catalog.now() else shipped_at end,
         delivered_at = case when p_next_status = 'delivered' then pg_catalog.now() else delivered_at end,
         updated_at = pg_catalog.now()
   where id = p_seller_order_id;

  insert into public.seller_order_status_events (
    seller_order_id, changed_by, from_status, to_status, note
  ) values (
    p_seller_order_id, v_user_id, v_order.status, p_next_status, v_note
  );

  if p_next_status = 'delivered' and not exists (
    select 1 from public.seller_orders so
    where so.order_id = v_order.order_id and so.status <> 'delivered'
  ) then
    update public.orders
       set status = 'delivered', updated_at = pg_catalog.now()
     where id = v_order.order_id
       and status in ('confirmed', 'processing', 'shipped');
  end if;

  return pg_catalog.jsonb_build_object(
    'seller_order_id', p_seller_order_id,
    'status', p_next_status
  );
end;
$$;

revoke all on function public.update_seller_order_fulfilment(uuid, text, text)
  from public, anon;
grant execute on function public.update_seller_order_fulfilment(uuid, text, text)
  to authenticated;

-- Financial configuration is explicit: the migration does not invent a
-- commission rate. Payouts remain unavailable until an administrator configures it.
create table if not exists public.platform_finance_settings (
  id boolean primary key default true check (id = true),
  commission_bps integer not null default 0
    check (commission_bps between 0 and 10000),
  is_configured boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

insert into public.platform_finance_settings (id, commission_bps, is_configured)
values (true, 0, false)
on conflict (id) do nothing;

create table if not exists public.seller_financial_ledger (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  seller_order_id uuid references public.seller_orders(id) on delete restrict,
  entry_type text not null check (
    entry_type in ('sale_credit', 'commission_debit', 'commission_reversal_credit', 'refund_debit', 'payout_debit', 'adjustment')
  ),
  amount_cents bigint not null check (amount_cents <> 0),
  currency text not null default 'USD' check (currency = 'USD'),
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists seller_financial_ledger_store_created_idx
  on public.seller_financial_ledger (store_id, created_at desc);

-- When a refund completes after seller earnings have been recorded, allocate
-- the merchandise portion proportionally across the seller orders. Delivery
-- refunds remain a platform cost. Unsettled seller orders receive no debit.
create or replace function public.record_seller_refund_ledger_entries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_order_subtotal bigint;
  v_seller_subtotal bigint;
  v_refund_to_allocate bigint;
  v_remaining bigint;
  v_share bigint;
  v_count integer;
  v_index integer := 0;
  v_commission_debit bigint;
  v_commission_reversal bigint;
  v_total_refunded bigint;
  v_existing_reversal bigint;
  v_seller record;
begin
  if new.status <> 'processed' or old.status = 'processed' then
    return new;
  end if;

  select p.order_id into v_order_id
  from public.payments p
  where p.id = new.payment_id;

  if v_order_id is null then
    raise exception 'Refund payment order could not be resolved.' using errcode = '23503';
  end if;

  select coalesce(sum(so.subtotal_cents), 0)
    into v_seller_subtotal
  from public.seller_orders so
  where so.order_id = v_order_id;

  if v_seller_subtotal <= 0 then
    return new;
  end if;

  v_refund_to_allocate := least(new.amount_cents::bigint, v_seller_subtotal);
  v_remaining := v_refund_to_allocate;

  select count(*)::integer into v_count
  from public.seller_orders so
  where so.order_id = v_order_id;

  if v_count = 0 then
    return new;
  end if;

  for v_seller in
    select so.id, so.store_id, so.subtotal_cents
    from public.seller_orders so
    where so.order_id = v_order_id
    order by so.id
  loop
    v_index := v_index + 1;
    if v_index = v_count then
      v_share := v_remaining;
    else
      v_share := pg_catalog.floor(
        v_refund_to_allocate::numeric * v_seller.subtotal_cents / v_seller_subtotal
      )::bigint;
      v_remaining := v_remaining - v_share;
    end if;

    if v_share > 0 and exists (
      select 1 from public.seller_financial_ledger l
      where l.seller_order_id = v_seller.id
        and l.entry_type = 'sale_credit'
    ) then
      perform 1 from public.seller_stores ss where ss.id = v_seller.store_id for update;

      insert into public.seller_financial_ledger (
        store_id, seller_order_id, entry_type, amount_cents,
        idempotency_key, metadata, created_by
      ) values (
        v_seller.store_id, v_seller.id, 'refund_debit', -v_share,
        'refund:' || new.id::text || ':seller-order:' || v_seller.id::text,
        pg_catalog.jsonb_build_object(
          'refund_id', new.id,
          'payment_id', new.payment_id,
          'refund_amount_cents', new.amount_cents,
          'allocated_merchandise_refund_cents', v_share
        ),
        null
      )
      on conflict (idempotency_key) do nothing;

      select coalesce(-sum(l.amount_cents), 0)
        into v_commission_debit
      from public.seller_financial_ledger l
      where l.seller_order_id = v_seller.id
        and l.entry_type = 'commission_debit';

      select coalesce(-sum(l.amount_cents), 0)
        into v_total_refunded
      from public.seller_financial_ledger l
      where l.seller_order_id = v_seller.id
        and l.entry_type = 'refund_debit';

      select coalesce(sum(l.amount_cents), 0)
        into v_existing_reversal
      from public.seller_financial_ledger l
      where l.seller_order_id = v_seller.id
        and l.entry_type = 'commission_reversal_credit';

      v_commission_reversal := pg_catalog.floor(
        v_commission_debit::numeric * least(v_total_refunded, v_seller.subtotal_cents) / v_seller.subtotal_cents
      )::bigint - v_existing_reversal;

      if v_commission_reversal > 0 then
        insert into public.seller_financial_ledger (
          store_id, seller_order_id, entry_type, amount_cents,
          idempotency_key, metadata, created_by
        ) values (
          v_seller.store_id, v_seller.id, 'commission_reversal_credit', v_commission_reversal,
          'refund:' || new.id::text || ':seller-order:' || v_seller.id::text || ':commission-reversal',
          pg_catalog.jsonb_build_object(
            'refund_id', new.id,
            'reversed_commission_cents', v_commission_reversal
          ),
          null
        )
        on conflict (idempotency_key) do nothing;
      end if;
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.record_seller_refund_ledger_entries()
  from public, anon, authenticated;
grant execute on function public.record_seller_refund_ledger_entries()
  to service_role;

drop trigger if exists record_seller_refund_ledger_entries on public.refunds;
create trigger record_seller_refund_ledger_entries
after update of status on public.refunds
for each row
when (new.status = 'processed' and old.status is distinct from new.status)
execute function public.record_seller_refund_ledger_entries();

create table if not exists public.seller_payout_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  requested_by uuid not null references auth.users(id),
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null default 'USD' check (currency = 'USD'),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'processing', 'paid', 'rejected')),
  request_note text,
  provider_reference text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists seller_payout_requests_store_status_idx
  on public.seller_payout_requests (store_id, status, created_at desc);

alter table public.platform_finance_settings enable row level security;
alter table public.seller_financial_ledger enable row level security;
alter table public.seller_payout_requests enable row level security;

drop policy if exists "Platform admins view finance settings" on public.platform_finance_settings;
create policy "Platform admins view finance settings"
on public.platform_finance_settings
for select
to authenticated
using (
  exists (
    select 1 from public.platform_admins pa
    where pa.user_id = (select auth.uid()) and pa.is_active = true
  )
);

drop policy if exists "Store members view their financial ledger" on public.seller_financial_ledger;
create policy "Store members view their financial ledger"
on public.seller_financial_ledger
for select
to authenticated
using (
  exists (
    select 1 from public.seller_members sm
    where sm.store_id = seller_financial_ledger.store_id
      and sm.user_id = (select auth.uid())
  )
);

drop policy if exists "Store members view their payout requests" on public.seller_payout_requests;
create policy "Store members view their payout requests"
on public.seller_payout_requests
for select
to authenticated
using (
  exists (
    select 1 from public.seller_members sm
    where sm.store_id = seller_payout_requests.store_id
      and sm.user_id = (select auth.uid())
  )
);

grant select on public.platform_finance_settings,
  public.seller_financial_ledger,
  public.seller_payout_requests to authenticated;
grant select on public.seller_order_status_events,
  public.platform_finance_settings,
  public.seller_financial_ledger,
  public.seller_payout_requests to service_role;
revoke all on table public.seller_order_status_events,
  public.platform_finance_settings,
  public.seller_financial_ledger,
  public.seller_payout_requests from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.platform_finance_settings,
     public.seller_financial_ledger,
     public.seller_payout_requests
  from anon, authenticated, service_role;

create or replace function public.configure_platform_commission(
  p_admin_user_id uuid,
  p_commission_bps integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_commission_bps integer;
  v_old_configured boolean;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.platform_admins pa
    where pa.user_id = p_admin_user_id and pa.is_active = true
  ) then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;
  if p_commission_bps is null or p_commission_bps < 0 or p_commission_bps > 10000 then
    raise exception 'Commission must be between 0 and 10000 basis points.' using errcode = '22023';
  end if;

  select commission_bps, is_configured
    into v_old_commission_bps, v_old_configured
  from public.platform_finance_settings
  where id = true
  for update;

  update public.platform_finance_settings
     set commission_bps = p_commission_bps,
         is_configured = true,
         updated_by = p_admin_user_id,
         updated_at = pg_catalog.now()
   where id = true;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    p_admin_user_id, 'platform_commission_configured', 'platform_finance_settings', p_admin_user_id,
    pg_catalog.jsonb_build_object('commission_bps', v_old_commission_bps, 'is_configured', v_old_configured),
    pg_catalog.jsonb_build_object('commission_bps', p_commission_bps, 'is_configured', true)
  );

  return pg_catalog.jsonb_build_object(
    'commission_bps', p_commission_bps,
    'is_configured', true
  );
end;
$$;

revoke all on function public.configure_platform_commission(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.configure_platform_commission(uuid, integer)
  to service_role;

create or replace function public.record_seller_order_earning(
  p_seller_order_id uuid,
  p_admin_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store_id uuid;
  v_order_id uuid;
  v_subtotal bigint;
  v_currency text;
  v_payment_ok boolean;
  v_commission_bps integer;
  v_commission bigint;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.platform_admins pa
    where pa.user_id = p_admin_user_id and pa.is_active = true
  ) then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;

  select so.store_id, so.order_id, so.subtotal_cents, o.currency
    into v_store_id, v_order_id, v_subtotal, v_currency
  from public.seller_orders so
  join public.orders o on o.id = so.order_id
  where so.id = p_seller_order_id
    and so.status = 'delivered'
  for update of so;

  if not found then
    raise exception 'Only delivered seller orders can be settled.' using errcode = '55000';
  end if;
  if v_currency <> 'USD' then
    raise exception 'Only USD orders can enter the current payout ledger.' using errcode = '22023';
  end if;

  select exists (
    select 1 from public.payments p
    where p.order_id = v_order_id
      and p.status = 'succeeded'
      and not exists (
        select 1 from public.refunds r
        where r.payment_id = p.id and r.status in ('pending', 'approved')
      )
  ) into v_payment_ok;
  if not v_payment_ok then
    raise exception 'A successful payment is required before seller earnings are recorded.' using errcode = '55000';
  end if;

  select fs.commission_bps, fs.is_configured
    into v_commission_bps, v_payment_ok
  from public.platform_finance_settings fs
  where fs.id = true;
  if not coalesce(v_payment_ok, false) then
    raise exception 'Platform commission settings must be configured before settlement.' using errcode = '55000';
  end if;

  v_commission := (v_subtotal::numeric * v_commission_bps / 10000)::bigint;

  if v_subtotal is null or v_subtotal <= 0 then
    raise exception 'Seller order subtotal must be positive before settlement.' using errcode = '22003';
  end if;

  perform 1 from public.seller_stores ss where ss.id = v_store_id for update;

  insert into public.seller_financial_ledger (
    store_id, seller_order_id, entry_type, amount_cents, idempotency_key, metadata, created_by
  ) values (
    v_store_id, p_seller_order_id, 'sale_credit', v_subtotal,
    'seller-order:' || p_seller_order_id::text || ':sale',
    pg_catalog.jsonb_build_object('gross_cents', v_subtotal, 'commission_bps', v_commission_bps),
    p_admin_user_id
  )
  on conflict (idempotency_key) do nothing;

  if v_commission > 0 then
    insert into public.seller_financial_ledger (
      store_id, seller_order_id, entry_type, amount_cents, idempotency_key, metadata, created_by
    ) values (
      v_store_id, p_seller_order_id, 'commission_debit', -v_commission,
      'seller-order:' || p_seller_order_id::text || ':commission',
      pg_catalog.jsonb_build_object('commission_bps', v_commission_bps, 'commission_cents', v_commission),
      p_admin_user_id
    )
    on conflict (idempotency_key) do nothing;
  end if;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    p_admin_user_id, 'seller_order_earnings_recorded', 'seller_order', p_seller_order_id,
    pg_catalog.jsonb_build_object('settled', false),
    pg_catalog.jsonb_build_object(
      'settled', true,
      'gross_cents', v_subtotal,
      'commission_bps', v_commission_bps,
      'commission_cents', v_commission,
      'net_earnings_cents', v_subtotal - v_commission
    )
  );

  return pg_catalog.jsonb_build_object(
    'seller_order_id', p_seller_order_id,
    'gross_cents', v_subtotal,
    'commission_cents', v_commission,
    'net_earnings_cents', v_subtotal - v_commission,
    'currency', 'USD'
  );
end;
$$;

revoke all on function public.record_seller_order_earning(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.record_seller_order_earning(uuid, uuid)
  to service_role;

create or replace function public.request_seller_payout(
  p_store_id uuid,
  p_amount_cents bigint,
  p_request_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_available bigint;
  v_reserved bigint;
  v_payout_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Payout amount must be positive.' using errcode = '22023';
  end if;
  if p_request_note is not null and pg_catalog.length(p_request_note) > 1000 then
    raise exception 'Payout note is too long.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.seller_members sm
    join public.seller_stores ss on ss.id = sm.store_id and ss.status = 'approved'
    where sm.store_id = p_store_id and sm.user_id = v_user_id
  ) then
    raise exception 'Approved store membership required.' using errcode = '42501';
  end if;

  perform 1 from public.seller_stores ss where ss.id = p_store_id for update;

  if exists (
    select 1
    from public.seller_orders so
    join public.payments p on p.order_id = so.order_id
    join public.refunds r on r.payment_id = p.id
    where so.store_id = p_store_id and r.status in ('pending', 'approved')
  ) then
    raise exception 'Resolve pending refunds before requesting a seller payout.' using errcode = '55000';
  end if;

  select coalesce(sum(l.amount_cents), 0)
    into v_available
  from public.seller_financial_ledger l
  where l.store_id = p_store_id;

  select coalesce(sum(r.amount_cents), 0)
    into v_reserved
  from public.seller_payout_requests r
  where r.store_id = p_store_id
    and r.status in ('pending', 'approved', 'processing');

  if p_amount_cents > v_available - v_reserved then
    raise exception 'Requested payout exceeds the available seller balance.' using errcode = '22003';
  end if;

  insert into public.seller_payout_requests (
    store_id, requested_by, amount_cents, request_note
  ) values (
    p_store_id, v_user_id, p_amount_cents, nullif(pg_catalog.btrim(p_request_note), '')
  )
  returning id into v_payout_id;

  return pg_catalog.jsonb_build_object(
    'payout_request_id', v_payout_id,
    'status', 'pending',
    'amount_cents', p_amount_cents,
    'currency', 'USD'
  );
end;
$$;

revoke all on function public.request_seller_payout(uuid, bigint, text)
  from public, anon;
grant execute on function public.request_seller_payout(uuid, bigint, text)
  to authenticated;

create or replace function public.admin_update_seller_payout(
  p_payout_request_id uuid,
  p_admin_user_id uuid,
  p_next_status text,
  p_provider_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.seller_payout_requests%rowtype;
  v_reference text := nullif(pg_catalog.btrim(coalesce(p_provider_reference, '')), '');
  v_ledger_balance bigint;
  v_other_reserved bigint;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.platform_admins pa
    where pa.user_id = p_admin_user_id and pa.is_active = true
  ) then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;
  if p_next_status is null then
    raise exception 'A payout status is required.' using errcode = '22023';
  end if;

  select * into v_payout
  from public.seller_payout_requests
  where id = p_payout_request_id
  for update;

  if not found then
    raise exception 'Payout request not found.' using errcode = 'P0002';
  end if;

  if not (
    (v_payout.status = 'pending' and p_next_status in ('approved', 'rejected'))
    or (v_payout.status = 'approved' and p_next_status in ('processing', 'rejected'))
    or (v_payout.status = 'processing' and p_next_status in ('paid', 'rejected'))
  ) then
    raise exception 'Invalid payout transition from % to %.', v_payout.status, p_next_status
      using errcode = '55000';
  end if;

  if p_next_status = 'paid' then
    if v_reference is null or pg_catalog.length(v_reference) > 160 then
      raise exception 'A valid payout provider reference is required.' using errcode = '22023';
    end if;

    perform 1 from public.seller_stores ss where ss.id = v_payout.store_id for update;

    if exists (
      select 1
      from public.seller_orders so
      join public.payments p on p.order_id = so.order_id
      join public.refunds r on r.payment_id = p.id
      where so.store_id = v_payout.store_id and r.status in ('pending', 'approved')
    ) then
      raise exception 'Resolve pending refunds before paying out this seller.' using errcode = '55000';
    end if;

    select coalesce(sum(l.amount_cents), 0)
      into v_ledger_balance
    from public.seller_financial_ledger l
    where l.store_id = v_payout.store_id;

    select coalesce(sum(r.amount_cents), 0)
      into v_other_reserved
    from public.seller_payout_requests r
    where r.store_id = v_payout.store_id
      and r.id <> v_payout.id
      and r.status in ('pending', 'approved', 'processing');

    if v_payout.amount_cents > v_ledger_balance - v_other_reserved then
      raise exception 'Seller balance changed after this payout was requested. Reconcile the balance before payment.' using errcode = '22003';
    end if;

    insert into public.seller_financial_ledger (
      store_id, entry_type, amount_cents, idempotency_key, metadata, created_by
    ) values (
      v_payout.store_id, 'payout_debit', -v_payout.amount_cents,
      'seller-payout:' || v_payout.id::text || ':paid',
      pg_catalog.jsonb_build_object('payout_request_id', v_payout.id, 'provider_reference', v_reference),
      p_admin_user_id
    )
    on conflict (idempotency_key) do nothing;
  end if;

  update public.seller_payout_requests
     set status = p_next_status,
         provider_reference = case when p_next_status = 'paid' then v_reference else provider_reference end,
         reviewed_by = p_admin_user_id,
         reviewed_at = coalesce(reviewed_at, pg_catalog.now()),
         processed_at = case when p_next_status = 'paid' then pg_catalog.now() else processed_at end,
         updated_at = pg_catalog.now()
   where id = p_payout_request_id;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    p_admin_user_id, 'seller_payout_status_changed', 'seller_payout_request', p_payout_request_id,
    pg_catalog.jsonb_build_object('status', v_payout.status),
    pg_catalog.jsonb_build_object(
      'status', p_next_status,
      'amount_cents', v_payout.amount_cents,
      'provider_reference', case when p_next_status = 'paid' then v_reference else null end
    )
  );

  return pg_catalog.jsonb_build_object(
    'payout_request_id', p_payout_request_id,
    'status', p_next_status
  );
end;
$$;

revoke all on function public.admin_update_seller_payout(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_update_seller_payout(uuid, uuid, text, text)
  to service_role;

-- No browser role can mutate finance ledgers or payout state directly.
revoke insert, update, delete, truncate, references, trigger
  on public.seller_order_status_events,
     public.platform_finance_settings,
     public.seller_financial_ledger,
     public.seller_payout_requests
  from anon, authenticated, service_role;
