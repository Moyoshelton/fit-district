import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const adminQueue = readFileSync(
  new URL("../app/api/admin/products/route.ts", import.meta.url),
  "utf8",
);
const reviewRoute = readFileSync(
  new URL("../app/api/admin/products/[productId]/review/route.ts", import.meta.url),
  "utf8",
);
const adminPage = readFileSync(
  new URL("../app/admin/products/page.tsx", import.meta.url),
  "utf8",
);

test("admin review queue requires an authenticated active platform administrator", () => {
  assert.match(adminQueue, /auth\.getUser\(\)/);
  assert.match(adminQueue, /from\("platform_admins"\)/);
  assert.match(adminQueue, /eq\("is_active", true\)/);
  assert.match(adminQueue, /status", "pending"/);
});

test("admin review actions remain server-authorized through the review RPC", () => {
  assert.match(reviewRoute, /auth\.getUser\(\)/);
  assert.match(reviewRoute, /review_seller_product/);
  assert.match(reviewRoute, /p_admin_user_id: user\.id/);
  assert.match(reviewRoute, /decision !== "approve" && input\.decision !== "reject"/);
});

test("admin dashboard supports approve and reasoned rejection of seller submissions", () => {
  assert.match(adminPage, /Approve & publish/);
  assert.match(adminPage, /Reject with feedback/);
  assert.match(adminPage, /Confirm rejection/);
  assert.match(adminPage, /rejectionReason\.trim\(\)/);
  assert.match(adminPage, /\/api\/admin\/products/);
});
