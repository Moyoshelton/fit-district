-- Carrier-agnostic fulfilment for hub delivery, seller-direct delivery and customer pickup.
-- Additive only: preserve existing shipments and order records.
alter table public.shipments
  add column if not exists delivery_method text not null default 'hub_delivery',
  add column if not exists package_reference text,
  add column if not exists courier_contact text,
  add column if not exists delivery_notes text,
  add column if not exists pickup_ready_at timestamptz,
  add column if not exists collected_at timestamptz,
  add column if not exists recipient_name text,
  add column if not exists delivered_by uuid references auth.users(id);
alter table public.shipments drop constraint if exists shipments_delivery_method_check;
alter table public.shipments add constraint shipments_delivery_method_check check (delivery_method in ('hub_delivery','seller_direct','hub_pickup')) not valid;
alter table public.shipments drop constraint if exists shipments_status_check;
alter table public.shipments add constraint shipments_status_check check (status in ('pending','label_created','awaiting_collection','collected_from_seller','received_at_hub','verified_at_hub','ready_for_collection','in_transit','out_for_delivery','delivered','failed','returned','collected')) not valid;
create unique index if not exists shipments_package_reference_unique on public.shipments(package_reference) where package_reference is not null;
create index if not exists shipments_seller_order_created_idx on public.shipments(seller_order_id,created_at desc);
create table if not exists public.shipment_events (
 id uuid primary key default gen_random_uuid(),
 shipment_id uuid not null references public.shipments(id) on delete cascade,
 status text not null check (status in ('pending','label_created','awaiting_collection','collected_from_seller','received_at_hub','verified_at_hub','ready_for_collection','in_transit','out_for_delivery','delivered','failed','returned','collected')),
 public_note text, internal_note text, location text,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists shipment_events_timeline_idx on public.shipment_events(shipment_id,created_at asc);
alter table public.shipment_events enable row level security;
grant select on public.shipment_events to authenticated;
revoke insert,update,delete on public.shipment_events from anon,authenticated;
drop policy if exists "Customers view own shipment events" on public.shipment_events;
create policy "Customers view own shipment events" on public.shipment_events for select to authenticated using (
 exists (select 1 from public.shipments s join public.seller_orders so on so.id=s.seller_order_id join public.orders o on o.id=so.order_id where s.id=shipment_events.shipment_id and o.user_id=(select auth.uid()))
);
drop policy if exists "Store members view shipment events" on public.shipment_events;
create policy "Store members view shipment events" on public.shipment_events for select to authenticated using (
 exists (select 1 from public.shipments s join public.seller_orders so on so.id=s.seller_order_id join public.seller_members sm on sm.store_id=so.store_id where s.id=shipment_events.shipment_id and sm.user_id=(select auth.uid()))
);
