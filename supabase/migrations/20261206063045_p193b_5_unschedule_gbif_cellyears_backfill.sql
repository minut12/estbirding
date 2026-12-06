-- P193b-5: the one-off gbif_cell_years backfill is complete (1705/1705, 5 Dec 23:26 UTC).
-- Remove its every-minute cron. The monthly refresh jobs (gbif-cellyears-reset, gbif-cellyears-monthly) stay.
select cron.unschedule('gbif-cellyears-backfill');
