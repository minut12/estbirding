-- P212d: Linnukohad best dates, numbers for thin months, protected species by 10 km square.
-- pentad = 5-day period 0..72 of a 365-day year (29 Feb counts as 28 Feb). Visits add up, so 3 pentads in a row = a 15-day window.
create materialized view public.hotspot_species_pentad as
with v as (
  select distinct floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj,
         ((extract(doy from o.observed_at)::int - 1 - (extract(doy from o.observed_at) >= 60 and extract(doy from make_date(extract(year from o.observed_at)::int, 12, 31)) = 366)::int) / 5)::smallint as pentad,
         lower(btrim(o.observer)) as observer, o.observed_at, o.species_name
  from public.elurikkus_observations o
  where o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
    and not exists (select 1 from public.protected_species p where p.name_et = o.species_name)
)
select gi, gj, pentad, species_name, count(*)::int as visits
from v group by gi, gj, pentad, species_name;
create unique index hotspot_species_pentad_pk on public.hotspot_species_pentad (gi, gj, pentad, species_name);

create materialized view public.hotspot_cell_pentad as
select gi, gj, pentad, count(*)::int as visits, array_agg(distinct extract(year from observed_at)::int) as years
from (
  select distinct floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj,
         ((extract(doy from o.observed_at)::int - 1 - (extract(doy from o.observed_at) >= 60 and extract(doy from make_date(extract(year from o.observed_at)::int, 12, 31)) = 366)::int) / 5)::smallint as pentad,
         lower(btrim(o.observer)) as observer, o.observed_at
  from public.elurikkus_observations o
  where o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
) v
group by gi, gj, pentad;
create unique index hotspot_cell_pentad_pk on public.hotspot_cell_pentad (gi, gj, pentad);

-- Protected species near a hotspot: only the fact that a species was reported somewhere in the same fixed square of about 10 x 10 km
-- (0.1 x 0.2 degrees) by at least 2 people in 3 years. No dates, counts or finer place. The squares do not overlap on purpose:
-- overlapping areas could be compared to narrow a bird down to one spot. Most protected records have no coordinates (Elurikkus
-- hides them), so a village name is placed by the ordinary records of the same village; municipality-level names are left out.
create materialized view public.hotspot_area_protected as
with src as (
  select o.species_name, o.lat, o.lon, lower(btrim(o.observer)) as observer, lower(btrim(o.locality)) as loc, lower(btrim(o.county)) as cty,
         p.category
  from public.elurikkus_observations o
  left join public.protected_species p on p.name_et = o.species_name
  where o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
), village as (
  select loc, cty, avg(lat) as lat, avg(lon) as lon
  from src
  where category is null and lat between 57.3 and 59.9 and lon between 21.3 and 28.5
    and loc <> '' and cty <> '' and loc !~ '(vald|linn|maakond|county|parish|estonia)$'
  group by loc, cty
  having max(lat) - min(lat) < 0.12 and max(lon) - min(lon) < 0.24
), placed as (
  select s.species_name, s.category, s.observer, coalesce(s.lat, v.lat) as lat, coalesce(s.lon, v.lon) as lon
  from src s left join village v on s.lat is null and v.loc = s.loc and v.cty = s.cty
  where s.category is not null
)
select floor(lat / 0.1)::int as ai, floor(lon / 0.2)::int as aj, species_name, min(category)::smallint as category
from placed
where lat between 57.3 and 59.9 and lon between 21.3 and 28.5
group by 1, 2, 3
having count(distinct observer) >= 2;
create unique index hotspot_area_protected_pk on public.hotspot_area_protected (ai, aj, species_name);

revoke all on public.hotspot_species_pentad, public.hotspot_cell_pentad, public.hotspot_area_protected from public, anon, authenticated;
analyze public.hotspot_species_pentad;
analyze public.hotspot_cell_pentad;
analyze public.hotspot_area_protected;

create or replace function public.refresh_hotspots()
returns void
language plpgsql
security definer
set search_path = ''
set work_mem = '32MB'
as $$
begin
  refresh materialized view concurrently public.hotspot_species_month;
  refresh materialized view concurrently public.hotspot_cell_month;
  refresh materialized view concurrently public.hotspot_cells;
  refresh materialized view concurrently public.hotspot_species_pentad;
  refresh materialized view concurrently public.hotspot_cell_pentad;
  refresh materialized view concurrently public.hotspot_area_protected;
end;
$$;

-- Up to two 15-day windows with the most expected species in 10 visits. A window needs 10 visits from 2 years; a place needs
-- 12 such windows to compare. The second window is at least 45 days away and within 80% of the best.
create function public.hotspot_best_dates(p_gi int, p_gj int)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with c as (
    select pentad, visits, years from public.hotspot_cell_pentad where gi = p_gi and gj = p_gj
  ), w as (
    select s.p, sum(c.visits)::float8 as v
    from generate_series(0, 72) s(p) join c on (c.pentad - s.p + 73) % 73 < 3
    group by s.p
    having sum(c.visits) >= 10
  ), ok as (
    select w.p, w.v from w
    where (select count(distinct y) from c, unnest(c.years) y where (c.pentad - w.p + 73) % 73 < 3) >= 2
  ), k as (
    select ok.p, ok.v, s.species_name, sum(s.visits)::float8 as k
    from ok join public.hotspot_species_pentad s on s.gi = p_gi and s.gj = p_gj and (s.pentad - ok.p + 73) % 73 < 3
    group by ok.p, ok.v, s.species_name
  ), sc as (
    select p, v, sum(1 - power(1 - least(k / v, 1), 10)) as score from k group by p, v
  ), b1 as (
    select * from sc where (select count(*) from ok) >= 12 order by score desc, v desc, p limit 1
  ), b2 as (
    select sc.* from sc, b1
    where least((sc.p - b1.p + 73) % 73, (b1.p - sc.p + 73) % 73) >= 9 and sc.score >= 0.8 * b1.score
    order by sc.score desc, sc.v desc, sc.p limit 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('from', to_char(date '2025-01-01' + p * 5, 'MM-DD'), 'to', to_char(date '2025-01-01' + p * 5 + 14, 'MM-DD'),
                                               'score', round(score)::int, 'visits', v::int) order by p), '[]'::jsonb)
  from (select * from b1 union all select * from b2) b;
$$;
revoke all on function public.hotspot_best_dates(int, int) from public, anon, authenticated;

-- by_month gains "species" (species seen so far that month); new "best" from hotspot_best_dates
-- and "protected" (names only, from the 10 km square).
create or replace function public.get_hotspot(p_gi int, p_gj int, p_months int[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int[];
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select array_agg(distinct m order by m) into v_months from unnest(p_months) m where m between 1 and 12;
  v_months := coalesce(v_months, array[1,2,3,4,5,6,7,8,9,10,11,12]);

  select jsonb_build_object(
    'gi', h.gi, 'gj', h.gj, 'lat', h.lat, 'lon', h.lon, 'name', h.name, 'county', h.county,
    'observers', h.observers, 'species', h.species, 'months', to_jsonb(v_months),
    'visits', (select coalesce(sum(c.visits), 0) from public.hotspot_cell_month c where c.gi = h.gi and c.gj = h.gj),
    'visits_in_months', (select coalesce(sum(c.visits), 0) from public.hotspot_cell_month c where c.gi = h.gi and c.gj = h.gj and c.month = any (v_months)),
    'by_month', (
      select jsonb_agg(jsonb_build_object('month', g.m, 'visits', coalesce(c.visits, 0),
        'species', (select count(*) from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m),
        'score', case when c.visits >= 10 then (
          select round(sum(1 - power(1 - least(s.visits::float8 / c.visits, 1), 10)))::int
          from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m) end) order by g.m)
      from generate_series(1, 12) g(m)
      left join public.hotspot_cell_month c on c.gi = h.gi and c.gj = h.gj and c.month = g.m),
    'best', public.hotspot_best_dates(h.gi, h.gj),
    'protected', (select coalesce(jsonb_agg(a.species_name order by a.species_name), '[]'::jsonb) from public.hotspot_area_protected a
      where a.ai = floor(h.gi / 2.0)::int and a.aj = floor(h.gj / 4.0)::int),
    'top_species', (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.species_name, 'visits', t.k) order by t.k desc, t.species_name), '[]'::jsonb)
      from (
        select s.species_name, sum(s.visits)::int as k from public.hotspot_species_month s
        where s.gi = h.gi and s.gj = h.gj and s.month = any (v_months)
        group by s.species_name order by k desc, s.species_name limit 20) t)
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;