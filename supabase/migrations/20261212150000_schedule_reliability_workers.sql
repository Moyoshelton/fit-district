-- FIT DISTRICT scheduled reliability workers.
-- Uses the existing Supabase Postgres instance; no external scheduler or new
-- infrastructure is required. The Vercel route secret is stored in Supabase
-- Vault and is never committed to this repository.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
grant execute on all functions in schema cron to postgres;
grant usage on schema net to postgres;
grant execute on all functions in schema net to postgres;

create or replace function public.invoke_fit_district_payment_reconciliation()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cron_secret text;
begin
  select ds.decrypted_secret
    into v_cron_secret
    from vault.decrypted_secrets ds
   where ds.name = 'fit_district_cron_secret'
   limit 1;

  if v_cron_secret is null or pg_catalog.btrim(v_cron_secret) = '' then
    raise warning 'FIT DISTRICT payment reconciliation is not invoked: Vault secret fit_district_cron_secret is not configured.';
    return;
  end if;

  perform net.http_get(
    url := 'https://fit-district.vercel.app/api/cron/reconcile-ecocash-payments',
    headers := pg_catalog.jsonb_build_object(
      'Authorization',
      'Bearer ' || v_cron_secret
    ),
    timeout_milliseconds := 30000
  );
end;
$$;

revoke all on function public.invoke_fit_district_payment_reconciliation()
  from public, anon, authenticated, service_role;

-- Replace jobs by stable name so this migration remains safely re-runnable.
do $$
declare
  v_job_id bigint;
begin
  select j.jobid into v_job_id
    from cron.job j
   where j.jobname = 'fit-district-release-expired-checkouts';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  select j.jobid into v_job_id
    from cron.job j
   where j.jobname = 'fit-district-reconcile-ecocash-payments';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'fit-district-release-expired-checkouts',
    '* * * * *',
    'select public.release_expired_checkout_reservations();'
  );

  perform cron.schedule(
    'fit-district-reconcile-ecocash-payments',
    '* * * * *',
    'select public.invoke_fit_district_payment_reconciliation();'
  );
end;
$$;
