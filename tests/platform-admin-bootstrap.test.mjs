import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../supabase/migrations/20261216190000_allowlisted_platform_admin_bootstrap.sql", import.meta.url),
  "utf8",
);
const usersApi = await readFile(new URL("../app/api/admin/users/route.ts", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../app/admin/page.tsx", import.meta.url), "utf8");
const usersPage = await readFile(new URL("../app/admin/users/page.tsx", import.meta.url), "utf8");
const loginPage = await readFile(new URL("../app/login/page.tsx", import.meta.url), "utf8");
const landingRoute = await readFile(new URL("../app/api/auth/landing/route.ts", import.meta.url), "utf8");

test("Synexis admin allowlist contains only the four explicitly requested email addresses", () => {
  for (const email of [
    "admin@synexistech.co.zw",
    "info@synexistech.co.zw",
    "cipher@synexistech.co.zw",
    "shelton.moyo@synexistech.co.zw",
  ]) assert.ok(migration.includes(`('${email}')`), `Missing allowlisted email: ${email}`);
  assert.match(migration, /email_confirmed_at is not null/i);
  assert.match(migration, /u\.id = p_user_id/i);
  assert.match(migration, /u\.deleted_at is null/i);
});

test("administrator bootstrap does not create Auth users or alter seller roles", () => {
  assert.doesNotMatch(migration, /auth\.admin\.createUser|insert\s+into\s+auth\.users/i);
  assert.doesNotMatch(migration, /delete\s+from\s+public\.(?:seller_|user_roles)/i);
  assert.doesNotMatch(migration, /update\s+public\.user_roles/i);
  assert.match(migration, /on conflict \(user_id\) do nothing/i);
});

test("allowlist and admin access records remain inaccessible to browser roles", () => {
  assert.match(migration, /alter table public\.platform_admin_email_allowlist enable row level security/i);
  assert.match(migration, /revoke all on public\.platform_admin_email_allowlist from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant select on public\.platform_admin_email_allowlist to service_role/i);
  assert.match(migration, /revoke truncate, references, trigger on all tables in schema public from public, anon, authenticated/i);
  assert.ok(migration.includes("revoke all on public.platform_admins, public.admin_permissions, public.admin_user_permissions, public.admin_audit_logs"));
  assert.match(migration, /grant select, insert, update on public\.platform_admins to service_role/i);
  assert.match(migration, /grant select on public\.profiles, public\.user_roles, public\.seller_applications, public\.seller_members, public\.seller_stores to service_role/i);
  assert.ok(migration.includes("revoke truncate, references, trigger on table public.platform_admins, public.admin_permissions, public.admin_user_permissions, public.admin_audit_logs"));
  assert.match(migration, /revoke all on function public\.set_allowlisted_platform_admin_access\(uuid, uuid, boolean\)[\s\S]*?from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.set_allowlisted_platform_admin_access\(uuid, uuid, boolean\)[\s\S]*?to service_role/i);
});

test("administrator access management is allowlist- and verification-gated in a security definer RPC", () => {
  const start = migration.indexOf("create or replace function public.set_allowlisted_platform_admin_access(");
  const end = migration.indexOf("revoke all on function public.set_allowlisted_platform_admin_access", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const fn = migration.slice(start, end);
  assert.match(fn, /security definer/i);
  assert.match(fn, /set search_path = ''/i);
  assert.match(fn, /platform_admins[\s\S]*?is_active = true/i);
  assert.match(fn, /email_confirmed_at/i);
  assert.match(fn, /platform_admin_email_allowlist/i);
  assert.match(fn, /admin_audit_logs/i);
  assert.match(fn, /administrators cannot deactivate their own account/i);
});

test("verified allowlisted Auth users are promoted by triggers without duplicate admin records", () => {
  assert.match(migration, /after insert on auth\.users/i);
  assert.match(migration, /after update of email, email_confirmed_at on auth\.users/i);
  assert.match(migration, /create or replace function public\.on_auth_user_verified_platform_admin/i);
  assert.match(migration, /admin_user_permissions/i);
  assert.match(migration, /platform_admin_auto_assigned/i);
});

test("admin users API requires an authenticated active platform administrator and uses the protected RPC", () => {
  assert.match(usersApi, /session\.auth\.getUser\(\)/);
  assert.match(usersApi, /platform_admins/);
  assert.match(usersApi, /is_active", true/);
  assert.match(usersApi, /set_allowlisted_platform_admin_access/);
  assert.match(usersApi, /auth\.admin\.listUsers/);
  assert.match(usersApi, /seller_members/);
  assert.match(usersApi, /seller_applications/);
  assert.match(usersApi, /seller_stores/);
  assert.doesNotMatch(usersApi, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
});

test("authenticated accounts land on the public marketplace while privileged APIs enforce access separately", () => {
  assert.match(loginPage, /\/api\/auth\/landing/);
  assert.match(landingRoute, /session\.auth\.getUser\(\)/);
  assert.match(landingRoute, /Every authenticated role enters the same public marketplace/);
  assert.match(landingRoute, /return Response\.json\(\{ destination: "\/" \}/);
  assert.doesNotMatch(landingRoute, /destination: "\/admin"|destination: memberships/);
  assert.match(usersApi, /platform_admins/);
  assert.match(usersApi, /is_active", true/);
});

test("admin migration uses balanced PL/pgSQL dollar-quote delimiters", () => {
  assert.equal(migration.split("as $\ndeclare").length - 1, 0);
  const openings = (migration.split("as $$").length - 1) + (migration.split("do $$").length - 1);
  const closings = migration.split("$$;").length - 1;
  assert.ok(openings > 0);
  assert.equal(openings, closings, "Every PL/pgSQL body must have a matching dollar-quote terminator.");
});

test("admin dashboard exposes user administration and existing moderation workflows", () => {
  assert.match(dashboard, /\/api\/admin\/users/);
  assert.match(dashboard, /\/admin\/seller-applications/);
  assert.match(dashboard, /\/admin\/products/);
  assert.match(usersPage, /platformAdmin/);
  assert.match(usersPage, /isAllowlisted/);
  assert.match(usersPage, /method: "PATCH"/);
});
