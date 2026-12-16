import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261212140000_seller_catalogue_pricing_backend.sql", import.meta.url),
  "utf8",
);

function functionDefinition(name) {
  const start = migration.indexOf(`create or replace function public.${name}(`);
  assert.notEqual(start, -1, `Missing function definition: ${name}`);
  const end = migration.indexOf(`\nrevoke all on function public.${name}`, start);
  assert.notEqual(end, -1, `Function definition has no matching privilege declaration: ${name}`);
  return migration.slice(start, end);
}

test("seller save and submit RPCs run with a locked search path and authenticated ownership checks", () => {
  for (const name of ["save_seller_product", "submit_seller_product_for_review"]) {
    const definition = functionDefinition(name);
    assert.match(definition, /security definer/i);
    assert.match(definition, /set search_path = ''/i);
    assert.match(definition, /auth\.uid\(\)/i);
    assert.match(definition, /seller_members/i);
    assert.match(definition, /status\s*=\s*'approved'/i);
  }
});

test("product image count is enforced atomically under a product-row lock", () => {
  const definition = functionDefinition("guard_product_image_limit");
  assert.match(definition, /security definer/i);
  assert.match(definition, /set search_path = ''/i);
  assert.match(definition, /from public\.products p[\s\S]*?for update/i);
  assert.match(definition, /count\(\*\)/i);
  assert.match(definition, /v_image_count >= 10/i);
  assert.match(migration, /before insert or update on public\.product_images[\s\S]*?execute function public\.guard_product_image_limit\(\)/i);
  assert.match(
    migration,
    /revoke all on function public\.guard_product_image_limit\(\) from public, anon, authenticated, service_role;/i,
  );
});

test("seller RPC execution is restricted to authenticated callers", () => {
  assert.match(
    migration,
    /revoke all on function public\.save_seller_product\(uuid, uuid, jsonb, jsonb\) from public, anon;/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.save_seller_product\(uuid, uuid, jsonb, jsonb\) to authenticated;/i,
  );
  assert.match(
    migration,
    /revoke all on function public\.submit_seller_product_for_review\(uuid\) from public, anon;/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.submit_seller_product_for_review\(uuid\) to authenticated;/i,
  );
});

test("customer cart and catalogue table grants preserve RLS as the row-level boundary", () => {
  assert.match(
    migration,
    /grant select on table\s+public\.product_variants,\s+public\.inventory\s+to anon, authenticated;/i,
  );
  assert.match(
    migration,
    /grant select, insert, update, delete on table\s+public\.carts,\s+public\.cart_items\s+to authenticated;/i,
  );
  assert.match(
    migration,
    /grant select on table\s+public\.orders,\s+public\.order_items\s+to authenticated;/i,
  );
});

test("trusted payment routes receive only the table privileges they use", () => {
  assert.match(
    migration,
    /grant select on table\s+public\.orders,\s+public\.checkout_sessions\s+to service_role;/i,
  );
  assert.match(
    migration,
    /grant select, insert, update on table\s+public\.payments\s+to service_role;/i,
  );
  assert.match(
    migration,
    /grant select, insert, update on table\s+public\.payment_events\s+to service_role;/i,
  );
  assert.match(
    migration,
    /grant select, update on table\s+public\.refunds\s+to service_role;/i,
  );
  assert.match(
    migration,
    /grant select on table\s+public\.platform_admins\s+to service_role;/i,
  );
  assert.match(
    migration,
    /grant select on table[\s\S]*?public\.products,[\s\S]*?public\.seller_stores,[\s\S]*?public\.categories,[\s\S]*?public\.product_images,[\s\S]*?public\.product_variants,[\s\S]*?public\.inventory\s+to service_role;/i,
  );
  assert.match(
    migration,
    /grant insert on table\s+public\.admin_audit_logs\s+to service_role;/i,
  );
});

test("API roles are explicitly denied elevated table privileges on critical records", () => {
  assert.match(
    migration,
    /revoke truncate, references, trigger, maintain on table[\s\S]*?public\.seller_applications\s+from anon, authenticated, service_role;/i,
  );
  assert.doesNotMatch(
    migration,
    /grant\s+(?:all|truncate)[\s\S]{0,200}\b(?:anon|authenticated|service_role)\b/i,
  );
});
