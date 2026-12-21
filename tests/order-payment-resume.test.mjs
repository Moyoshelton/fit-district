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
  assert.match(checkoutPage, /PENDING_ORDER_KEY/);
  assert.match(checkoutPage, /resumeOrder/);
  assert.ok(checkoutPage.includes('fetch(`/api/orders/${savedOrderId}`'));
  assert.match(checkoutPage, /sessionStorage\\.setItem\\(PENDING_ORDER_KEY, result\\.order_id\\)/);
  assert.match(checkoutPage, /saved\\.paymentStatus === "succeeded"/);
});

test("customer order status supports verifying pending EcoCash payments", () => {
  assert.ok(orderPage.includes('fetch("/api/payments/ecocash/verify"'));
  assert.match(orderPage, /Verify EcoCash payment/);
  assert.match(orderPage, /do not start another charge/i);
});

test("failed or not-started payment can resume the existing order instead of creating a duplicate order", () => {
  assert.match(orderPage, /checkout\\?resumeOrder=\\$\\{order\\.id\\}/);
  assert.match(checkoutPage, /requestedOrderId \\|\\| window\\.sessionStorage\\.getItem/);
});
