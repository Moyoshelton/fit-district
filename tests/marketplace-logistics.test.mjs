import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261217200000_marketplace_logistics_tracking.sql", import.meta.url), "utf8");
const route = readFileSync(new URL("../app/api/admin/logistics/route.ts", import.meta.url), "utf8");
const customerRoute = readFileSync(new URL("../app/api/orders/[orderId]/route.ts", import.meta.url), "utf8");
const customerPage = readFileSync(new URL("../app/orders/[orderId]/page.tsx", import.meta.url), "utf8");

test("logistics migration supports all three delivery paths and shipment events", () => {
  assert.match(migration, /hub_delivery/);
  assert.match(migration, /seller_direct/);
  assert.match(migration, /hub_pickup/);
  assert.match(migration, /create table if not exists public\.shipment_events/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /Customers view own shipment events/);
  assert.match(migration, /Store members view shipment events/);
  assert.doesNotMatch(migration, /internal_note/);
});

test("logistics API requires an active admin with orders.manage", () => {
  assert.match(route, /platform_admins/);
  assert.match(route, /orders\.manage/);
  assert.match(route, /export async function POST/);
  assert.match(route, /export async function PATCH/);
  assert.match(route, /Invalid .* transition/);\n  assert.match(route, /hub_delivery:/);\n  assert.match(route, /seller_direct:/);\n  assert.match(route, /hub_pickup:/);
});

test("customers receive only their order's public shipment timeline", () => {
  assert.match(customerRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(customerRoute, /seller_orders\(shipments/);
  assert.match(customerRoute, /public_note/);
  assert.match(customerPage, /Delivery tracking/);
  assert.match(customerPage, /shipment\.events\.map/);
});
