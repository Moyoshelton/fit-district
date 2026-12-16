import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const proxy = await readFile(new URL("../lib/supabase/proxy.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/account/change-password/page.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261216193000_require_synexis_admin_password_rotation.sql", import.meta.url), "utf8");
const rlsMigration = await readFile(new URL("../supabase/migrations/20261216194500_password_rotation_status_rls.sql", import.meta.url), "utf8");
test("proxy checks the user's own server-owned password-change requirement and blocks protected requests", () => {
  assert.match(proxy, /user_password_change_requirements/);
  assert.match(proxy, /\/account\/change-password/);
  assert.match(proxy, /NextResponse\.json/);
  assert.match(proxy, /status: 503/);
});
test("password-change page requires a strong matching password and uses Supabase Auth updateUser", () => {
  assert.match(page, /password\.length < 12/);
  assert.match(page, /password !== confirmPassword/);
  assert.match(page, /auth\.updateUser\(\{ password \}\)/);
  assert.match(page, /user_password_change_requirements/);
});
test("database clears the requirement only after the Auth password hash changes", () => {
  assert.match(migration, /after update of encrypted_password on auth\.users/i);
  assert.match(migration, /new\.encrypted_password is distinct from old\.encrypted_password/i);
  assert.match(migration, /delete from public\.user_password_change_requirements/i);
  for (const email of ["cipher@synexistech.co.zw", "shelton.moyo@synexistech.co.zw", "admin@synexistech.co.zw", "info@synexistech.co.zw"]) assert.ok(migration.includes(email));
});
test("only the signed-in user can read their own password-change flag", () => {
  assert.match(rlsMigration, /for select[\s\S]*to authenticated[\s\S]*using \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(rlsMigration, /drop function if exists public\.current_user_must_change_password/);
});
