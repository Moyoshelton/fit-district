export const MAX_CART_QUANTITY = 25;

export function validateCartQuantity(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= MAX_CART_QUANTITY
    ? value
    : null;
}

export function availableVariantStock(onHand: unknown, reserved: unknown): number {
  if (!Number.isSafeInteger(onHand) || !Number.isSafeInteger(reserved)) return 0;
  return Math.max(0, Number(onHand) - Number(reserved));
}

export function isPurchasableProduct(product: {
  status?: unknown;
  pricing_mode?: unknown;
  currency?: unknown;
}): boolean {
  return product.status === "published" && product.pricing_mode === "fixed" && product.currency === "USD";
}

export function isSelectableVariant(variant: {
  is_active?: unknown;
  price_cents?: unknown;
  availableQuantity?: unknown;
}): boolean {
  return variant.is_active === true &&
    typeof variant.price_cents === "number" && Number.isSafeInteger(variant.price_cents) && variant.price_cents > 0 &&
    typeof variant.availableQuantity === "number" && variant.availableQuantity > 0;
}

export function isValidCheckoutIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{16,128}$/.test(value);
}

export type CustomerPaymentUiState = "pending" | "succeeded" | "failed";
export function customerPaymentUiState(status: unknown): CustomerPaymentUiState {
  if (status === "succeeded") return "succeeded";
  if (status === "failed" || status === "cancelled") return "failed";
  return "pending";
}

export function resolveCheckoutIdempotencyKey(existing: unknown, generated: unknown): string {
  if (isValidCheckoutIdempotencyKey(existing)) return existing;
  if (isValidCheckoutIdempotencyKey(generated)) return generated;
  throw new Error("Unable to create a valid checkout idempotency key.");
}
