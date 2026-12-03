-- p193b-3_cron.sql
-- P193b-3: pg_cron jobs for the gbif_cell_years backfill (gbif-bulk-refresh mode "cellyears").
-- Direct net.http_post with a 60 s timeout (m7_call_ef uses 30 s); the webhook secret is read from the vault.
-- budget_ms 40000 keeps one run under the Edge Function CPU limit (~22 GBIF pages per run).

-- 1. Backfill: every minute until gbif_backfill_state has nothing pending (then unschedule this job).
select cron.schedule('gbif-cellyears-backfill', '* * * * *', $job$
  select net.http_post(
    url := 'https://rfjhrosxbaihyrnbmmbl.supabase.co/functions/v1/gbif-bulk-refresh',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'vaatluste_webhook_secret')),
    body := '{"mode":"cellyears","budget_ms":40000}'::jsonb,
    timeout_milliseconds := 60000)
  where exists (select 1 from public.gbif_backfill_state where not done);
$job$);

-- 2. Monthly reset (1st, 02:00 UTC): re-queue the year of last month (current year; previous year in January).
select cron.schedule('gbif-cellyears-reset', '0 2 1 * *', $job$
  select net.http_post(
    url := 'https://rfjhrosxbaihyrnbmmbl.supabase.co/functions/v1/gbif-bulk-refresh',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'vaatluste_webhook_secret')),
    body := jsonb_build_object('mode', 'cellyears', 'budget_ms', 40000,
      'reset_year', extract(year from (now() at time zone 'Europe/Tallinn') - interval '1 month')::int),
    timeout_milliseconds := 60000);
$job$);

-- 3. Monthly catch-up: every minute 02:01-05:59 UTC on the 1st, only while something is pending.
select cron.schedule('gbif-cellyears-monthly', '1-59 2-5 1 * *', $job$
  select net.http_post(
    url := 'https://rfjhrosxbaihyrnbmmbl.supabase.co/functions/v1/gbif-bulk-refresh',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'vaatluste_webhook_secret')),
    body := '{"mode":"cellyears","budget_ms":40000}'::jsonb,
    timeout_milliseconds := 60000)
  where exists (select 1 from public.gbif_backfill_state where not done);
$job$);
