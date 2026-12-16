import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261212150000_schedule_reliability_workers.sql", import.meta.url),
  "utf8",
);

test("reliability workers use the existing Supabase Postgres scheduler and HTTP extension", () => {
  assert.match(migration, /create extension if not exists pg_cron/i);
  assert.match(migration, /create extension if not exists pg_net/i);
  assert.match(migration, /create extension if not exists supabase_vault with schema vault/i);
  assert.match(migration, /cron\.schedule\(/i);
  assert.match(migration, /\* \* \* \* \*/);
});

test("expired checkout reservations are released every minute by the database scheduler", () => {
  assert.match(
    migration,
    /fit-district-release-expired-checkouts[\s\S]*?select public\.release_expired_checkout_reservations\(\);/i,
  );
});

test("EcoCash reconciliation uses the existing protected Vercel route and a Vault secret", () => {
  assert.match(migration, /vault\.decrypted_secrets/);
  assert.match(migration, /fit_district_cron_secret/);
  assert.match(migration, /https:\/\/fit-district\.vercel\.app\/api\/cron\/reconcile-ecocash-payments/);
  assert.match(migration, /Authorization/);
  assert.match(migration, /Bearer /);
  assert.match(migration, /invoke_fit_district_payment_reconciliation/);
  assert.doesNotMatch(migration, /Bearer\s+[A-Za-z0-9_-]{20,}/);
});

test("scheduler helper is not executable by public API roles", () => {
  assert.match(
    migration,
    /revoke all on function public\.invoke_fit_district_payment_reconciliation\(\)\s+from public, anon, authenticated, service_role;/i,
  );
});
