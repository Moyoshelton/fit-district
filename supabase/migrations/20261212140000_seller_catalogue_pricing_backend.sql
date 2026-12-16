-- Seller catalogue pricing, ownership guardrails and checkout enforcement.
-- Safe to review in source control. This migration must be tested on a development
-- database before it is applied to production.

alter table public.products
  add column pricing_mode text not null default 'fixed',
  add column currency text not null default 'USD',
  add column rejection_reason text;

alter table public.products
  alter column price_cents drop not null;

alter table public.products
  drop constraint if exists products_status_check;

alter table public.products
  add constraint products_status_check
  check (status in ('draft', 'pending', 'published', 'rejected', 'archived')) not valid;

alter table public.products
  add constraint products_pricing_mode_check
  check (pricing_mode in ('fixed', 'on_request')) not valid;

alter table public.products
  add constraint products_currency_check
  check (currency in ('USD', 'BWP')) not valid;

alter table public.products
  add constraint products_price_by_mode_check
  check (
    (pricing_mode = 'fixed' and price_cents is not null and price_cents > 0)
    or (pricing_mode = 'on_request' and price_cents is null)
  ) not valid;

alter table public.product_variants
  drop constraint if exists product_variants_price_cents_check;

alter table public.product_variants
  add constraint product_variants_price_cents_positive_check
  check (price_cents is null or price_cents > 0) not valid;

alter table public.inventory
  add constraint inventory_reserved_within_stock_check
  check (quantity_reserved >= 0 and quantity_reserved <= quantity_on_hand) not valid;

create index if not exists products_catalogue_currency_mode_status_idx
  on public.products (currency, pricing_mode, status, store_id);

create unique index if not exists product_images_one_primary_per_product_idx
  on public.product_images (product_id) where is_primary = true;

-- Serialize image inserts per product so concurrent uploads cannot exceed the
-- ten-image catalogue limit enforced by the seller API.
create or replace function public.guard_product_image_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $guard_image_limit$
declare
  v_image_count integer;
  v_existing_image_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.product_id is not distinct from old.product_id then
      return new;
    end if;
    v_existing_image_id := old.id;
  end if;

  perform 1
    from public.products p
   where p.id = new.product_id
   for update;

  if not found then
    raise exception 'Product not found for image upload.' using errcode = 'P0002';
  end if;

  select pg_catalog.count(*)::integer
    into v_image_count
    from public.product_images pi
   where pi.product_id = new.product_id
     and (v_existing_image_id is null or pi.id <> v_existing_image_id);

  if v_image_count >= 10 then
    raise exception 'A product can have at most 10 images.' using errcode = '23514';
  end if;

  return new;
end;
$guard_image_limit$;

revoke all on function public.guard_product_image_limit() from public, anon, authenticated, service_role;

drop trigger if exists guard_product_image_limit on public.product_images;
create trigger guard_product_image_limit
before insert or update on public.product_images
for each row execute function public.guard_product_image_limit();

-- Sellers may only create drafts. Product approval/rejection remains a platform action.
drop policy if exists "Store members insert products" on public.products;
create policy "Store members insert products"
on public.products
for insert
to authenticated
with check (
  status = 'draft'
  and exists (
    select 1
    from public.seller_members sm
    join public.seller_stores ss on ss.id = sm.store_id
    where sm.store_id = products.store_id
      and sm.user_id = (select auth.uid())
      and ss.status = 'approved'
  )
);

drop policy if exists "Store members update products" on public.products;
create policy "Store members update products"
on public.products
for update
to authenticated
using (
  exists (
    select 1
    from public.seller_members sm
    join public.seller_stores ss on ss.id = sm.store_id
    where sm.store_id = products.store_id
      and sm.user_id = (select auth.uid())
      and ss.status = 'approved'
  )
)
with check (
  exists (
    select 1
    from public.seller_members sm
    join public.seller_stores ss on ss.id = sm.store_id
    where sm.store_id = products.store_id
      and sm.user_id = (select auth.uid())
      and ss.status = 'approved'
  )
);

create or replace function public.guard_seller_product_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_content_changed boolean;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if new.store_id is distinct from old.store_id then
    raise exception 'A product cannot be moved to another store.' using errcode = '42501';
  end if;

  if new.is_featured is distinct from old.is_featured then
    raise exception 'Only platform administrators can feature products.' using errcode = '42501';
  end if;

  if new.rejection_reason is distinct from old.rejection_reason
     and not (
       old.status = 'rejected'
       and new.status = 'pending'
       and new.rejection_reason is null
     ) then
    raise exception 'Only platform administrators can change moderation feedback.' using errcode = '42501';
  end if;

  if new.status is distinct from old.status
     and not (old.status in ('draft', 'rejected') and new.status = 'pending') then
    raise exception 'Sellers may only submit drafts or rejected products for review.' using errcode = '42501';
  end if;

  v_content_changed :=
    row(
      new.category_id, new.name, new.slug, new.description, new.brand_name,
      new.sku, new.price_cents, new.compare_at_price_cents,
      new.pricing_mode, new.currency
    ) is distinct from row(
      old.category_id, old.name, old.slug, old.description, old.brand_name,
      old.sku, old.price_cents, old.compare_at_price_cents,
      old.pricing_mode, old.currency
    );

  if v_content_changed and old.status = 'published' then
    new.status := 'pending';
  elsif v_content_changed and old.status = 'pending' then
    new.status := 'draft';
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists guard_seller_product_moderation on public.products;
create trigger guard_seller_product_moderation
before update on public.products
for each row execute function public.guard_seller_product_moderation();

create or replace function public.guard_seller_inventory_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and new.quantity_reserved is distinct from old.quantity_reserved then
    raise exception 'Reserved stock is managed by checkout, not seller catalogue edits.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_seller_inventory_update on public.inventory;
create trigger guard_seller_inventory_update
before update on public.inventory
for each row execute function public.guard_seller_inventory_update();

-- This function uses SECURITY DEFINER only to write the protected inventory
-- ledger. It never accepts a seller/user ID and explicitly checks auth.uid(),
-- approved store membership, product ownership, category state and variant ownership.
create or replace function public.save_seller_product(
  p_store_id uuid,
  p_product_id uuid,
  p_product jsonb,
  p_variants jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $seller_product$
declare
  v_user_id uuid := (select auth.uid());
  v_store_name text;
  v_name text;
  v_description text;
  v_category_id uuid;
  v_pricing_mode text;
  v_currency text;
  v_price_cents integer;
  v_compare_at_price_cents integer;
  v_slug text;
  v_product_id uuid;
  v_variant jsonb;
  v_variant_id uuid;
  v_variant_price_cents integer;
  v_stock integer;
  v_size text;
  v_colour text;
  v_kept_variant_ids uuid[] := array[]::uuid[];
  v_inventory_id uuid;
  v_previous_stock integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_store_id is null or p_product is null or p_variants is null
     or pg_catalog.jsonb_typeof(p_product) <> 'object'
     or pg_catalog.jsonb_typeof(p_variants) <> 'array'
     or pg_catalog.jsonb_array_length(p_variants) < 1
     or pg_catalog.jsonb_array_length(p_variants) > 50 then
    raise exception 'Product details and between 1 and 50 variants are required.' using errcode = '22023';
  end if;

  select ss.name
    into v_store_name
    from public.seller_stores ss
    join public.seller_members sm on sm.store_id = ss.id
   where ss.id = p_store_id
     and ss.status = 'approved'
     and sm.user_id = v_user_id;

  if not found then
    raise exception 'You do not have access to this approved store.' using errcode = '42501';
  end if;

  v_name := pg_catalog.btrim(coalesce(p_product->>'name', ''));
  v_description := nullif(pg_catalog.btrim(coalesce(p_product->>'description', '')), '');
  v_category_id := nullif(p_product->>'category_id', '')::uuid;
  v_pricing_mode := coalesce(p_product->>'pricing_mode', '');
  v_currency := coalesce(p_product->>'currency', '');
  v_price_cents := nullif(p_product->>'price_cents', '')::integer;
  v_compare_at_price_cents := nullif(p_product->>'compare_at_price_cents', '')::integer;

  if pg_catalog.length(v_name) < 2 or pg_catalog.length(v_name) > 120 then
    raise exception 'Product name must contain between 2 and 120 characters.' using errcode = '22023';
  end if;
  if v_description is not null and pg_catalog.length(v_description) > 5000 then
    raise exception 'Product description is too long.' using errcode = '22023';
  end if;
  if v_pricing_mode not in ('fixed', 'on_request') then
    raise exception 'Pricing mode must be fixed or on_request.' using errcode = '22023';
  end if;
  if v_currency not in ('USD', 'BWP') then
    raise exception 'Currency must be USD or BWP.' using errcode = '22023';
  end if;
  if v_pricing_mode = 'fixed' and (v_price_cents is null or v_price_cents <= 0) then
    raise exception 'Fixed-price products require a positive price.' using errcode = '22023';
  end if;
  if v_pricing_mode = 'on_request' and (v_price_cents is not null or v_compare_at_price_cents is not null) then
    raise exception 'Price-on-request products cannot contain a public price.' using errcode = '22023';
  end if;
  if v_compare_at_price_cents is not null
     and (v_pricing_mode <> 'fixed' or v_compare_at_price_cents <= v_price_cents) then
    raise exception 'Compare-at price must be greater than the fixed price.' using errcode = '22023';
  end if;
  if v_category_id is not null and not exists (
    select 1 from public.categories c where c.id = v_category_id and c.is_active = true
  ) then
    raise exception 'The selected category is unavailable.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from (
      select
        pg_catalog.lower(pg_catalog.btrim(entry->>'size')) as size_key,
        pg_catalog.lower(pg_catalog.btrim(entry->>'colour')) as colour_key
      from pg_catalog.jsonb_array_elements(p_variants) as e(entry)
    ) duplicates
    group by size_key, colour_key
    having pg_catalog.count(*) > 1
  ) then
    raise exception 'Variant size and colour combinations must be unique.' using errcode = '22023';
  end if;

  v_slug := pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.lower(v_name), '[^a-z0-9]+', '-', 'g'), '-');
  if v_slug = '' then
    raise exception 'Product name must contain letters or numbers.' using errcode = '22023';
  end if;

  if p_product_id is null then
    insert into public.products (
      store_id, category_id, name, slug, description, brand_name,
      price_cents, compare_at_price_cents, pricing_mode, currency, status
    ) values (
      p_store_id, v_category_id, v_name, v_slug, v_description, v_store_name,
      v_price_cents, v_compare_at_price_cents, v_pricing_mode, v_currency, 'draft'
    )
    returning id into v_product_id;
  else
    update public.products
       set category_id = v_category_id,
           name = v_name,
           slug = v_slug,
           description = v_description,
           brand_name = v_store_name,
           price_cents = v_price_cents,
           compare_at_price_cents = v_compare_at_price_cents,
           pricing_mode = v_pricing_mode,
           currency = v_currency
     where id = p_product_id
       and store_id = p_store_id
       and status <> 'archived'
    returning id into v_product_id;

    if not found then
      raise exception 'Product not found in this store.' using errcode = 'P0002';
    end if;
  end if;

  for v_variant in
    select value from pg_catalog.jsonb_array_elements(p_variants) as entries(value)
  loop
    v_size := pg_catalog.btrim(coalesce(v_variant->>'size', ''));
    v_colour := pg_catalog.btrim(coalesce(v_variant->>'colour', ''));
    v_variant_id := nullif(v_variant->>'id', '')::uuid;
    v_variant_price_cents := nullif(v_variant->>'price_cents', '')::integer;
    v_stock := nullif(v_variant->>'stock', '')::integer;

    if pg_catalog.length(v_size) < 1 or pg_catalog.length(v_size) > 40
       or pg_catalog.length(v_colour) < 1 or pg_catalog.length(v_colour) > 40 then
      raise exception 'Every variant needs a real size and colour.' using errcode = '22023';
    end if;
    if v_stock is null or v_stock < 0 or v_stock > 1000000 then
      raise exception 'Variant stock must be a whole number between 0 and 1000000.' using errcode = '22023';
    end if;
    if v_variant_price_cents is not null and v_variant_price_cents <= 0 then
      raise exception 'Variant price overrides must be positive.' using errcode = '22023';
    end if;
    if v_pricing_mode = 'on_request' and v_variant_price_cents is not null then
      raise exception 'Price-on-request variants cannot contain a price.' using errcode = '22023';
    end if;

    if v_variant_id is null then
      insert into public.product_variants (product_id, size, colour, price_cents, is_active)
      values (v_product_id, v_size, v_colour, v_variant_price_cents, true)
      returning id into v_variant_id;

      insert into public.inventory (variant_id, quantity_on_hand, quantity_reserved)
      values (v_variant_id, v_stock, 0)
      returning id into v_inventory_id;

      if v_stock > 0 then
        insert into public.inventory_movements (
          variant_id, movement_type, quantity_change, reference, notes, created_by
        ) values (
          v_variant_id, 'stock_received', v_stock,
          v_slug, 'Initial stock recorded when seller created the product variant.', v_user_id
        );
      end if;
    else
      update public.product_variants
         set size = v_size,
             colour = v_colour,
             price_cents = v_variant_price_cents,
             is_active = true
       where id = v_variant_id
         and product_id = v_product_id
      returning id into v_variant_id;

      if not found then
        raise exception 'A variant does not belong to this product.' using errcode = '42501';
      end if;

      select i.quantity_on_hand
        into v_previous_stock
        from public.inventory i
       where i.variant_id = v_variant_id
       for update;

      if not found then
        insert into public.inventory (variant_id, quantity_on_hand, quantity_reserved)
        values (v_variant_id, v_stock, 0)
        returning id into v_inventory_id;

        if v_stock > 0 then
          insert into public.inventory_movements (
            variant_id, movement_type, quantity_change, reference, notes, created_by
          ) values (
            v_variant_id, 'stock_received', v_stock,
            v_slug, 'Initial stock recorded when seller added inventory for this variant.', v_user_id
          );
        end if;
      else
        update public.inventory
           set quantity_on_hand = v_stock,
               updated_at = pg_catalog.now()
         where variant_id = v_variant_id
           and quantity_reserved <= v_stock
        returning id into v_inventory_id;

        if not found then
          raise exception 'Stock cannot be reduced below quantities already reserved.' using errcode = '22023';
        end if;

        if v_stock <> v_previous_stock then
          insert into public.inventory_movements (
            variant_id, movement_type, quantity_change, reference, notes, created_by
          ) values (
            v_variant_id, 'stock_adjustment', v_stock - v_previous_stock,
            v_slug, 'Seller updated on-hand stock through the catalogue editor.', v_user_id
          );
        end if;
      end if;
    end if;

    v_kept_variant_ids := pg_catalog.array_append(v_kept_variant_ids, v_variant_id);
  end loop;

  update public.product_variants
     set is_active = false
   where product_id = v_product_id
     and not (id = any(v_kept_variant_ids))
     and is_active = true;

  return v_product_id;
end;
$seller_product$;

revoke all on function public.save_seller_product(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_seller_product(uuid, uuid, jsonb, jsonb) to authenticated;

create or replace function public.submit_seller_product_for_review(p_product_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  update public.products p
     set status = 'pending',
         rejection_reason = null
   where p.id = p_product_id
     and p.status in ('draft', 'rejected')
     and exists (
       select 1
       from public.seller_members sm
       join public.seller_stores ss on ss.id = sm.store_id
       where sm.store_id = p.store_id
         and sm.user_id = (select auth.uid())
         and ss.status = 'approved'
     )
     and exists (
       select 1 from public.product_variants v
       where v.product_id = p.id and v.is_active = true
     )
  returning p.id into v_product_id;

  if not found then
    raise exception 'Product is not ready for review or is not owned by your store.' using errcode = 'P0001';
  end if;

  return v_product_id;
end;
$$;

revoke all on function public.submit_seller_product_for_review(uuid) from public, anon;
grant execute on function public.submit_seller_product_for_review(uuid) to authenticated;

-- Enforce the USD-only payment rail and reject on-request catalogue entries at
-- both cart-write time and order-item creation time (including pre-existing carts).
create or replace function public.guard_cart_item_purchasable()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_pricing_mode text;
  v_currency text;
  v_product_status text;
  v_store_status text;
  v_variant_active boolean;
  v_unit_price integer;
begin
  select p.pricing_mode, p.currency, p.status, s.status, v.is_active,
         coalesce(v.price_cents, p.price_cents)
    into v_pricing_mode, v_currency, v_product_status, v_store_status, v_variant_active, v_unit_price
    from public.products p
    join public.seller_stores s on s.id = p.store_id
    join public.product_variants v on v.product_id = p.id and v.id = new.variant_id
   where p.id = new.product_id;

  if not found or v_product_status <> 'published' or v_store_status <> 'approved'
     or v_variant_active is distinct from true then
    raise exception 'This product variant is not available.' using errcode = 'P0001';
  end if;
  if v_pricing_mode = 'on_request' then
    raise exception 'Price-on-request products cannot be added to the shopping bag.' using errcode = 'P0001';
  end if;
  if v_currency <> 'USD' then
    raise exception 'Only USD checkout is currently supported.' using errcode = 'P0001';
  end if;
  if v_unit_price is null or v_unit_price <= 0 then
    raise exception 'This product has no valid fixed price.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_cart_item_purchasable on public.cart_items;
create trigger guard_cart_item_purchasable
before insert or update on public.cart_items
for each row execute function public.guard_cart_item_purchasable();

create or replace function public.guard_order_item_purchasable()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_pricing_mode text;
  v_currency text;
  v_product_status text;
  v_store_status text;
  v_variant_active boolean;
  v_unit_price integer;
begin
  select p.pricing_mode, p.currency, p.status, s.status, v.is_active,
         coalesce(v.price_cents, p.price_cents)
    into v_pricing_mode, v_currency, v_product_status, v_store_status, v_variant_active, v_unit_price
    from public.products p
    join public.seller_stores s on s.id = p.store_id
    join public.product_variants v on v.product_id = p.id and v.id = new.variant_id
   where p.id = new.product_id;

  if not found or v_product_status <> 'published' or v_store_status <> 'approved'
     or v_variant_active is distinct from true then
    raise exception 'This product variant is not available for checkout.' using errcode = 'P0001';
  end if;
  if v_pricing_mode <> 'fixed' then
    raise exception 'Price-on-request products cannot be purchased.' using errcode = 'P0001';
  end if;
  if v_currency <> 'USD' then
    raise exception 'Only USD checkout is currently supported.' using errcode = 'P0001';
  end if;
  if v_unit_price is null or v_unit_price <= 0 or new.unit_price_cents <> v_unit_price then
    raise exception 'The product price or currency changed. Refresh your shopping bag.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_order_item_purchasable on public.order_items;
create trigger guard_order_item_purchasable
before insert or update on public.order_items
for each row execute function public.guard_order_item_purchasable();

-- Platform review is atomic with its audit record. Only the server's service-role
-- client may call this after verifying the signed-in admin session.
create or replace function public.review_seller_product(
  p_product_id uuid,
  p_admin_user_id uuid,
  p_decision text,
  p_rejection_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
  v_new_status text;
  v_reason text;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.platform_admins pa
    where pa.user_id = p_admin_user_id and pa.is_active = true
  ) then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;

  if p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject.' using errcode = '22023';
  end if;

  v_reason := nullif(pg_catalog.btrim(coalesce(p_rejection_reason, '')), '');
  if p_decision = 'reject' and (v_reason is null or pg_catalog.length(v_reason) > 1000) then
    raise exception 'A rejection reason of 1–1000 characters is required.' using errcode = '22023';
  end if;

  select * into v_product
    from public.products
   where id = p_product_id
   for update;

  if not found or v_product.status <> 'pending' then
    raise exception 'Only pending products can be reviewed.' using errcode = 'P0001';
  end if;

  v_new_status := case when p_decision = 'approve' then 'published' else 'rejected' end;

  if p_decision = 'approve' and not exists (
    select 1 from public.seller_stores ss
    where ss.id = v_product.store_id and ss.status = 'approved'
  ) then
    raise exception 'The seller store is not approved.' using errcode = 'P0001';
  end if;

  update public.products
     set status = v_new_status,
         rejection_reason = case when p_decision = 'reject' then v_reason else null end,
         updated_at = pg_catalog.now()
   where id = p_product_id;

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, old_values, new_values
  ) values (
    p_admin_user_id,
    case when p_decision = 'approve' then 'product_approved' else 'product_rejected' end,
    'product',
    p_product_id,
    pg_catalog.jsonb_build_object('status', v_product.status),
    pg_catalog.jsonb_build_object('status', v_new_status, 'rejection_reason', v_reason)
  );

  return pg_catalog.jsonb_build_object('product_id', p_product_id, 'status', v_new_status);
end;
$$;

revoke all on function public.review_seller_product(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_seller_product(uuid, uuid, text, text) to service_role;


-- Minimal Data API table privileges for the authenticated application routes.
-- RLS remains responsible for row-level ownership and seller-membership checks.
grant select on table
  public.product_variants,
  public.inventory
to anon, authenticated;

grant select, insert, update, delete on table
  public.carts,
  public.cart_items
to authenticated;

grant select on table
  public.orders,
  public.order_items
to authenticated;

-- Trusted server routes read and update payment state directly. Order creation
-- and payment finalisation remain restricted SECURITY DEFINER RPC operations.
grant select on table
  public.orders,
  public.checkout_sessions
to service_role;

grant select, insert, update on table
  public.payments
to service_role;

grant select, insert, update on table
  public.payment_events
to service_role;

-- Refund reconciliation and administrator audit endpoints use the service
-- client for narrowly scoped reads/writes outside the SECURITY DEFINER RPCs.
grant select, update on table
  public.refunds
to service_role;

grant select on table
  public.platform_admins
to service_role;

-- The admin review queue uses the trusted server client after verifying an
-- active platform_admins row. These are read-only catalogue permissions.
grant select on table
  public.products,
  public.seller_stores,
  public.categories,
  public.product_images,
  public.product_variants,
  public.inventory
to service_role;

grant insert on table
  public.admin_audit_logs
to service_role;

-- API roles must never be able to truncate, create triggers on, maintain, or
-- create foreign-key references to the marketplace's critical business tables.
revoke truncate, references, trigger, maintain on table
  public.cart_items,
  public.carts,
  public.inventory,
  public.inventory_movements,
  public.order_items,
  public.orders,
  public.payment_events,
  public.payments,
  public.product_variants,
  public.products,
  public.product_images,
  public.seller_stores,
  public.seller_members,
  public.categories,
  public.checkout_sessions,
  public.refunds,
  public.platform_admins,
  public.admin_audit_logs,
  public.seller_applications
from anon, authenticated, service_role;
