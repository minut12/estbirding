-- P189d_prob_grid_years.sql
-- P189d Toenaosuse kaart: years-based measure. Effort = years with real birding in a cell and month.
-- A cell-month-year counts when at least 3 distinct species were recorded there (drops lone notable
-- records). compute-ennustus ORs in the species' own years, so a real record of this species always counts.
-- Sources: elurikkus_observations + gbif_occurrences (EE, GBIF 1 January placeholder dates dropped), since 2016.
-- yr_mask bit k = year 2016 + k. month = 0..11. gi = floor(lat / size), gj = floor(lon / size)
-- (lat/lon are double precision in both tables, identical to Math.floor in the EF).
-- Build takes about 15 s. Leaves prob_grid_effort (P189a) and ennustus_cell_effort (P184) untouched.
-- Apply only after Kristian's go. Then commit this file byte-identical under supabase/migrations/.

create materialized view if not exists public.prob_grid_years as
with pts as (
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
), cmy as (
  select s.sz,
         floor(p.lat / s.sz)::int             as gi,
         floor(p.lon / s.sz)::int             as gj,
         extract(month from p.d)::int - 1     as month,
         extract(year from p.d)::int          as yr,
         count(distinct p.species_name)       as nsp
  from pts p
  cross join (values (0.10::float8), (0.15::float8), (0.20::float8)) as s(sz)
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

-- Server-side only (compute-ennustus uses the service role).
revoke all on public.prob_grid_years from anon, authenticated;
grant select on public.prob_grid_years to service_role;

-- Daily refresh at 03:25 UTC: after prob-grid-effort-refresh (03:20), before m7-ennustus (04:00).
select cron.schedule(
  'prob-grid-years-refresh',
  '25 3 * * *',
  $$refresh materialized view concurrently public.prob_grid_years$$
);
