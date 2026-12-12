import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const route = await readFile(new URL("../app/api/seller/orders/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/seller/orders/page.tsx", import.meta.url), "utf8");
const sellerPage = await readFile(new URL("../app/seller/page.tsx", import.meta.url), "utf8");
const fulfilmentRoute = await readFile(new URL("../app/api/seller/orders/[sellerOrderId]/fulfilment/route.ts", import.meta.url), "utf8");

test("seller order API requires an authenticated user", () => {
  assert.match(route, /supabase\.auth\.getUser\(\)/);
  assert.match(route, /status: 401/);
});

test("seller order API scopes results to the authenticated user's approved store memberships", () => {
  assert.match(route, /from\("seller_members"\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /store\?\.status === "approved"/);
  assert.match(route, /\.in\("store_id", storeIds\)/);
});

test("seller order response contains seller order, customer order and fulfilment line item details", () => {
  for (const field of ["seller_order_number", "subtotal_cents", "order_number", "shipping_address", "product_name", "selected_size", "selected_colour", "quantity"]) {
    assert.ok(route.includes(field), `expected seller order API to return ${field}`);
  }
});

test("seller order desk exposes the guarded fulfilment lifecycle and status history", () => {
  assert.match(page, /Delivery destination/);
  assert.match(page, /Items to fulfil/);
  assert.match(page, /Status history/);
  assert.match(page, /method: "PATCH"/);
  assert.match(page, /Start processing/);
  assert.match(page, /Mark as shipped/);
  assert.match(page, /Mark as delivered/);
  assert.match(fulfilmentRoute, /update_seller_order_fulfilment/);
  assert.match(fulfilmentRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(sellerPage, /href="\/seller\/orders"/);
});
