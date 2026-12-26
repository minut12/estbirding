-- P225a: how popular a place is on Linnukohad. Different observers per year, the average of the last 3 years,
-- for every place (kind 'cell', about 5 km) and every circle (kind 'spot', about 300 m, only with 3+ observers).
-- Protected species are left out, so the numbers say nothing about them.
-- level: 2 = the busiest 3%, 1 = the rest of the busiest 10%, 0 = the others. Rebuilt every night by refresh_hotspot_areas().

create materialized view public.hotspot_popularity as
with t as (
  select (now() at time zone 'Europe/Tallinn')::date as d0
), r as materialized ( -- group first, clean the names after
  select floor(o.lat / 0.0025)::int as a, floor(o.lon / 0.005)::int as b, o.observer,
         case when o.observed_at >= t.d0 - interval '1 year' then 0 when o.observed_at >= t.d0 - interval '2 years' then 1 else 2 end as y
  from public.elurikkus_observations o cross join t
  where o.observer is not null and o.observed_at >= t.d0 - interval '3 years'
    and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.species_name not in (select p.name_et from public.protected_species p)
  group by 1, 2, 3, 4
), e as (
  select distinct a, b, lower(btrim(observer)) as ob, y from r
), c as (
  select 'spot' as kind, a as x, b as y, count(*) / 3.0 as n from e group by a, b having count(distinct ob) >= 3
  union all
  select 'cell', gi, gj, count(*) / 3.0
  from (select distinct floor(a / 20.0)::int as gi, floor(b / 10.0)::int as gj, ob, y from e) q
  group by gi, gj having count(distinct ob) >= 5
), k as (
  select c.*, percent_rank() over (partition by kind order by n) as pr from c
)
select kind, x, y, greatest(round(n), 1)::int as per_year, (case when pr >= 0.97 then 2 when pr >= 0.9 then 1 else 0 end)::smallint as level from k;

create unique index hotspot_popularity_pk on public.hotspot_popularity (kind, x, y);
revoke all on public.hotspot_popularity from public, anon, authenticated;

create or replace function public.refresh_hotspot_areas()
returns void
language plpgsql
security definer
set search_path = ''
set work_mem = '32MB'
as $$
begin
  refresh materialized view concurrently public.hotspot_area_protected;
  refresh materialized view concurrently public.hotspot_area_species;
  refresh materialized view concurrently public.hotspot_area_trips;
  refresh materialized view concurrently public.hotspot_municipality_protected;
  refresh materialized view concurrently public.hotspot_rarity_month;
  refresh materialized view concurrently public.hotspot_rarity_season;
  refresh materialized view concurrently public.hotspot_spots;
  refresh materialized view concurrently public.hotspot_spot_species;
  refresh materialized view concurrently public.hotspot_spot_protected;
  refresh materialized view concurrently public.hotspot_popularity;
end;
$$;

create or replace function public.hotspot_spots_of(p_gi int, p_gj int, p_months int[], p_admin boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with s as (
    select row_number() over (order by a, b) - 1 as i, x.* from (
      select a, b, lat, lon, (select sum(visits[m]) from unnest(p_months) m) as v from public.hotspot_spots
      where a between p_gi * 20 and p_gi * 20 + 19 and b between p_gj * 10 and p_gj * 10 + 9) x
    where v > 0
  ), k as (
    select x.species_name, s.i, sum(x.k) as k from s join public.hotspot_spot_species x on x.a = s.a and x.b = s.b
    where x.month = any (p_months) group by 1, 2
  ), sp as (
    select k.species_name, jsonb_agg(jsonb_build_array(k.i, k.k) order by k.k desc, k.i) as at, sum(k.k) as n from k group by 1
  ), pr as (
    select species_name, a, b, avg(lat) as lat, avg(lon) as lon, sum(k) as k from public.hotspot_spot_protected
    where p_admin and a between p_gi * 20 and p_gi * 20 + 19 and b between p_gj * 10 and p_gj * 10 + 9 and month = any (p_months) group by 1, 2, 3
  )
  select jsonb_build_object(
    'spots', (select coalesce(jsonb_agg(jsonb_build_array(s.lat, s.lon, s.v, p.per_year, p.level) order by s.i), '[]'::jsonb)
              from s left join public.hotspot_popularity p on p.kind = 'spot' and p.x = s.a and p.y = s.b),
    'species', (select coalesce(jsonb_agg(jsonb_build_object('name', sp.species_name, 'h', h.habitat, 'at', sp.at) order by sp.n desc, sp.species_name), '[]'::jsonb)
                from sp left join public.species_habitat h on h.name_et = sp.species_name))
    || case when p_admin then jsonb_build_object('protected', (
      select coalesce(jsonb_agg(jsonb_build_object('name', x.species_name, 'at', x.at) order by x.species_name), '[]'::jsonb)
      from (select species_name, jsonb_agg(jsonb_build_array(round(lat::numeric, 5), round(lon::numeric, 5), k) order by k desc) as at from pr group by 1) x)) else '{}'::jsonb end;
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
                       'visits', visits, 'species', species, 'score', score, 'rank', rnk,
                       'per_year', (select p.per_year from public.hotspot_popularity p where p.kind = 'cell' and p.x = ranked.gi and p.y = ranked.gj))
    order by raw desc, gi, gj), '[]'::jsonb))
  into v_out from ranked;
  return v_out;
end;
$$;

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
    'observers', h.observers, 'popularity', (select jsonb_build_array(p.per_year, p.level) from public.hotspot_popularity p where p.kind = 'cell' and p.x = h.gi and p.y = h.gj), 'months', to_jsonb(v_months),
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
      from (select * from top where pct is not null order by pct desc, species_name limit 20) t),
    'municipality', (
      select jsonb_build_object('name', m.name, 'species', (
        select coalesce(jsonb_agg(p.species_name order by p.species_name), '[]'::jsonb) from public.hotspot_municipality_protected p
        where p.municipality = m.name
          and not exists (select 1 from public.hotspot_area_protected a where a.ai = v_ai and a.aj = v_aj and a.species_name = p.species_name)))
      from public.hotspot_municipality m where m.gi = h.gi and m.gj = h.gj),
    'rarities', public.hotspot_rarities(h.gi, h.gj, v_months),
    'spots', public.hotspot_spots_of(h.gi, h.gj, v_months, public.has_role(auth.uid(), 'admin'))
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;
