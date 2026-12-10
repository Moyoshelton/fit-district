-- Seller product moderation guardrails.
-- Sellers may create drafts or submit products for review, but cannot publish directly.
-- Platform-controlled service-role/admin workflows remain responsible for approval.

drop policy if exists "Store members insert products" on public.products;
create policy "Store members insert products"
on public.products
for insert
to authenticated
with check (
  status in ('draft', 'pending')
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
    where sm.store_id = products.store_id
      and sm.user_id = (select auth.uid())
  )
)
with check (
  status in ('draft', 'pending', 'archived')
  and exists (
    select 1
    from public.seller_members sm
    where sm.store_id = products.store_id
      and sm.user_id = (select auth.uid())
  )
);
