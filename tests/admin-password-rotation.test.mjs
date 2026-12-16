import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const proxy = await readFile(new URL("../lib/supabase/proxy.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/account/change-password/page.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261216193000_require_synexis_admin_password_rotation.sql", import.meta.url), "utf8");
test("proxy checks the server-owned password-change requirement and blocks protected requests", () => {
  assert.match(proxy, /current_user_must_change_password/);
  assert.match(proxy, /\/account\/change-password/);
  assert.match(proxy, /NextResponse\.json/);
});
test("password-change page requires a strong matching password and uses Supabase Auth updateUser", () => {
  assert.match(page, /password\.length < 12/);
  assert.match(page, /password !== confirmPassword/);
  assert.match(page, /auth\.updateUser\(\{ password \}\)/);
  assert.match(page, /current_user_must_change_password/);
});
test("database clears the requirement only after the Auth password hash changes", () => {
  assert.match(migration, /after update of encrypted_password on auth\.users/i);
  assert.match(migration, /new\.encrypted_password is distinct from old\.encrypted_password/i);
  assert.match(migration, /delete from public\.user_password_change_requirements/i);
  for (const email of ["cipher@synexistech.co.zw", "shelton.moyo@synexistech.co.zw", "admin@synexistech.co.zw", "info@synexistech.co.zw"]) assert.ok(migration.includes(email));
});
