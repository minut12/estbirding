-- p193b_4_gbif_cell_years_in_years_measure.sql
-- P193b-4: the full GBIF history in gbif_cell_years feeds the years measure.
--  1. gbif_backfill_state.completed_at (trigger): a species counts as complete once every year has
--     finished at least once; the monthly reset clears done but not completed_at.
--  2. gbif_cell_years_for(species, size): the species' own years rolled up from 0.05 deg to 0.10/0.15/0.20
--     cells as one jsonb array [[gi, gj, month, yr_mask], ...]; [] until the species is complete.
--     service_role only (compute-ennustus).
--  3. prob_grid_years (birding years per cell and month) also counts gbif_cell_years, same >= 3 species rule.
-- Apply only after Kristian's go. Then commit this file byte-identical under supabase/migrations/.

alter table public.gbif_backfill_state add column if not exists completed_at timestamptz;
update public.gbif_backfill_state set completed_at = updated_at where done and completed_at is null;

create or replace function public.gbif_backfill_state_completed()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.done and new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end
$$;
revoke execute on function public.gbif_backfill_state_completed() from public, anon, authenticated;

drop trigger if exists gbif_backfill_state_completed on public.gbif_backfill_state;
create trigger gbif_backfill_state_completed
  before insert or update on public.gbif_backfill_state
  for each row execute function public.gbif_backfill_state_completed();

create or replace function public.gbif_cell_years_for(p_species text, p_size numeric)
returns jsonb
language sql
stable
set search_path = public
as $$
  with k as (
    select round(p_size / 0.05)::int as k
  ), ok as (
    select count(*) > 0 and bool_and(completed_at is not null) as ok
    from public.gbif_backfill_state
    where species_name = p_species
  ), agg as (
    select c.gi / k.k as gi, c.gj / k.k as gj, c.month, bit_or(c.yr_mask) as yr_mask
    from public.gbif_cell_years c, k, ok
    where ok.ok and k.k in (2, 3, 4) and c.species_name = p_species
    group by 1, 2, 3
  )
  select coalesce(jsonb_agg(jsonb_build_array(gi, gj, month, yr_mask) order by gi, gj, month), '[]'::jsonb)
  from agg;
$$;
revoke execute on function public.gbif_cell_years_for(text, numeric) from public, anon, authenticated;
grant execute on function public.gbif_cell_years_for(text, numeric) to service_role;

-- prob_grid_years: same definition as P189d plus gbif_cell_years. Cron 'prob-grid-years-refresh' (03:25 UTC)
-- refreshes it by name and is left unchanged.
drop materialized view if exists public.prob_grid_years;
create materialized view public.prob_grid_years as
with sizes as (
  select sz from (values (0.10::float8), (0.15::float8), (0.20::float8)) as s(sz)
), pts as (
  select species_name, lat, lon, observed_at as d
  from public.elurikkus_observations
  where lat between 57.3 and 59.9 and lon between 21.3 and 28.5
    and observed_at >= date '2016-01-01'
  union all
  select species_name, lat, lon, observed_at
  from public.gbif_occurrences
  where country_code = 'EE'
    and lat between 57.3 and 59.9 and lon between 21.3 and 28.5
    and observed_at >= date '2016-01-01'
    and not (extract(month from observed_at) = 1 and extract(day from observed_at) = 1)
), u as (
  select s.sz,
         floor(p.lat / s.sz)::int             as gi,
         floor(p.lon / s.sz)::int             as gj,
         extract(month from p.d)::int - 1     as month,
         extract(year from p.d)::int          as yr,
         p.species_name
  from pts p
  cross join sizes s
  union all
  select s.sz,
         c.gi / round(s.sz / 0.05)::int       as gi,
         c.gj / round(s.sz / 0.05)::int       as gj,
         c.month::int                         as month,
         2016 + b.k                           as yr,
         c.species_name
  from public.gbif_cell_years c
  cross join sizes s
  cross join generate_series(0, 15) as b(k)
  where c.yr_mask & (1 << b.k) <> 0
), cmy as (
  select sz, gi, gj, month, yr, count(distinct species_name) as nsp
  from u
  group by 1, 2, 3, 4, 5
)
select sz::numeric(3,2)              as cell_size,
       gi,
       gj,
       month::smallint               as month,
       bit_or(1 << (yr - 2016))      as yr_mask,
       count(*)::smallint            as years
from cmy
where nsp >= 3
group by 1, 2, 3, 4;

create unique index if not exists prob_grid_years_pk
  on public.prob_grid_years (cell_size, gi, gj, month);

revoke all on public.prob_grid_years from anon, authenticated;
grant select on public.prob_grid_years to service_role;
