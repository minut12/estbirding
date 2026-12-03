-- p193b-1_gbif_cell_years.sql
-- P193b-1: compact GBIF history (2016+) for species whose gbif_occurrences rows are cut by the
-- gbif-bulk-refresh page cap. One row per species, 0.05 deg cell, month; yr_mask bit k = year 2016+k.
-- 0.05 deg cells nest exactly in the 0.10 / 0.15 / 0.20 cells used by prob_grid_years and compute-ennustus.
-- Server-only: RLS on with no policies, anon/authenticated revoked; the merge RPC is service_role only.

create table if not exists public.gbif_cell_years (
  species_name text     not null,
  gi           integer  not null,                 -- floor(lat / 0.05)
  gj           integer  not null,                 -- floor(lon / 0.05)
  month        smallint not null check (month between 0 and 11),
  yr_mask      integer  not null default 0,       -- bit k = year 2016 + k
  updated_at   timestamptz not null default now(),
  primary key (species_name, gi, gj, month)
);
alter table public.gbif_cell_years enable row level security;
revoke all on public.gbif_cell_years from anon, authenticated;

create table if not exists public.gbif_backfill_state (
  species_name text     not null,
  taxon_key    bigint   not null,
  year         smallint not null,
  next_offset  integer  not null default 0,
  total        integer,
  rows_seen    integer  not null default 0,
  done         boolean  not null default false,
  last_error   text,
  updated_at   timestamptz not null default now(),
  primary key (species_name, year)
);
alter table public.gbif_backfill_state enable row level security;
revoke all on public.gbif_backfill_state from anon, authenticated;

-- Merge a batch of cell masks: [{species_name, gi, gj, month, yr_mask}, ...]; masks are ORed in.
create or replace function public.gbif_cell_years_merge(p jsonb)
returns integer
language sql
security definer
set search_path = public
as $$
  with x as (
    select species_name, gi, gj, month, bit_or(yr_mask) as yr_mask
    from jsonb_to_recordset(p) as t(species_name text, gi integer, gj integer, month smallint, yr_mask integer)
    group by species_name, gi, gj, month
  ), up as (
    insert into public.gbif_cell_years as g (species_name, gi, gj, month, yr_mask)
    select species_name, gi, gj, month, yr_mask from x
    on conflict (species_name, gi, gj, month)
      do update set yr_mask = g.yr_mask | excluded.yr_mask, updated_at = now()
    returning 1
  )
  select count(*)::integer from up;
$$;
revoke execute on function public.gbif_cell_years_merge(jsonb) from public, anon, authenticated;
grant execute on function public.gbif_cell_years_merge(jsonb) to service_role;

-- Seed the work list: capped species (>= 2500 EE rows, first year after 2016) x years 2016..2026.
insert into public.gbif_backfill_state (species_name, taxon_key, year)
select c.species_name, c.taxon_key, y::smallint
from (
  select g.species_name, k.taxon_key
  from (
    select species_name, count(*) as n, min(extract(year from observed_at))::integer as fy
    from public.gbif_occurrences
    where country_code = 'EE' and lat is not null
    group by species_name
  ) g
  join public.gbif_taxon_keys k using (species_name)
  where g.n >= 2500 and g.fy > 2016 and k.taxon_key is not null
) c
cross join generate_series(2016, 2026) as y
on conflict (species_name, year) do nothing;
