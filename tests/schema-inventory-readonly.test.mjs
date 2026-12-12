import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const sql = await readFile(new URL("../supabase/diagnostics/read-only-marketplace-schema-inventory.sql", import.meta.url), "utf8");

test("schema inventory inspects PostgreSQL metadata only", () => {
  assert.match(sql, /information_schema\.columns/);
  assert.match(sql, /pg_constraint/);
  assert.match(sql, /pg_policies/);
  assert.match(sql, /information_schema\.triggers/);
  assert.match(sql, /pg_get_functiondef/);
});

test("schema inventory contains no data or schema mutation statements", () => {
  const executable = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
  assert.doesNotMatch(executable, /\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|DROP|GRANT|REVOKE|CALL|DO)\b/i);
});

test("schema inventory targets only the known marketplace workflow tables", () => {
  for (const table of ["seller_applications", "seller_stores", "seller_members", "seller_orders", "seller_order_items", "orders", "payments", "refunds", "inventory_movements"]) {
    assert.ok(sql.includes(`'${table}'`), `expected inventory for ${table}`);
  }
});
