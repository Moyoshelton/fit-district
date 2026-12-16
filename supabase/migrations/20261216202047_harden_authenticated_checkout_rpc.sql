-- Harden the checkout SECURITY DEFINER RPC against missing caller identity.
-- Browser callers must have a valid authenticated user; trusted service-role
-- operations remain available for internal server-side workflows.

create or replace function public.create_order_from_cart(
  p_user_id uuid,
  p_shipping_address jsonb,
  p_delivery_cents integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cart_id uuid;
  v_cart_currency text;
  v_existing_session public.checkout_sessions%rowtype;
  v_existing_order public.orders%rowtype;
  v_checkout_session_id uuid := gen_random_uuid();
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_item record;
  v_store record;
  v_seller_order_id uuid;
  v_subtotal bigint := 0;
  v_total bigint;
  v_item_total bigint;
  v_cart_item_count integer := 0;
  v_processed_items integer := 0;
  v_now timestamptz := now();
  v_authenticated_user_id uuid := (select auth.uid());
begin
  if v_authenticated_user_id is null
     and coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if v_authenticated_user_id is not null and v_authenticated_user_id <> p_user_id then
    raise exception 'You may only check out your own cart.' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'A customer is required.' using errcode = '22023';
  end if;

  if p_idempotency_key is null
     or length(p_idempotency_key) < 16
     or length(p_idempotency_key) > 128
     or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'A valid idempotency key is required.' using errcode = '22023';
  end if;

  if p_delivery_cents is null or p_delivery_cents < 0 then
    raise exception 'Delivery fee is invalid.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_shipping_address) <> 'object'
     or coalesce(length(trim(p_shipping_address->>'full_name')), 0) < 2
     or coalesce(length(trim(p_shipping_address->>'phone')), 0) < 7
     or coalesce(length(trim(p_shipping_address->>'address_line1')), 0) < 4
     or coalesce(length(trim(p_shipping_address->>'city')), 0) < 2
     or coalesce(length(trim(p_shipping_address->>'country')), 0) < 2 then
    raise exception 'Shipping address is incomplete.' using errcode = '22023';
  end if;

  select c.id, c.currency
    into v_cart_id, v_cart_currency
    from public.carts c
   where c.user_id = p_user_id
   order by c.updated_at desc, c.created_at desc
   limit 1
   for update;

  if v_cart_id is null then
    raise exception 'Your shopping bag is empty.' using errcode = 'P0002';
  end if;

  if v_cart_currency <> 'USD' then
    raise exception 'Only USD checkout is currently supported.' using errcode = '22023';
  end if;

  select *
    into v_existing_session
    from public.checkout_sessions
   where user_id = p_user_id
     and idempotency_key = p_idempotency_key
   for update;

  if found then
    select *
      into v_existing_order
      from public.orders
     where checkout_session_id = v_existing_session.id;

    if found then
      return jsonb_build_object(
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'checkout_session_id', v_existing_session.id,
        'currency', v_existing_order.currency,
        'subtotal_cents', v_existing_order.subtotal_cents,
        'delivery_cents', v_existing_order.delivery_cents,
        'total_cents', v_existing_order.total_cents,
        'replayed', true
      );
    end if;

    raise exception 'Checkout request is already being processed.' using errcode = '40001';
  end if;

  select count(*)::integer
    into v_cart_item_count
    from public.cart_items ci
   where ci.cart_id = v_cart_id;

  if v_cart_item_count = 0 then
    raise exception 'Your shopping bag is empty.' using errcode = 'P0002';
  end if;

  -- Lock inventory rows in stable variant order and reserve stock atomically.
  for v_item in
    select
      ci.variant_id,
      ci.product_id,
      ci.quantity,
      p.store_id,
      p.name as product_name,
      coalesce(v.sku, p.sku) as sku,
      v.size,
      v.colour,
      coalesce(v.price_cents, p.price_cents) as unit_price_cents,
      i.quantity_on_hand,
      i.quantity_reserved
    from public.cart_items ci
    join public.products p
      on p.id = ci.product_id
     and p.status = 'published'
    join public.seller_stores s
      on s.id = p.store_id
     and s.status = 'approved'
    join public.product_variants v
      on v.id = ci.variant_id
     and v.product_id = p.id
     and v.is_active = true
    join public.inventory i
      on i.variant_id = v.id
    where ci.cart_id = v_cart_id
    order by ci.variant_id
    for update of i, p, v, s
  loop
    v_processed_items := v_processed_items + 1;

    if v_item.quantity < 1 or v_item.quantity > 25 then
      raise exception 'A cart item quantity is invalid.' using errcode = '22023';
    end if;

    if v_item.unit_price_cents is null or v_item.unit_price_cents <= 0 then
      raise exception 'A product has an invalid price.' using errcode = '22023';
    end if;

    if v_item.quantity_on_hand - v_item.quantity_reserved < v_item.quantity then
      raise exception 'Insufficient stock for product: %', v_item.product_name using errcode = 'P0001';
    end if;

    v_item_total := v_item.unit_price_cents::bigint * v_item.quantity::bigint;
    v_subtotal := v_subtotal + v_item_total;

    update public.inventory
       set quantity_reserved = quantity_reserved + v_item.quantity,
           updated_at = v_now
     where variant_id = v_item.variant_id;
  end loop;

  if v_processed_items <> v_cart_item_count then
    raise exception 'One or more items are no longer available for purchase.' using errcode = 'P0001';
  end if;

  if v_subtotal <= 0 or v_subtotal > 2147483647 then
    raise exception 'Order subtotal is outside the supported range.' using errcode = '22003';
  end if;

  v_total := v_subtotal + p_delivery_cents::bigint;
  if v_total > 2147483647 then
    raise exception 'Order total is outside the supported range.' using errcode = '22003';
  end if;

  v_order_number := 'FD-' || to_char(v_now at time zone 'UTC', 'YYYYMMDD')
    || '-' || upper(substr(replace(v_order_id::text, '-', ''), 1, 8));

  insert into public.checkout_sessions (
    id, user_id, status, currency, subtotal_cents, delivery_cents,
    discount_cents, total_cents, idempotency_key, expires_at, created_at, updated_at
  ) values (
    v_checkout_session_id, p_user_id, 'pending', 'USD',
    v_subtotal::integer, p_delivery_cents, 0, v_total::integer,
    p_idempotency_key, v_now + interval '30 minutes', v_now, v_now
  );

  insert into public.orders (
    id, order_number, user_id, checkout_session_id, status, currency,
    subtotal_cents, delivery_cents, discount_cents, total_cents,
    shipping_address, placed_at, created_at, updated_at
  ) values (
    v_order_id, v_order_number, p_user_id, v_checkout_session_id, 'pending', 'USD',
    v_subtotal::integer, p_delivery_cents, 0, v_total::integer,
    p_shipping_address, v_now, v_now, v_now
  );

  -- Persist immutable product/price snapshots for the customer order.
  for v_item in
    select
      ci.variant_id,
      ci.product_id,
      ci.quantity,
      p.store_id,
      p.name as product_name,
      coalesce(v.sku, p.sku) as sku,
      v.size,
      v.colour,
      coalesce(v.price_cents, p.price_cents) as unit_price_cents
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    join public.product_variants v on v.id = ci.variant_id and v.product_id = p.id
    where ci.cart_id = v_cart_id
    order by ci.variant_id
  loop
    insert into public.order_items (
      order_id, product_id, variant_id, store_id, product_name, sku,
      selected_size, selected_colour, unit_price_cents, quantity, line_total_cents
    ) values (
      v_order_id, v_item.product_id, v_item.variant_id, v_item.store_id,
      v_item.product_name, v_item.sku, v_item.size, v_item.colour,
      v_item.unit_price_cents, v_item.quantity,
      (v_item.unit_price_cents::bigint * v_item.quantity::bigint)::integer
    );

    insert into public.inventory_movements (
      variant_id, movement_type, quantity_change, reference, notes, created_by
    ) values (
      v_item.variant_id, 'stock_reserved', -v_item.quantity,
      v_order_number, 'Stock reserved for pending customer payment.', p_user_id
    );
  end loop;

  -- Split the marketplace order into one fulfilment order per seller.
  for v_store in
    select oi.store_id, sum(oi.line_total_cents)::integer as seller_subtotal
      from public.order_items oi
     where oi.order_id = v_order_id
     group by oi.store_id
     order by oi.store_id
  loop
    insert into public.seller_orders (
      order_id, store_id, seller_order_number, status, subtotal_cents
    ) values (
      v_order_id, v_store.store_id,
      'FD-SO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
      'pending', v_store.seller_subtotal
    )
    returning id into v_seller_order_id;

    insert into public.seller_order_items (seller_order_id, order_item_id)
    select v_seller_order_id, oi.id
      from public.order_items oi
     where oi.order_id = v_order_id
       and oi.store_id = v_store.store_id;
  end loop;

  delete from public.cart_items where cart_id = v_cart_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'checkout_session_id', v_checkout_session_id,
    'currency', 'USD',
    'subtotal_cents', v_subtotal,
    'delivery_cents', p_delivery_cents,
    'total_cents', v_total,
    'replayed', false
  );
end;
$$;


revoke all on function public.create_order_from_cart(uuid, jsonb, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.create_order_from_cart(uuid, jsonb, integer, text)
  to authenticated, service_role;
