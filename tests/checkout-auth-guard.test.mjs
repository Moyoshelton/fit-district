import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../supabase/migrations/20261216200000_harden_authenticated_checkout_rpc.sql", import.meta.url),
  "utf8",
);

test("checkout rejects callers without an authenticated user unless using the trusted service role", () => {
  assert.match(migration, /v_authenticated_user_id is null[\s\S]*?auth\.role\(\)[\s\S]*?<> 'service_role'/i);
  assert.match(migration, /raise exception 'Authentication required\.'/i);
});

test("checkout binds authenticated browser callers to their own cart", () => {
  assert.match(migration, /v_authenticated_user_id is not null and v_authenticated_user_id <> p_user_id/i);
  assert.match(migration, /You may only check out your own cart/i);
});

test("only authenticated users and trusted service-role operations can execute checkout", () => {
  assert.match(migration, /revoke all on function public\.create_order_from_cart[\s\S]*?from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant execute on function public\.create_order_from_cart[\s\S]*?to authenticated, service_role/i);
});

test("the hardening migration preserves atomic order and inventory logic", () => {
  assert.match(migration, /for update of i, p, v, s/i);
  assert.match(migration, /quantity_reserved = quantity_reserved \+ v_item\.quantity/i);
  assert.match(migration, /insert into public\.orders/i);
  assert.match(migration, /insert into public\.seller_orders/i);
  assert.match(migration, /delete from public\.cart_items/i);
});
