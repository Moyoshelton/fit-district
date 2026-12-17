-- Product image writes are already constrained by the "Store members manage
-- product images" RLS policy. Grant only the SQL privileges required by the
-- seller gallery API; do not grant writes to anon or broaden the RLS policy.
grant insert (product_id, image_url, alt_text, display_order, is_primary)
  on table public.product_images to authenticated;
grant update (is_primary)
  on table public.product_images to authenticated;
grant delete
  on table public.product_images to authenticated;
