import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../supabase/migrations/20261213000000_seller_operations_and_finance.sql", import.meta.url),
  "utf8",
);
const betaOrderMigration = await readFile(
  new URL("../supabase/migrations/20261216170000_beta_offline_order_flow.sql", import.meta.url),
  "utf8",
);
const betaFulfilmentFixMigration = await readFile(
  new URL("../supabase/migrations/20261216173000_fix_offline_beta_inventory_fulfilment.sql", import.meta.url),
  "utf8",
);
const authenticatedCheckoutMigration = await readFile(
  new URL("../supabase/migrations/20261216180000_authenticated_checkout_rpc.sql", import.meta.url),
  "utf8",
);
const checkoutRouteSource = await readFile(new URL("../app/api/checkout/route.ts", import.meta.url), "utf8");
const betaCheckoutApi = await readFile(new URL("../app/api/checkout/route.ts", import.meta.url), "utf8");
const betaOrderApi = await readFile(new URL("../app/api/orders/[orderId]/route.ts", import.meta.url), "utf8");
const betaCheckoutPage = await readFile(new URL("../app/checkout/page.tsx", import.meta.url), "utf8");
const betaOrderPage = await readFile(new URL("../components/OrderStatusClient.tsx", import.meta.url), "utf8");
const betaSellerFulfilmentApi = await readFile(new URL("../app/api/seller/orders/[sellerOrderId]/fulfilment/route.ts", import.meta.url), "utf8");
const betaSellerOrdersPage = await readFile(new URL("../app/seller/orders/page.tsx", import.meta.url), "utf8");
const applicationQueue = await readFile(new URL("../app/api/admin/seller-applications/route.ts", import.meta.url), "utf8");
const applicationReview = await readFile(new URL("../app/api/admin/seller-applications/[applicationId]/review/route.ts", import.meta.url), "utf8");
const fulfilment = await readFile(new URL("../app/api/seller/orders/[sellerOrderId]/fulfilment/route.ts", import.meta.url), "utf8");
const finance = await readFile(new URL("../app/api/seller/finance/route.ts", import.meta.url), "utf8");
const payouts = await readFile(new URL("../app/api/seller/payouts/route.ts", import.meta.url), "utf8");
const adminPayouts = await readFile(new URL("../app/api/admin/payouts/[payoutId]/route.ts", import.meta.url), "utf8");
const settlementApi = await readFile(new URL("../app/api/admin/seller-orders/[sellerOrderId]/settle/route.ts", import.meta.url), "utf8");
const settlementQueue = await readFile(new URL("../app/api/admin/settlements/route.ts", import.meta.url), "utf8");
const settlementPage = await readFile(new URL("../app/admin/settlements/page.tsx", import.meta.url), "utf8");
const fulfilmentPage = await readFile(new URL("../app/seller/orders/page.tsx", import.meta.url), "utf8");
const financePage = await readFile(new URL("../app/seller/finance/page.tsx", import.meta.url), "utf8");

function definition(name) {
  const start = migration.indexOf(`create or replace function public.${name}(`);
  assert.notEqual(start, -1, `Missing migration function: ${name}`);
  const end = migration.indexOf("\nrevoke all on function public." + name, start);
  assert.notEqual(end, -1, `Missing privilege boundary for: ${name}`);
  return migration.slice(start, end);
}

test("seller application approval is admin-only and atomically provisions a store and owner membership", () => {
  const fn = definition("review_seller_application");
  assert.match(fn, /security definer/i);
  assert.match(fn, /set search_path = ''/i);
  assert.match(fn, /platform_admins[\s\S]*?is_active = true/i);
  assert.match(fn, /for update/i);
  assert.match(fn, /insert into public\.seller_stores/i);
  assert.match(fn, /insert into public\.seller_members/i);
  assert.match(fn, /status = 'approved'/i);
  assert.match(applicationQueue, /platform_admins/);
  assert.match(applicationReview, /review_seller_application/);
});

test("seller fulfilment is authenticated, store-scoped and enforces forward-only transitions", () => {
  const fn = definition("update_seller_order_fulfilment");
  assert.match(fn, /auth\.uid\(\)/i);
  assert.match(fn, /seller_members/i);
  assert.match(fn, /seller_stores[\s\S]*?status = 'approved'/i);
  assert.match(fn, /pending[\s\S]*?processing[\s\S]*?shipped[\s\S]*?delivered/i);
  assert.match(fn, /seller_order_status_events/i);
  assert.match(fulfilment, /supabase\.rpc\("update_seller_order_fulfilment"/);
});

test("seller finance ledger and payout records are protected from direct browser writes", () => {
  assert.match(migration, /alter table public\.seller_financial_ledger enable row level security/i);
  assert.match(migration, /alter table public\.seller_payout_requests enable row level security/i);
  assert.match(migration, /revoke insert, update, delete, truncate, references, trigger[\s\S]*?public\.seller_payout_requests[\s\S]*?from anon, authenticated, service_role/i);
  assert.match(finance, /seller_financial_ledger/);
  assert.match(finance, /seller_payout_requests/);
  assert.match(payouts, /request_seller_payout/);
});

test("commission configuration and earnings require an active platform admin and are idempotent", () => {
  for (const name of ["configure_platform_commission", "record_seller_order_earning"]) {
    const fn = definition(name);
    assert.match(fn, /platform_admins[\s\S]*?is_active = true/i);
    assert.match(fn, /security definer/i);
    assert.match(fn, /set search_path = ''/i);
  }
  assert.match(migration, /commission_bps between 0 and 10000/i);
  assert.match(migration, /on conflict \(idempotency_key\) do nothing/i);
});

test("payout transitions require admin authority and a transfer reference before paid status", () => {
  const fn = definition("admin_update_seller_payout");
  assert.match(fn, /platform_admins[\s\S]*?is_active = true/i);
  assert.match(fn, /pending[\s\S]*?approved[\s\S]*?processing[\s\S]*?paid/i);
  assert.match(fn, /provider reference is required/i);
  assert.match(fn, /payout_debit/i);
  assert.match(adminPayouts, /admin_update_seller_payout/);
});

test("refund processing writes idempotent proportional debits and payout processing rechecks available funds", () => {
  const refund = definition("record_seller_refund_ledger_entries");
  assert.match(refund, /new\.status <> 'processed'/i);
  assert.match(refund, /refund_debit/i);
  assert.match(refund, /on conflict \(idempotency_key\) do nothing/i);
  const payout = definition("admin_update_seller_payout");
  assert.match(payout, /v_ledger_balance[\s\S]*?v_other_reserved/i);
  assert.match(payout, /Seller balance changed after this payout was requested/i);
  assert.match(payout, /r.status in \('pending', 'approved'\)/i);
  assert.match(definition("record_seller_order_earning"), /r.status in \('pending', 'approved'\)/i);
  assert.match(payout, /provider_reference/i);
});

test("seller and admin screens are wired to the protected production workflows", () => {
  assert.match(fulfilmentPage, /updateFulfilment/);
  assert.match(fulfilmentPage, /Mark as shipped/);
  assert.match(financePage, /request payout/i);
  assert.match(settlementApi, /record_seller_order_earning/);
  assert.match(settlementQueue, /platform_admins/);
  assert.match(settlementPage, /Record seller earnings/);
});

test("administrative seller and finance decisions write audit records", () => {
  for (const name of ["review_seller_application", "configure_platform_commission", "record_seller_order_earning", "admin_update_seller_payout"]) {
    assert.match(definition(name), /insert into public\.admin_audit_logs/i);
  }
  assert.match(migration, /to_regclass\('public\.admin_audit_logs'\)/i);
});

test("migration is additive and does not reset or delete production records", () => {
  assert.doesNotMatch(migration, /\bdrop\s+(?:table|schema|database)\b/i);
  assert.doesNotMatch(migration, /\btruncate\s+(?:table|only)\b/i);
  assert.doesNotMatch(migration, /\bdelete\s+from\b/i);
  assert.match(migration, /add column if not exists/i);
});


test("seller finance migration uses valid and balanced PL/pgSQL dollar-quote delimiters", () => {
  assert.doesNotMatch(
    migration,
    /^\s*as\s+\$(?:\s|$)/m,
    "PL/pgSQL bodies must use a complete dollar-quote delimiter",
  );
  assert.doesNotMatch(
    migration,
    /^\s*\$;\s*$/m,
    "A PL/pgSQL body must close with $$;, not a single-dollar delimiter",
  );
  const openings = migration.match(/\b(?:as|do)\s+\$\$/gi) ?? [];
  const closings = migration.match(/^\s*\$\$;\s*$/gm) ?? [];
  assert.ok(openings.length > 0, "Expected PL/pgSQL function and DO bodies");
  assert.equal(openings.length, closings.length, "Every PL/pgSQL body must have one matching $$; terminator");
});

test("seller application migration preserves existing statuses, store links and owner access roles", () => {
  assert.match(migration, /status = sa\.application_status::text/i);
  assert.match(migration, /store_id = coalesce\(sa\.store_id, ss\.id\)/i);
  assert.match(migration, /application_status = 'approved'/i);
  assert.match(migration, /application_status = 'rejected'/i);
  assert.match(migration, /'access_role', 'owner'/i);
  assert.match(migration, /'role', 'access_role', 'created_by'/i);
});


test("beta checkout can place offline orders and keeps delivery pricing transparent", () => {
  assert.match(betaOrderMigration, /payment_method text not null default 'offline_beta'/i);
  assert.match(betaCheckoutApi, /deliveryFeeSetting \? Number\(deliveryFeeSetting\) : 0/);
  assert.match(betaCheckoutPage, /PAYMENTS_ENABLED = false/);
  assert.match(betaCheckoutPage, /no online payment is collected/i);
  assert.match(betaOrderApi, /paymentMethod: order\.payment_method/);
  assert.match(betaOrderPage, /paymentMethod === "offline_beta"/);
});

test("offline beta seller fulfilment releases stock on decline and consumes it on delivery", () => {
  const start = betaOrderMigration.indexOf("create or replace function public.update_seller_order_fulfilment(");
  const end = betaOrderMigration.indexOf("\nrevoke all on function public.update_seller_order_fulfilment", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const fn = betaOrderMigration.slice(start, end);
  assert.match(fn, /pending' and p_next_status in \('processing', 'cancelled'\)/i);
  assert.match(fn, /v_payment_method <> 'offline_beta'/i);
  assert.match(fn, /quantity_reserved = quantity_reserved - v_item\.quantity/i);
  assert.match(fn, /movement_type, quantity_change[\s\S]*?'sale', -v_item\.quantity/i);
  assert.match(fn, /movement_type, quantity_change[\s\S]*?'reservation_released', v_item\.quantity/i);
  assert.match(betaOrderMigration, /o\.payment_method <> 'offline_beta'/i);
  assert.match(betaSellerFulfilmentApi, /"cancelled"/);
  assert.match(betaSellerOrdersPage, /Decline order/);
});


test("seller fulfilment temporarily clears and restores the JWT subject only around protected stock movement", () => {
  assert.match(betaFulfilmentFixMigration, /seller_members[\s\S]*?sm\.user_id = v_user_id/i);
  assert.match(betaFulfilmentFixMigration, /set_config\('request\.jwt\.claim\.sub', '', true\)/i);
  assert.match(betaFulfilmentFixMigration, /set_config\('request\.jwt\.claim\.sub', v_user_id::text, true\)/i);
  assert.match(betaFulfilmentFixMigration, /grant execute on function public\.update_seller_order_fulfilment[\s\S]*?to authenticated/i);
});


test("checkout RPC is safe for authenticated sessions and checkout route does not need service-role credentials", () => {
  assert.match(authenticatedCheckoutMigration, /v_authenticated_user_id <> p_user_id/i);
  assert.match(authenticatedCheckoutMigration, /You may only check out your own cart/i);
  assert.match(authenticatedCheckoutMigration, /grant execute on function public\.create_order_from_cart/i);
  assert.match(authenticatedCheckoutMigration, /to authenticated, service_role/i);
  assert.match(checkoutRouteSource, /session\.rpc\("create_order_from_cart"/);
  assert.doesNotMatch(checkoutRouteSource, /createAdminClient/);
});
