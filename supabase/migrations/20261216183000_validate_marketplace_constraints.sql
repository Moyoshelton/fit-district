-- Validate the additive marketplace constraints after confirming all existing
-- rows satisfy them. This upgrades the NOT VALID rollout checks to fully
-- validated constraints without modifying existing records.

alter table public.inventory validate constraint inventory_reserved_within_stock_check;
alter table public.orders validate constraint orders_payment_method_check;
alter table public.product_variants validate constraint product_variants_price_cents_positive_check;
alter table public.products validate constraint products_currency_check;
alter table public.products validate constraint products_price_by_mode_check;
alter table public.products validate constraint products_pricing_mode_check;
alter table public.products validate constraint products_status_check;
alter table public.seller_applications validate constraint seller_applications_review_status_check;
alter table public.seller_order_status_events validate constraint seller_order_status_events_transition_check;
