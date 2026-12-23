-- P212e: protected species count in the Linnukohad numbers, and the species list shows shares of trips.
-- Everything about protected species is kept and used only per fixed 10 km square (see P212d), so every hotspot of a square gets the
-- same addition. Cell-level protected counts would leak: a place with few species could be compared with its own species list.
-- Records without coordinates (about 90%) go to the squares the same observer visited that day (same village first), split evenly.
create materialized view public.hotspot_area_species as
with src as materialized (
  select o.species_name, lower(btrim(o.observer)) as observer, o.observed_at, coalesce(lower(btrim(o.locality)), '') as loc,
         p.category, floor(o.lat / 0.1)::int as ai, floor(o.lon / 0.2)::int as aj
  from public.elurikkus_observations o
  left join public.protected_species p on p.name_et = o.species_name
  where o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
    and (o.lat is null or (o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5))
), trips as materialized (
  select distinct observer, observed_at, loc, ai, aj from src where ai is not null
), exact as (
  select distinct species_name, observer, observed_at, ai, aj from src where category is not null and ai is not null
), blurred as (
  select distinct s.species_name, s.observer, s.observed_at, s.loc
  from src s
  where s.category is not null and s.ai is null
    and not exists (select 1 from exact e where e.species_name = s.species_name and e.observer = s.observer and e.observed_at = s.observed_at)
), matched as (
  select b.species_name, b.observer, b.observed_at, t.ai, t.aj, (t.loc = b.loc and b.loc <> '') as same,
         bool_or(t.loc = b.loc and b.loc <> '') over (partition by b.species_name, b.observer, b.observed_at) as any_same
  from blurred b join trips t using (observer, observed_at)
), spread as (
  select distinct species_name, observer, observed_at, ai, aj from matched where same or not any_same
), weighted as (
  select species_name, observed_at, ai, aj, 1::float8 as k from exact
  union all
  select species_name, observed_at, ai, aj, 1::float8 / count(*) over (partition by species_name, observer, observed_at) from spread
)
select w.ai, w.aj, extract(month from observed_at)::smallint as month,
       ((extract(doy from observed_at)::int - 1 - (extract(doy from observed_at) >= 60 and extract(doy from make_date(extract(year from observed_at)::int, 12, 31)) = 366)::int) / 5)::smallint as pentad,
       w.species_name, sum(k) as k
from weighted w join public.hotspot_area_protected a on a.ai = w.ai and a.aj = w.aj and a.species_name = w.species_name
group by 1, 2, 3, 4, 5;
create unique index hotspot_area_species_pk on public.hotspot_area_species (ai, aj, month, pentad, species_name);

-- Trips per square: the base for the shares.
create materialized view public.hotspot_area_trips as
select ai, aj, month, pentad, count(*)::int as visits
from (
  select distinct floor(o.lat / 0.1)::int as ai, floor(o.lon / 0.2)::int as aj, extract(month from o.observed_at)::smallint as month,
         ((extract(doy from o.observed_at)::int - 1 - (extract(doy from o.observed_at) >= 60 and extract(doy from make_date(extract(year from o.observed_at)::int, 12, 31)) = 366)::int) / 5)::smallint as pentad,
         lower(btrim(o.observer)) as observer, o.observed_at
  from public.elurikkus_observations o
  where o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
) v
group by ai, aj, month, pentad;
create unique index hotspot_area_trips_pk on public.hotspot_area_trips (ai, aj, month, pentad);

revoke all on public.hotspot_area_species, public.hotspot_area_trips from public, anon, authenticated;
analyze public.hotspot_area_species;
analyze public.hotspot_area_trips;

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
  refresh materialized view concurrently public.hotspot_area_species;
  refresh materialized view concurrently public.hotspot_area_trips;
end;
$$;

create or replace function public.hotspot_best_dates(p_gi int, p_gj int)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with c as (
    select pentad, visits, years from public.hotspot_cell_pentad where gi = p_gi and gj = p_gj
  ), w as (
    select g.p, sum(c.visits)::float8 as v
    from generate_series(0, 72) g(p) join c on (c.pentad - g.p + 73) % 73 < 3
    group by g.p
    having sum(c.visits) >= 10
  ), ok as (
    select w.p, w.v from w
    where (select count(distinct y) from c, unnest(c.years) y where (c.pentad - w.p + 73) % 73 < 3) >= 2
  ), r as (
    select ok.p, sum(s.visits) / ok.v as r
    from ok join public.hotspot_species_pentad s on s.gi = p_gi and s.gj = p_gj and (s.pentad - ok.p + 73) % 73 < 3
    group by ok.p, ok.v, s.species_name
    union all
    select ok.p, sum(s.k) / t.v
    from ok
    cross join lateral (
      select sum(a.visits)::float8 as v from public.hotspot_area_trips a
      where a.ai = floor(p_gi / 2.0)::int and a.aj = floor(p_gj / 4.0)::int and (a.pentad - ok.p + 73) % 73 < 3) t
    join public.hotspot_area_species s on s.ai = floor(p_gi / 2.0)::int and s.aj = floor(p_gj / 4.0)::int and (s.pentad - ok.p + 73) % 73 < 3
    group by ok.p, t.v, s.species_name
  ), sc as (
    select r.p, ok.v, sum(1 - power(1 - least(r.r, 1), 10)) as score from r join ok using (p) group by r.p, ok.v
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

create or replace function public.get_hotspots(p_months int[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int[];
  v_n int;
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select array_agg(distinct m order by m) into v_months from unnest(p_months) m where m between 1 and 12;
  v_months := coalesce(v_months, array[1,2,3,4,5,6,7,8,9,10,11,12]);
  v_n := least(50, 10 * cardinality(v_months));

  with cells as (
    select gi, gj, sum(visits)::int as visits
    from public.hotspot_cell_month where month = any (v_months)
    group by gi, gj having sum(visits) >= v_n
  ), sq as (
    select ai, aj, sum(visits)::float8 as v from public.hotspot_area_trips where month = any (v_months) group by ai, aj
  ), prot as (
    select s.ai, s.aj, count(*)::int as species, sum(1 - power(1 - least(s.k / sq.v, 1), v_n)) as raw
    from (select ai, aj, species_name, sum(k) as k from public.hotspot_area_species where month = any (v_months) group by ai, aj, species_name) s
    join sq using (ai, aj)
    group by s.ai, s.aj
  ), own as (
    select s.gi, s.gj, c.visits, count(*)::int as species, sum(1 - power(1 - least(s.k / c.visits, 1), v_n)) as raw
    from (select gi, gj, species_name, sum(visits)::float8 as k from public.hotspot_species_month where month = any (v_months) group by gi, gj, species_name) s
    join cells c using (gi, gj)
    group by s.gi, s.gj, c.visits
  ), scored as (
    select o.gi, o.gj, h.lat, h.lon, h.name, h.county, o.visits, o.species + coalesce(p.species, 0) as species,
           round(o.raw + coalesce(p.raw, 0))::int as score, o.raw + coalesce(p.raw, 0) as raw
    from own o join public.hotspot_cells h using (gi, gj)
    left join prot p on p.ai = floor(o.gi / 2.0)::int and p.aj = floor(o.gj / 4.0)::int
    where h.observers >= 5
  ), firsts as (
    select *, row_number() over (partition by name, county order by raw desc, gi, gj) as same_place from scored
  ), ranked as (
    select *, case when same_place = 1 then row_number() over (partition by (same_place = 1) order by raw desc, gi, gj) end as rnk from firsts
  )
  select jsonb_build_object('months', to_jsonb(v_months), 'n', v_n, 'places', coalesce(jsonb_agg(
    jsonb_build_object('gi', gi, 'gj', gj, 'lat', lat, 'lon', lon, 'name', name, 'county', county,
                       'visits', visits, 'species', species, 'score', score, 'rank', rnk)
    order by raw desc, gi, gj), '[]'::jsonb))
  into v_out from ranked;
  return v_out;
end;
$$;

-- Species numbers include protected species: the total adds the square's species, a month adds how many of them that many trips would meet.
-- top_species and protected: "pct" = share of trips in the chosen months (null = not seen then); for protected species ("area" = true)
-- it is the share for the whole 10 km square.
create or replace function public.get_hotspot(p_gi int, p_gj int, p_months int[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int[];
  v_ai int := floor(p_gi / 2.0)::int;
  v_aj int := floor(p_gj / 4.0)::int;
  v_trips int;
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select array_agg(distinct m order by m) into v_months from unnest(p_months) m where m between 1 and 12;
  v_months := coalesce(v_months, array[1,2,3,4,5,6,7,8,9,10,11,12]);
  select coalesce(sum(visits), 0) into v_trips from public.hotspot_cell_month where gi = p_gi and gj = p_gj and month = any (v_months);

  with pm as ( -- share of the square's trips per month
    select s.month, s.species_name, sum(s.k) / t.v as r
    from public.hotspot_area_species s
    join (select month, sum(visits)::float8 as v from public.hotspot_area_trips where ai = v_ai and aj = v_aj group by month) t using (month)
    where s.ai = v_ai and s.aj = v_aj
    group by s.month, s.species_name, t.v
  ), top as (
    select species_name, sum(visits) * 100.0 / nullif(v_trips, 0) as pct, false as area
    from public.hotspot_species_month where gi = p_gi and gj = p_gj and month = any (v_months) group by species_name
    union all
    select s.species_name, least(sum(s.k) * 100 / (select sum(visits) from public.hotspot_area_trips where ai = v_ai and aj = v_aj and month = any (v_months)), 100)::numeric, true
    from public.hotspot_area_species s where s.ai = v_ai and s.aj = v_aj and s.month = any (v_months)
    group by s.species_name
  )
  select jsonb_build_object(
    'gi', h.gi, 'gj', h.gj, 'lat', h.lat, 'lon', h.lon, 'name', h.name, 'county', h.county,
    'observers', h.observers, 'months', to_jsonb(v_months),
    'species', h.species + (select count(*) from public.hotspot_area_protected a where a.ai = v_ai and a.aj = v_aj),
    'visits', (select coalesce(sum(c.visits), 0) from public.hotspot_cell_month c where c.gi = h.gi and c.gj = h.gj),
    'visits_in_months', v_trips,
    'by_month', (
      select jsonb_agg(jsonb_build_object('month', g.m, 'visits', coalesce(c.visits, 0),
        'species', (select count(*) from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m)
                   + coalesce((select round(sum(1 - power(1 - least(pm.r, 1), c.visits)))::int from pm where pm.month = g.m), 0),
        'score', case when c.visits >= 10 then round(
          (select sum(1 - power(1 - least(s.visits::float8 / c.visits, 1), 10)) from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m)
          + coalesce((select sum(1 - power(1 - least(pm.r, 1), 10)) from pm where pm.month = g.m), 0))::int end) order by g.m)
      from generate_series(1, 12) g(m)
      left join public.hotspot_cell_month c on c.gi = h.gi and c.gj = h.gj and c.month = g.m),
    'best', public.hotspot_best_dates(h.gi, h.gj),
    'protected', (
      select coalesce(jsonb_agg(jsonb_build_object('name', a.species_name, 'pct', round(t.pct)::int) order by t.pct desc nulls last, a.species_name), '[]'::jsonb)
      from public.hotspot_area_protected a left join top t on t.area and t.species_name = a.species_name
      where a.ai = v_ai and a.aj = v_aj),
    'top_species', (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.species_name, 'pct', round(t.pct)::int, 'area', t.area) order by t.pct desc, t.species_name), '[]'::jsonb)
      from (select * from top where pct is not null order by pct desc, species_name limit 20) t)
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;