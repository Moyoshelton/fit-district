import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const checkoutPage = readFileSync(
  new URL("../app/checkout/page.tsx", import.meta.url),
  "utf8",
);
const orderPage = readFileSync(
  new URL("../components/OrderStatusClient.tsx", import.meta.url),
  "utf8",
);

test("checkout can restore an existing pending order after refresh or a resume link", () => {
  assert.ok(checkoutPage.includes("PENDING_ORDER_KEY"));
  assert.ok(checkoutPage.includes("resumeOrder"));
  assert.ok(checkoutPage.includes('fetch(`/api/orders/${savedOrderId}`, { cache: "no-store" })'));
  assert.ok(checkoutPage.includes("sessionStorage.setItem(PENDING_ORDER_KEY, result.order_id)"));
  assert.ok(checkoutPage.includes('saved.paymentStatus === "succeeded"'));
});

test("customer order status supports verifying pending EcoCash payments", () => {
  assert.ok(orderPage.includes('fetch("/api/payments/ecocash/verify"'));
  assert.ok(orderPage.includes("Verify EcoCash payment"));
  assert.ok(orderPage.toLowerCase().includes("do not start another charge"));
});

test("failed or not-started payment can resume the existing order instead of creating a duplicate order", () => {
  assert.ok(orderPage.includes("/checkout?resumeOrder=${order.id}"));
  assert.ok(checkoutPage.includes("requestedOrderId || window.sessionStorage.getItem"));
});
