import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await readFile(new URL("../app/api/seller/sales/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/seller/sales/page.tsx", import.meta.url), "utf8");
const sellerPage = await readFile(new URL("../app/seller/page.tsx", import.meta.url), "utf8");

test("seller sales API authenticates and scopes to approved seller memberships", () => {
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /\.eq\("user_id", user\.id\)/);
  assert.match(api, /store\?\.status === "approved"/);
  assert.match(api, /\.in\("store_id", stores\.map/);
});

test("seller sales counts only confirmed USD seller orders", () => {
  assert.match(api, /\.eq\("orders\.status", "confirmed"\)/);
  assert.match(api, /\.eq\("orders\.currency", "USD"\)/);
  assert.match(api, /grossSalesCents/);
  assert.match(api, /before refunds, platform fees/);
});

test("seller sales page labels gross sales as non-payout reporting", () => {
  assert.match(page, /Gross confirmed sales/);
  assert.match(page, /not a payout or withdrawable balance/);
  assert.match(sellerPage, /href="\/seller\/sales"/);
});
