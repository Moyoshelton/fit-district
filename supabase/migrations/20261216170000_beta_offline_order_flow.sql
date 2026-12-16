-- Beta order flow: customers can place orders without an online payment gateway.
-- Inventory is reserved at checkout, released if the seller declines a pending order,
-- and converted to a sale when the seller marks delivery complete.

alter table public.orders
  add column if not exists payment_method text not null default 'offline_beta';

alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('offline_beta', 'ecocash_eip')) not valid;

update public.orders o
   set payment_method = 'ecocash_eip'
 where exists (
   select 1 from public.payments p
   where p.order_id = o.id and p.status = 'succeeded'
 );

alter table public.seller_order_status_events
  drop constraint if exists seller_order_status_events_transition_check;

alter table public.seller_order_status_events
  add constraint seller_order_status_events_transition_check
  check (to_status in ('processing', 'shipped', 'delivered', 'cancelled')) not valid;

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
  v_payment_method text;
  v_item record;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_next_status is null or p_next_status not in ('processing', 'shipped', 'delivered', 'cancelled') then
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

  select o.payment_method into v_payment_method
  from public.orders o where o.id = v_order.order_id;

  if not (
    (v_order.status = 'pending' and p_next_status in ('processing', 'cancelled'))
    or (v_order.status = 'processing' and p_next_status = 'shipped')
    or (v_order.status = 'shipped' and p_next_status = 'delivered')
  ) then
    raise exception 'Invalid fulfilment transition from % to %.', v_order.status, p_next_status
      using errcode = '55000';
  end if;

  if p_next_status = 'processing'
     and v_payment_method <> 'offline_beta'
     and not exists (
       select 1 from public.payments p
       where p.order_id = v_order.order_id and p.status = 'succeeded'
     ) then
    raise exception 'A successful payment is required before fulfilment can begin.' using errcode = '55000';
  end if;

  if p_next_status in ('delivered', 'cancelled') then
    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.seller_order_items soi
      join public.order_items oi on oi.id = soi.order_item_id
      where soi.seller_order_id = p_seller_order_id
        and oi.variant_id is not null
      group by oi.variant_id
      order by oi.variant_id
    loop
      perform 1 from public.inventory i where i.variant_id = v_item.variant_id for update;

      if p_next_status = 'delivered' then
        update public.inventory
           set quantity_on_hand = quantity_on_hand - v_item.quantity,
               quantity_reserved = quantity_reserved - v_item.quantity,
               updated_at = pg_catalog.now()
         where variant_id = v_item.variant_id
           and quantity_on_hand >= v_item.quantity
           and quantity_reserved >= v_item.quantity;
        if not found then
          raise exception 'Reserved inventory is inconsistent for variant %.', v_item.variant_id using errcode = '55000';
        end if;

        insert into public.inventory_movements (
          variant_id, movement_type, quantity_change, reference, notes, created_by
        ) values (
          v_item.variant_id, 'sale', -v_item.quantity,
          v_order.seller_order_number, 'Inventory sold when seller marked the order delivered.', v_user_id
        );
      else
        update public.inventory
           set quantity_reserved = quantity_reserved - v_item.quantity,
               updated_at = pg_catalog.now()
         where variant_id = v_item.variant_id
           and quantity_reserved >= v_item.quantity;
        if not found then
          raise exception 'Reserved inventory is inconsistent for variant %.', v_item.variant_id using errcode = '55000';
        end if;

        insert into public.inventory_movements (
          variant_id, movement_type, quantity_change, reference, notes, created_by
        ) values (
          v_item.variant_id, 'reservation_released', v_item.quantity,
          v_order.seller_order_number, 'Reservation released after seller cancelled the pending beta order.', v_user_id
        );
      end if;
    end loop;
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
       and status in ('pending', 'confirmed', 'processing', 'shipped');
  elsif p_next_status = 'cancelled' and not exists (
    select 1 from public.seller_orders so
    where so.order_id = v_order.order_id and so.status <> 'cancelled'
  ) then
    update public.orders
       set status = 'cancelled', updated_at = pg_catalog.now()
     where id = v_order.order_id and status = 'pending';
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
       and cs.expires_at < pg_catalog.now()
       and o.status = 'pending'
       and o.payment_method <> 'offline_beta'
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
             updated_at = pg_catalog.now()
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

    update public.orders set status = 'cancelled', updated_at = pg_catalog.now()
     where id = v_session.order_id and status = 'pending';

    update public.seller_orders set status = 'cancelled', updated_at = pg_catalog.now()
     where order_id = v_session.order_id and status = 'pending';

    update public.checkout_sessions set status = 'expired', updated_at = pg_catalog.now()
     where id = v_session.checkout_session_id;

    v_released := v_released + 1;
  end loop;

  return v_released;
end;
$$;

revoke all on function public.release_expired_checkout_reservations()
  from public, anon, authenticated;
grant execute on function public.release_expired_checkout_reservations()
  to service_role;
