-- Transactional checkout and paid-order finalisation.
-- Functions are callable only by the trusted server using the Supabase service role.
-- No production schema is changed until this migration is explicitly applied.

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
begin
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

revoke all on function public.create_order_from_cart(uuid, jsonb, integer, text) from public, anon, authenticated;
grant execute on function public.create_order_from_cart(uuid, jsonb, integer, text) to service_role;


create or replace function public.finalize_paid_ecocash_order(
  p_payment_id uuid,
  p_order_id uuid,
  p_provider_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_item record;
  v_now timestamptz := now();
begin
  select * into v_payment
    from public.payments
   where id = p_payment_id
   for update;

  if not found or v_payment.order_id <> p_order_id or v_payment.provider <> 'ecocash_eip' then
    raise exception 'Payment does not match this EcoCash order.' using errcode = '22023';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;

  if v_payment.amount_cents <> v_order.total_cents
     or v_payment.currency <> v_order.currency then
    raise exception 'Payment amount does not match the order.' using errcode = '22000';
  end if;

  if v_payment.status = 'succeeded' and v_order.status = 'confirmed' then
    return jsonb_build_object('status', 'succeeded', 'order_id', p_order_id, 'replayed', true);
  end if;

  if v_order.status <> 'pending' then
    raise exception 'Order is not in a payable state.' using errcode = '55000';
  end if;

  if v_payment.status not in ('pending', 'processing', 'succeeded') then
    raise exception 'Payment is not eligible for successful finalisation.' using errcode = '55000';
  end if;

  if p_provider_reference is null or length(trim(p_provider_reference)) = 0 then
    raise exception 'A provider transaction reference is required.' using errcode = '22023';
  end if;

  -- Convert each reservation into a completed sale. Lock rows in stable order.
  for v_item in
    select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
     where oi.order_id = p_order_id
       and oi.variant_id is not null
     group by oi.variant_id
     order by oi.variant_id
  loop
    perform 1
      from public.inventory i
     where i.variant_id = v_item.variant_id
     for update;

    update public.inventory
       set quantity_on_hand = quantity_on_hand - v_item.quantity,
           quantity_reserved = quantity_reserved - v_item.quantity,
           updated_at = v_now
     where variant_id = v_item.variant_id
       and quantity_on_hand >= v_item.quantity
       and quantity_reserved >= v_item.quantity;

    if not found then
      raise exception 'Reserved inventory is inconsistent for variant %.', v_item.variant_id using errcode = '55000';
    end if;

    insert into public.inventory_movements (
      variant_id, movement_type, quantity_change, reference, notes
    ) values (
      v_item.variant_id, 'sale', -v_item.quantity,
      v_order.order_number, 'Reserved stock converted to a completed sale.'
    );
  end loop;

  update public.payments
     set status = 'succeeded',
         provider_reference = p_provider_reference,
         paid_at = coalesce(paid_at, v_now),
         updated_at = v_now
   where id = p_payment_id;

  update public.orders
     set status = 'confirmed', updated_at = v_now
   where id = p_order_id and status = 'pending';

  if v_order.checkout_session_id is not null then
    update public.checkout_sessions
       set status = 'completed', updated_at = v_now
     where id = v_order.checkout_session_id;
  end if;

  insert into public.payment_events (
    payment_id, provider_event_id, event_type, payload, processed_at
  ) values (
    p_payment_id,
    'eip:paid:' || p_payment_id::text || ':' || p_provider_reference,
    'payment_succeeded',
    jsonb_build_object('provider_reference', p_provider_reference, 'order_id', p_order_id),
    v_now
  )
  on conflict (provider_event_id) do nothing;

  return jsonb_build_object('status', 'succeeded', 'order_id', p_order_id, 'replayed', false);
end;
$$;

revoke all on function public.finalize_paid_ecocash_order(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.finalize_paid_ecocash_order(uuid, uuid, text) to service_role;


create or replace function public.release_expired_checkout_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session record;
  v_item record;
  v_released integer := 0;
begin
  for v_session in
    select cs.id as checkout_session_id, o.id as order_id, o.order_number
      from public.checkout_sessions cs
      join public.orders o on o.checkout_session_id = cs.id
     where cs.status = 'pending'
       and cs.expires_at is not null
       and cs.expires_at < now()
       and o.status = 'pending'
       and not exists (
         select 1
           from public.payments p
          where p.order_id = o.id
            and p.status in ('pending', 'processing')
       )
     order by cs.expires_at
     for update of cs, o skip locked
  loop
    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
        from public.order_items oi
       where oi.order_id = v_session.order_id
         and oi.variant_id is not null
       group by oi.variant_id
       order by oi.variant_id
    loop
      perform 1 from public.inventory i where i.variant_id = v_item.variant_id for update;

      update public.inventory
         set quantity_reserved = quantity_reserved - v_item.quantity,
             updated_at = now()
       where variant_id = v_item.variant_id
         and quantity_reserved >= v_item.quantity;

      if not found then
        raise exception 'Reserved inventory is inconsistent for variant %.', v_item.variant_id using errcode = '55000';
      end if;

      insert into public.inventory_movements (
        variant_id, movement_type, quantity_change, reference, notes
      ) values (
        v_item.variant_id, 'reservation_released', v_item.quantity,
        v_session.order_number, 'Expired unpaid checkout reservation released.'
      );
    end loop;

    update public.orders set status = 'cancelled', updated_at = now()
     where id = v_session.order_id and status = 'pending';

    update public.seller_orders set status = 'cancelled', updated_at = now()
     where order_id = v_session.order_id and status = 'pending';

    update public.checkout_sessions set status = 'expired', updated_at = now()
     where id = v_session.checkout_session_id;

    v_released := v_released + 1;
  end loop;

  return v_released;
end;
$$;

revoke all on function public.release_expired_checkout_reservations() from public, anon, authenticated;
grant execute on function public.release_expired_checkout_reservations() to service_role;


-- Supporting indexes for the payment reconciliation and order lookup paths.
create index if not exists payments_provider_status_created_at_idx
  on public.payments (provider, status, created_at);
create index if not exists payment_events_payment_event_created_at_idx
  on public.payment_events (payment_id, event_type, created_at);
create index if not exists orders_checkout_session_id_idx
  on public.orders (checkout_session_id);


create or replace function public.finalize_ecocash_refund(
  p_refund_id uuid,
  p_provider_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refunds%rowtype;
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_refunded_total bigint;
  v_reserved_total bigint;
  v_now timestamptz := now();
begin
  select * into v_refund
    from public.refunds
   where id = p_refund_id
   for update;

  if not found then
    raise exception 'Refund request not found.' using errcode = 'P0002';
  end if;

  if v_refund.status = 'processed' then
    return jsonb_build_object('status', 'processed', 'refund_id', p_refund_id, 'replayed', true);
  end if;

  if v_refund.status not in ('pending', 'approved') then
    raise exception 'Refund is not eligible for processing.' using errcode = '55000';
  end if;

  select * into v_payment
    from public.payments
   where id = v_refund.payment_id
   for update;

  if not found or v_payment.provider <> 'ecocash_eip' then
    raise exception 'Refund payment is invalid.' using errcode = '22023';
  end if;

  select * into v_order
    from public.orders
   where id = v_payment.order_id
   for update;

  if not found then
    raise exception 'Refund order not found.' using errcode = 'P0002';
  end if;

  select coalesce(sum(r.amount_cents), 0)
    into v_reserved_total
    from public.refunds r
   where r.payment_id = v_payment.id
     and r.id <> p_refund_id
     and r.status in ('pending', 'approved', 'processed');

  if v_reserved_total + v_refund.amount_cents > v_payment.amount_cents then
    raise exception 'Refunds exceed the original payment amount.' using errcode = '22000';
  end if;

  if p_provider_reference is null or length(trim(p_provider_reference)) = 0 then
    raise exception 'EcoCash refund reference is required.' using errcode = '22023';
  end if;

  update public.refunds
     set status = 'processed',
         provider_reference = p_provider_reference,
         processed_at = v_now
   where id = p_refund_id;

  select coalesce(sum(r.amount_cents), 0)
    into v_refunded_total
    from public.refunds r
   where r.payment_id = v_payment.id
     and r.status = 'processed';

  update public.payments
     set status = case
       when v_refunded_total >= v_payment.amount_cents then 'refunded'
       else 'partially_refunded'
     end,
     updated_at = v_now
   where id = v_payment.id;

  update public.orders
     set status = case
       when v_refunded_total >= v_payment.amount_cents then 'refunded'
       else 'partially_refunded'
     end,
     updated_at = v_now
   where id = v_order.id
     and status in ('confirmed', 'processing', 'shipped', 'delivered', 'partially_refunded');

  insert into public.payment_events (
    payment_id, provider_event_id, event_type, payload, processed_at
  ) values (
    v_payment.id,
    'eip:refund-processed:' || p_refund_id::text,
    'refund_processed',
    jsonb_build_object(
      'refund_id', p_refund_id,
      'refund_reference', p_provider_reference,
      'amount_cents', v_refund.amount_cents
    ),
    v_now
  )
  on conflict (provider_event_id) do nothing;

  return jsonb_build_object(
    'status', 'processed',
    'refund_id', p_refund_id,
    'payment_status', case
      when v_refunded_total >= v_payment.amount_cents then 'refunded'
      else 'partially_refunded'
    end,
    'replayed', false
  );
end;
$$;

revoke all on function public.finalize_ecocash_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.finalize_ecocash_refund(uuid, text) to service_role;


drop function if exists public.create_ecocash_refund_request(uuid, integer, text, uuid);

create or replace function public.create_ecocash_refund_request(
  p_payment_id uuid,
  p_amount_cents integer,
  p_reason text,
  p_admin_user_id uuid,
  p_end_user_id text,
  p_client_correlator text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund_id uuid := gen_random_uuid();
  v_reference_code text;
  v_reserved_total bigint;
begin
  if p_amount_cents is null or p_amount_cents <= 0
     or p_reason is null or length(trim(p_reason)) < 5
     or length(trim(p_reason)) > 500
     or p_end_user_id is null or p_end_user_id !~ '^[0-9]{9}$'
     or p_client_correlator is null or length(p_client_correlator) < 8
     or length(p_client_correlator) > 64 then
    raise exception 'Refund request details are invalid.' using errcode = '22023';
  end if;

  if not exists (
    select 1
      from public.platform_admins pa
     where pa.user_id = p_admin_user_id
       and pa.is_active = true
  ) then
    raise exception 'Active platform administrator required.' using errcode = '42501';
  end if;

  select * into v_payment
    from public.payments
   where id = p_payment_id
   for update;

  if not found
     or v_payment.provider <> 'ecocash_eip'
     or v_payment.currency <> 'USD'
     or v_payment.status not in ('succeeded', 'partially_refunded')
     or v_payment.provider_reference is null then
    raise exception 'Payment is not eligible for an EcoCash refund.' using errcode = '55000';
  end if;

  if exists (
    select 1
      from public.refunds r
     where r.payment_id = p_payment_id
       and r.status in ('pending', 'approved')
  ) then
    raise exception 'A refund is already awaiting confirmation.' using errcode = '40001';
  end if;

  select coalesce(sum(r.amount_cents), 0)
    into v_reserved_total
    from public.refunds r
   where r.payment_id = p_payment_id
     and r.status in ('pending', 'approved', 'processed');

  if v_reserved_total + p_amount_cents > v_payment.amount_cents then
    raise exception 'Refund exceeds the remaining refundable amount.' using errcode = '22000';
  end if;

  v_reference_code := 'FD-REF-' || upper(substr(replace(v_refund_id::text, '-', ''), 1, 8));

  insert into public.refunds (
    id, payment_id, amount_cents, reason, status
  ) values (
    v_refund_id, p_payment_id, p_amount_cents, trim(p_reason), 'pending'
  );

  insert into public.payment_events (
    payment_id, provider_event_id, event_type, payload
  ) values (
    p_payment_id,
    'eip:refund-requested:' || v_refund_id::text,
    'refund_requested',
    jsonb_build_object(
      'refundId', v_refund_id,
      'clientCorrelator', p_client_correlator,
      'endUserId', p_end_user_id,
      'originalEcoCashReference', v_payment.provider_reference,
      'referenceCode', v_reference_code
    )
  );

  insert into public.admin_audit_logs (
    admin_user_id, action, entity_type, entity_id, new_values
  ) values (
    p_admin_user_id,
    'ecocash_refund_requested',
    'refund',
    v_refund_id,
    jsonb_build_object(
      'payment_id', p_payment_id,
      'amount_cents', p_amount_cents,
      'reason', trim(p_reason)
    )
  );

  return jsonb_build_object(
    'refund_id', v_refund_id,
    'reference_code', v_reference_code,
    'status', 'pending'
  );
end;
$$;
revoke all on function public.create_ecocash_refund_request(uuid, integer, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_ecocash_refund_request(uuid, integer, text, uuid, text, text) to service_role;
