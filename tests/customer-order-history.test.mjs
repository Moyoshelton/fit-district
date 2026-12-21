import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await readFile(new URL("../app/api/account/orders/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/account/orders/page.tsx", import.meta.url), "utf8");
const detail = await readFile(new URL("../components/OrderStatusClient.tsx", import.meta.url), "utf8");

test("order history is authenticated and scoped to the signed-in customer", () => {
  assert.ok(api.includes("supabase.auth.getUser()"));
  assert.ok(api.includes("status: 401"));
  assert.ok(api.includes('.eq("user_id", user.id)'));
});

test("order history returns a bounded newest-first summary with payment state", () => {
  assert.ok(api.includes('.order("created_at", { ascending: false })'));
  assert.ok(api.includes(".limit(50)"));
  for (const field of ["order_number", "total_cents", "currency", "payments", "paymentStatus"]) {
    assert.ok(api.includes(field), `expected order history to include ${field}`);
  }
});

test("customer can navigate from order details to the order history", () => {
  assert.ok(page.includes("View order"));
  assert.ok(page.includes("/orders/${order.id}"));
  assert.ok(detail.includes('href="/account/orders"'));
});
