import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await readFile(new URL("../app/api/seller/applications/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../components/SellPageClient.tsx", import.meta.url), "utf8");
const route = await readFile(new URL("../app/sell/page.tsx", import.meta.url), "utf8");

test("seller application endpoint requires authentication and derives identity from the session", () => {
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /user_id:\s*user\.id/);
  assert.match(api, /contact_email:\s*user\.email/);
  assert.match(api, /status: 401/);
});

test("seller application endpoint bounds input and validates each field", () => {
  assert.match(api, /8_192/);
  assert.match(api, /businessName\.length < 2/);
  assert.match(api, /businessName\.length > 120/);
  assert.match(api, /description\.length < 20/);
  assert.match(api, /description\.length > 2_000/);
  assert.match(api, /phone\.length < 7/);
  assert.match(api, /phone\.length > 32/);
});

test("seller application form submits through the server endpoint", () => {
  assert.match(page, /fetch\("\/api\/seller\/applications"/);
  assert.doesNotMatch(page, /from\("seller_applications"\)\.insert/);
  assert.match(route, /alternates: \{ canonical: "\/sell" \}/);
});
