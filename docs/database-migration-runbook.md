# FIT DISTRICT database migration workflow

## Current position

The existing Supabase project is the only database target. Its migration history records:

- `20261210220610_fit_district_mvp_seller_catalogue_access`

The matching baseline SQL file is missing from this repository. Later migrations in this branch are not yet applied to the live project. Do not create a replacement project, branch, local PostgreSQL instance, or Docker database.

## Recover the already-applied baseline without changing production

Run these commands from the repository root on a machine with the Supabase CLI available:

```bash
npx supabase login
npx supabase link --project-ref <FIT_DISTRICT_PROJECT_REF>
npx supabase db dump --linked --schema public --file /tmp/fit-district-public-schema.sql
```

Get the project reference from the existing FIT DISTRICT project's Supabase dashboard URL. Do not use the organisation ID as the project reference.

The dump is schema-only; it must not contain customer rows. Review it and use it as the source for the already-applied baseline file:

```text
supabase/migrations/20261210220610_fit_district_mvp_seller_catalogue_access.sql
```

The version and name must exactly match the existing migration-history row. Do not add a new timestamp for this baseline, and do not edit the remote migration history.

After the file is added, run the read-only migration status command:

```bash
npx supabase migration list
```

Confirm that the local and remote histories both recognise the baseline version. Do not run `supabase db push`, `supabase db reset`, or any migration-apply command during this recovery step.

## Ordered migrations awaiting final integration

Once the baseline file has been recovered and reviewed, the feature branch's migration order is:

1. `20261210220610_fit_district_mvp_seller_catalogue_access.sql` — existing production baseline, to be recovered from the schema-only dump.
2. `20261211000000_enforce_product_review_workflow.sql`
3. `20261211010000_transactional_checkout_and_inventory.sql`
4. `20261212140000_seller_catalogue_pricing_backend.sql`
5. `20261212150000_schedule_reliability_workers.sql`

The new migrations remain unapplied until implementation, code review and final integration preparation are complete. Preserve every existing production record. Never reset the existing project.

## Scheduled reliability secret

Before the final scheduling migration is applied:

- Set a high-entropy `CRON_SECRET` in the Vercel production environment.
- Store the exact same value in Supabase Vault under `fit_district_cron_secret`.
- Do not commit the secret or share it in chat.

The scheduling migration uses the existing Supabase Postgres `pg_cron` and `pg_net` extensions. It schedules expired-checkout release and EcoCash transaction reconciliation every minute without adding a separate scheduler service.

## Final integration gate

Only after all code and CI checks are green:

1. Review the recovered baseline and all four pending migrations as one ordered chain.
2. Confirm the Vault secret and Vercel `CRON_SECRET` are configured.
3. Apply the reviewed migrations to the existing Supabase project.
4. Run controlled integration tests using clearly identified synthetic accounts and records.
5. Verify checkout, stock reservation/release, EcoCash success/failure/pending outcomes, refunds, seller catalogue and image management.
6. Keep the Draft PR open until the complete journey is verified; merge only after final approval.

No step in this runbook authorises production changes during development.
