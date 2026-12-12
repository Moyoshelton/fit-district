import assert from "node:assert/strict";
import test from "node:test";
import {
  availableVariantStock,
  customerPaymentUiState,
  isPurchasableProduct,
  isSelectableVariant,
  isValidCheckoutIdempotencyKey,
  resolveCheckoutIdempotencyKey,
  validateCartQuantity,
} from "../lib/cart/validation.ts";

test("variant selection requires an active variant, positive price and available stock", () => {
  assert.equal(isSelectableVariant({ is_active: true, price_cents: 1200, availableQuantity: 3 }), true);
  assert.equal(isSelectableVariant({ is_active: false, price_cents: 1200, availableQuantity: 3 }), false);
  assert.equal(isSelectableVariant({ is_active: true, price_cents: 1200, availableQuantity: 0 }), false);
  assert.equal(isSelectableVariant({ is_active: true, price_cents: 0, availableQuantity: 3 }), false);
});

test("out-of-stock availability never becomes negative", () => {
  assert.equal(availableVariantStock(8, 3), 5);
  assert.equal(availableVariantStock(2, 4), 0);
  assert.equal(availableVariantStock("8", 1), 0);
});

test("only published fixed-price USD products are purchasable", () => {
  assert.equal(isPurchasableProduct({ status: "published", pricing_mode: "fixed", currency: "USD" }), true);
  assert.equal(isPurchasableProduct({ status: "published", pricing_mode: "fixed", currency: "BWP" }), false);
  assert.equal(isPurchasableProduct({ status: "published", pricing_mode: "on_request", currency: "USD" }), false);
  assert.equal(isPurchasableProduct({ status: "draft", pricing_mode: "fixed", currency: "USD" }), false);
});

test("cart quantities are whole numbers from 1 through 25", () => {
  for (const value of [1, 25]) assert.equal(validateCartQuantity(value), value);
  for (const value of [0, -1, 26, 1.5, "2", null]) assert.equal(validateCartQuantity(value), null);
});

test("checkout idempotency keys follow the API contract", () => {
  assert.equal(isValidCheckoutIdempotencyKey("fd-12345678-1234-1234"), true);
  assert.equal(isValidCheckoutIdempotencyKey("short"), false);
  assert.equal(isValidCheckoutIdempotencyKey("not allowed key with spaces"), false);
});

test("payment UI only shows success for a succeeded provider-verified state", () => {
  assert.equal(customerPaymentUiState("succeeded"), "succeeded");
  assert.equal(customerPaymentUiState("failed"), "failed");
  assert.equal(customerPaymentUiState("cancelled"), "failed");
  for (const status of ["pending", "processing", "unknown", null]) assert.equal(customerPaymentUiState(status), "pending");
});

test("checkout retries reuse the same valid idempotency key", () => {
  const original = "fd-12345678-1234-1234";
  assert.equal(resolveCheckoutIdempotencyKey(original, "fd-generated-new-key"), original);
  assert.equal(resolveCheckoutIdempotencyKey(null, "fd-generated-new-key"), "fd-generated-new-key");
  assert.throws(() => resolveCheckoutIdempotencyKey(null, "bad"), /valid checkout idempotency key/);
});
