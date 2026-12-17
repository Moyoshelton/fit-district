import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../supabase/migrations/20261217000000_seller_application_permissions.sql", import.meta.url),
  "utf8",
);
const api = await readFile(
  new URL("../app/api/seller/applications/route.ts", import.meta.url),
  "utf8",
);

test("authenticated sellers can read their own applications and insert only application details", () => {
  assert.match(migration, /grant select on table public\.seller_applications, public\.seller_members to authenticated/i);
  assert.match(
    migration,
    /grant insert\s*\(\s*user_id,\s*business_name,\s*description,\s*contact_email,\s*contact_phone\s*\)\s*on table public\.seller_applications to authenticated/is,
  );
  assert.match(migration, /revoke insert, update, delete on table public\.seller_applications\s+from anon, authenticated/i);
  assert.doesNotMatch(migration, /grant\s+insert\s*\([^)]*(?:status|application_status|store_id|reviewed_by|reviewed_at|rejection_reason)/is);
});

test("database prevents duplicate active applications but permits a rejected seller to reapply", () => {
  assert.match(migration, /create unique index if not exists seller_applications_one_active_per_user_idx/i);
  assert.match(migration, /where status in \('pending', 'approved', 'suspended'\)/i);
});

test("duplicate application submissions return a conflict instead of a generic server error", () => {
  assert.match(api, /error\\?\\.code === "23505"/);
  assert.match(api, /status: 409/);
});
