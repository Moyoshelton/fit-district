import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261211010000_transactional_checkout_and_inventory.sql", import.meta.url),
  "utf8",
);

function functionDefinition(name) {
  const start = migration.indexOf(`create or replace function public.${name}(`);
  assert.notEqual(start, -1, `Missing function definition: ${name}`);
  const end = migration.indexOf(`\nrevoke all on function public.${name}`, start);
  assert.notEqual(end, -1, `Function definition has no matching privilege declaration: ${name}`);
  return migration.slice(start, end);
}

const rpcNames = [
  "create_order_from_cart",
  "finalize_paid_ecocash_order",
  "release_expired_checkout_reservations",
  "finalize_ecocash_refund",
  "create_ecocash_refund_request",
];

test("checkout and refund RPCs use SECURITY DEFINER with an empty search path", () => {
  for (const name of rpcNames) {
    const definition = functionDefinition(name);
    assert.match(definition, /security definer/i, name);
    assert.match(definition, /set search_path = ''/i, name);
  }
});

test("checkout and refund RPCs are executable only by the trusted service role", () => {
  for (const name of rpcNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      migration,
      new RegExp(`revoke all on function public\\.${escaped}\\([\\s\\S]*?\\) from public, anon, authenticated;`, "i"),
    );
    assert.match(
      migration,
      new RegExp(`grant execute on function public\\.${escaped}\\([\\s\\S]*?\\) to service_role;`, "i"),
    );
  }
});

test("order creation validates the request and reserves inventory atomically", () => {
  const definition = functionDefinition("create_order_from_cart");
  assert.match(definition, /p_idempotency_key/i);
  assert.match(definition, /p_shipping_address/i);
  assert.match(definition, /for update of i, p, v, s/i);
  assert.match(definition, /quantity_reserved\s*=\s*quantity_reserved\s*\+/i);
  assert.match(definition, /insert into public\.order_items/i);
  assert.match(definition, /delete from public\.cart_items/i);
});

test("EcoCash finalisation checks payment/order consistency and converts reservations into sales", () => {
  const definition = functionDefinition("finalize_paid_ecocash_order");
  assert.match(definition, /v_payment\.order_id\s*<>\s*p_order_id/i);
  assert.match(definition, /v_payment\.provider\s*<>\s*'ecocash_eip'/i);
  assert.match(definition, /v_payment\.amount_cents\s*<>\s*v_order\.total_cents/i);
  assert.match(definition, /p_provider_reference is null/i);
  assert.match(definition, /quantity_on_hand\s*=\s*quantity_on_hand\s*-/i);
  assert.match(definition, /quantity_reserved\s*=\s*quantity_reserved\s*-/i);
});

test("expired checkout cleanup preserves reservations while a payment is pending or processing", () => {
  const definition = functionDefinition("release_expired_checkout_reservations");
  assert.match(definition, /for update of cs, o skip locked/i);
  assert.match(definition, /p\.status in \('pending', 'processing'\)/i);
  assert.match(definition, /quantity_reserved\s*=\s*quantity_reserved\s*-/i);
  assert.match(definition, /status = 'expired'/i);
});
