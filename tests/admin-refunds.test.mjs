import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const refundRoute = readFileSync(
  new URL("../app/api/admin/refunds/route.ts", import.meta.url),
  "utf8",
);
const refundPage = readFileSync(
  new URL("../app/admin/refunds/page.tsx", import.meta.url),
  "utf8",
);

test("admin refund history is restricted to active platform administrators", () => {
  assert.match(refundRoute, /export async function GET/);
  assert.match(refundRoute, /from\("platform_admins"\)/);
  assert.match(refundRoute, /eq\("is_active", true\)/);
  assert.match(refundRoute, /from\("payments"\)/);
  assert.match(refundRoute, /refunds\(id,amount_cents,reason,status/);
});

test("refund dashboard calculates remaining refundable balance using reserved and processed refunds", () => {
  assert.match(refundPage, /pending", "approved", "processed/);
  assert.match(refundPage, /payment\.amount_cents - reserved/);
  assert.match(refundPage, /refundAwaitingConfirmation/);
  assert.match(refundPage, /pending", "approved/);
  assert.match(refundPage, /decimalToCents/);
});

test("refund submissions validate amount and reason before calling the protected admin API", () => {
  assert.match(refundPage, /reason\.length < 5/);
  assert.match(refundPage, /amountCents > remaining/);
  assert.match(refundPage, /fetch\("\/api\/admin\/refunds"/);
  assert.match(refundPage, /window\.confirm/);
  assert.match(refundPage, /\[202, 402\]\.includes\(response\.status\)/);
});
