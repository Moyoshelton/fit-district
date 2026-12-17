import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261217190000_product_image_metadata_permissions.sql", import.meta.url), "utf8");
const route = readFileSync(new URL("../app/api/seller/products/[productId]/images/route.ts", import.meta.url), "utf8");
const imageRoute = readFileSync(new URL("../app/api/seller/products/[productId]/images/[imageId]/route.ts", import.meta.url), "utf8");

test("seller image metadata migration grants only the operations and columns used by the gallery", () => {
  const executableSql = migration.replace(/--.*$/gm, "");
  assert.ok(executableSql.includes("grant insert (product_id, image_url, alt_text, display_order, is_primary)"));
  assert.ok(executableSql.includes("grant update (is_primary)"));
  assert.ok(executableSql.includes("grant delete"));
  assert.ok(executableSql.includes("to authenticated"));
  assert.ok(!executableSql.includes("to anon"));
});

test("gallery API uses the granted insert, primary-image update and delete operations", () => {
  assert.match(route, /\.insert\(/);
  assert.match(route, /\.update\(\{ is_primary: false \}\)/);
  assert.match(route, /\.update\(\{ is_primary: true \}\)/);
  assert.match(imageRoute, /\.delete\(\)/);
  assert.match(imageRoute, /\.update\(\{ is_primary: true \}\)/);
});
