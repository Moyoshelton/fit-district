# FIT DISTRICT database migration workflow

## Current position

The existing Supabase project is the only database target. Its migration history records:

- `20261210220610_fit_district_mvp_seller_catalogue_access`

The matching baseline SQL file is missing from this repository. Later migrations in this branch are not yet applied to the live project. Do not create a replacement project, branch, local PostgreSQL instance, or Docker database.

## Recover the already-applied baseline without changing production

The original SQL for the baseline is missing from the GitHub repository and its branches. Recover the original source rather than inventing a migration from incomplete information.

1. Check Shelton's original development workspace and any saved SQL files for `20261210220610_fit_district_mvp_seller_catalogue_access.sql`.
2. Check the Supabase Dashboard SQL Editor query history for the original initial-setup script. If found, save that exact SQL as the baseline file below.
3. If the original script cannot be recovered, use a read-only catalog-based schema export from the SQL Editor. The export must cover the existing `public` schema objects, constraints, indexes, functions, triggers, RLS policies and grants, but must not export customer rows. Review the generated SQL before committing it.

Save the recovered source as:

```text
supabase/migrations/20261210220610_fit_district_mvp_seller_catalogue_access.sql
```

The version and name must exactly match the existing migration-history row. Do not add a new timestamp for this baseline, and do not edit the remote migration history.

The repository is configured for the Supabase CLI. Once the baseline file is recovered, authenticate and link the existing project using its project reference from the Supabase Dashboard URL (not the organisation ID):

```bash
npx supabase login
npx supabase link --project-ref <FIT_DISTRICT_PROJECT_REF>
npx supabase migration list
```

Confirm that the local and remote histories both recognise the baseline version. Do not run `supabase db push`, `supabase db reset`, `supabase db pull`, or `supabase db dump` for this recovery step: those workflows can invoke Docker, and this project explicitly avoids Docker and local PostgreSQL.
## Ordered migrations awaiting final integration

Once the baseline file has been recovered and reviewed, the feature branch's migration order is:

1. `20261210220610_fit_district_mvp_seller_catalogue_access.sql` — existing production baseline, to be recovered from the schema-only dump.
2. `20261211000000_enforce_product_review_workflow.sql`
3. `20261211010000_transactional_checkout_and_inventory.sql`
4. `20261212140000_seller_catalogue_pricing_backend.sql`
5. `20261212150000_schedule_reliability_workers.sql`
6. `20261213000000_seller_operations_and_finance.sql` — seller application review/provisioning, fulfilment history and transitions, finance ledger, commission configuration, refund allocation, settlement and payout controls.

The new migrations remain unapplied until implementation, code review and final integration preparation are complete. Preserve every existing production record. Never reset the existing project.

## Scheduled reliability secret

Before the final scheduling migration is applied:

- Set a high-entropy `CRON_SECRET` in the Vercel production environment.
- Store the exact same value in Supabase Dashboard → Database → Vault under the unique name `fit_district_cron_secret`.
- Do not commit the secret or share it in chat.

The scheduling migration enables the existing Supabase Postgres `pg_cron`, `pg_net` and `supabase_vault` extensions. It schedules expired-checkout release and EcoCash transaction reconciliation every minute without adding a separate scheduler service.

## Final integration gate

Only after all code and CI checks are green:

1. Review the recovered baseline and all five incremental migrations as one ordered chain.
2. Confirm the Vault secret and Vercel `CRON_SECRET` are configured.
3. Apply the reviewed migrations to the existing Supabase project.
4. Run controlled integration tests using clearly identified synthetic accounts and records.
5. Verify checkout, stock reservation/release, EcoCash success/failure/pending outcomes, refunds, seller catalogue and image management.
6. Keep the Draft PR open until the complete journey is verified; merge only after final approval.

No step in this runbook authorises production changes during development.

## Read-only schema discovery when the baseline migration file is unavailable

The original baseline migration source is not available in this repository. Do not fabricate it or apply the incremental migrations out of order. To continue application development without waiting for the original file, run `supabase/diagnostics/read-only-marketplace-schema-inventory.sql` in the existing Supabase project's SQL Editor.

The script reads PostgreSQL catalog metadata only. It returns column definitions, constraints, RLS state and policies, triggers, and relevant function definitions for seller applications, stores, memberships, seller orders, customer orders, payments, refunds and inventory. It does not read customer records or execute workflow functions, and it makes no database changes.

Use the output to verify the exact seller application approval path, allowed seller-order transitions, settlement-related objects, required columns and function signatures before implementing any write operations. Do not apply migrations or alter production data as part of this discovery step.
