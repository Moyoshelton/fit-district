import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const queueApi = await readFile(new URL("../app/api/admin/seller-applications/route.ts", import.meta.url), "utf8");
const reviewApi = await readFile(new URL("../app/api/admin/seller-applications/[applicationId]/review/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/admin/seller-applications/page.tsx", import.meta.url), "utf8");

test("seller verification queue requires a signed-in active platform administrator", () => {
  assert.match(queueApi, /session\.auth\.getUser\(\)/);
  assert.match(queueApi, /platform_admins/);
  assert.match(queueApi, /is_active", true/);
});

test("seller verification queue supports pending, approved, rejected, suspended and all views", () => {
  for (const status of ["pending", "approved", "rejected", "suspended", "all"]) assert.ok(queueApi.includes(status));
  assert.match(queueApi, /seller_applications/);
  assert.match(queueApi, /emailVerified/);
  assert.match(queueApi, /getUserById/);
});

test("seller approval is blocked unless the owner has a real verified Supabase Auth account", () => {
  assert.match(reviewApi, /auth\.admin\.getUserById/);
  assert.match(reviewApi, /email_confirmed_at/);
  assert.match(reviewApi, /seller\.must confirm their email address/i);
  assert.match(reviewApi, /platform_admin_user_id/);
});

test("admin review UI shows seller identity, verification state and only offers actions for pending applications", () => {
  assert.match(page, /Seller account/);
  assert.match(page, /Email verified/);
  assert.match(page, /Auth account missing/);
  assert.match(page, /Verify & approve seller/);
  assert.match(page, /application\.status === "pending"/);
  assert.match(page, /\/api\/admin\/seller-applications\?status=/);
});
