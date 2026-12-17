import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await readFile(
  new URL("../app/api/seller/applications/route.ts", import.meta.url),
  "utf8",
);

test("seller application route bootstraps a missing profile from the verified Auth user", () => {
  assert.match(api, /await supabase\.auth\.getUser\(\)/);
  assert.match(api, /createAdminClient\(\)/);
  assert.match(api, /\.from\("profiles"\)\s*\.upsert\(profile, \{ onConflict: "id", ignoreDuplicates: true \}\)/s);
  assert.match(api, /seller_application_profile_bootstrap_failed/);
});

test("seller application route keeps application insertion session-scoped", () => {
  assert.match(api, /supabase\.from\("seller_applications"\)\.insert\(/);
  assert.match(api, /user_id: user\.id/);
});
