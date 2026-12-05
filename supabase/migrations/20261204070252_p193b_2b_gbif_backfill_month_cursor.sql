-- P193b-2b: month cursor for species-years over GBIF's 10k search offset limit
alter table public.gbif_backfill_state add column if not exists month_cursor smallint;
