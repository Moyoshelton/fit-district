import assert from "node:assert/strict";
import test from "node:test";
import { parseSellerProductInput, toSellerProductRpcPayload } from "../lib/catalogue/validation.ts";

const base = {
  storeId: "ab5a3b6b-e3d1-4e2c-ad66-a059904c1875",
  name: "Everyday Tee",
  description: "A locally designed shirt.",
  categoryId: null,
  pricingMode: "fixed",
  currency: "USD",
  priceCents: 2500,
  compareAtPriceCents: null,
  variants: [
    { size: "M", colour: "Black", priceCents: null, stock: 5 },
    { size: "L", colour: "Black", priceCents: null, stock: 2 },
  ],
};

test("accepts a fixed USD product with explicit variants", () => {
  const result = parseSellerProductInput(base);
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.priceCents, 2500);
  assert.equal(result.data.currency, "USD");
  assert.equal(result.data.variants.length, 2);
});

test("accepts BWP as a catalogue currency without implying payment support", () => {
  const result = parseSellerProductInput({ ...base, currency: "BWP" });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.currency, "BWP");
});

test("accepts price-on-request only when all public price fields are null", () => {
  const result = parseSellerProductInput({
    ...base,
    pricingMode: "on_request",
    priceCents: null,
    compareAtPriceCents: null,
    variants: base.variants.map((variant) => ({ ...variant, priceCents: null })),
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.priceCents, null);
});

test("rejects zero and negative fixed prices", () => {
  for (const priceCents of [0, -1]) {
    const result = parseSellerProductInput({ ...base, priceCents });
    assert.equal(result.success, false);
  }
});

test("rejects a price-on-request product with a public price", () => {
  const result = parseSellerProductInput({ ...base, pricingMode: "on_request" });
  assert.equal(result.success, false);
});

test("rejects variant price overrides for price-on-request products", () => {
  const result = parseSellerProductInput({
    ...base,
    pricingMode: "on_request",
    priceCents: null,
    compareAtPriceCents: null,
    variants: [{ ...base.variants[0], priceCents: 1000 }],
  });
  assert.equal(result.success, false);
});

test("rejects unsupported catalogue currencies", () => {
  const result = parseSellerProductInput({ ...base, currency: "EUR" });
  assert.equal(result.success, false);
});

test("rejects duplicate size and colour combinations case-insensitively", () => {
  const result = parseSellerProductInput({
    ...base,
    variants: [
      { size: "M", colour: "Black", priceCents: null, stock: 1 },
      { size: "m", colour: "black", priceCents: null, stock: 2 },
    ],
  });
  assert.equal(result.success, false);
});

test("rejects variants with invented or missing size/colour values", () => {
  const result = parseSellerProductInput({
    ...base,
    variants: [{ size: "", colour: "Black", priceCents: null, stock: 1 }],
  });
  assert.equal(result.success, false);
});

test("rejects negative or fractional stock quantities", () => {
  for (const stock of [-1, 1.5]) {
    const result = parseSellerProductInput({
      ...base,
      variants: [{ ...base.variants[0], stock }],
    });
    assert.equal(result.success, false);
  }
});

test("maps validated product data to the database RPC shape", () => {
  const result = parseSellerProductInput(base);
  assert.equal(result.success, true);
  if (!result.success) return;
  const rpc = toSellerProductRpcPayload(result.data);
  assert.equal(rpc.product.pricing_mode, "fixed");
  assert.equal(rpc.product.currency, "USD");
  assert.equal(rpc.variants[0].price_cents, null);
  assert.equal(rpc.variants[0].stock, 5);
});
