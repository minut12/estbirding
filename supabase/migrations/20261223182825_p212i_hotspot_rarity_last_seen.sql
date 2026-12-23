-- P212i: the date a rarity was last seen at the place (the same 3x3 cells, any month), as "last" in hotspot_rarities.
drop materialized view public.hotspot_rarity_month;
create materialized view public.hotspot_rarity_month as
with o as (
  select species_name, observed_at::date as d, lat, lon from public.gbif_occurrences
  where country_code = 'EE' and species_name <> 'Mustvares'
  union all
  select species_name, observed_at::date, lat, lon from public.elurikkus_observations
)
select floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj, o.species_name, extract(month from o.d)::smallint as month,
       array_agg(distinct extract(year from o.d)::int) as years, count(distinct o.d)::int as days, max(o.d) as last_date
from o join public.rarity_species r on r.name_et = o.species_name
where o.d >= date '2016-01-01' and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
  and not exists (select 1 from public.protected_species p where p.name_et = o.species_name)
group by 1, 2, 3, 4;
create unique index hotspot_rarity_month_pk on public.hotspot_rarity_month (gi, gj, species_name, month);
revoke all on public.hotspot_rarity_month from public, anon, authenticated;
analyze public.hotspot_rarity_month;

create or replace function public.hotspot_rarities(p_gi int, p_gj int, p_months int[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with r as (
    select species_name, month, years, days, last_date from public.hotspot_rarity_month
    where gi between p_gi - 1 and p_gi + 1 and gj between p_gj - 1 and p_gj + 1
  ), y as (
    select r.species_name, count(distinct u.y)::int as years
    from r cross join lateral unnest(r.years) u(y) where r.month = any (p_months)
    group by r.species_name having count(distinct u.y) >= 2
  ), half as (
    select distinct on (species_name) species_name, half
    from (select species_name, case when month <= 7 then 1 else 2 end as half, sum(days) as days from r where month = any (p_months) group by 1, 2) x
    order by species_name, days desc, half
  ), m as (
    select month, count(*)::int as n
    from (select r.month, r.species_name from r cross join lateral unnest(r.years) u(y) group by 1, 2 having count(distinct u.y) >= 2) x
    group by month
  )
  select jsonb_build_object(
    'list', (select coalesce(jsonb_agg(jsonb_build_object('name', y.species_name, 'years', y.years, 'from', s.from_md, 'to', s.to_md,
                                                          'last', (select max(r.last_date) from r where r.species_name = y.species_name))
                                       order by y.years desc, y.species_name), '[]'::jsonb)
             from y join half using (species_name) left join public.hotspot_rarity_season s on s.species_name = y.species_name and s.half = half.half),
    'by_month', (select jsonb_agg(coalesce(m.n, 0) order by g.k) from generate_series(1, 12) g(k) left join m on m.month = g.k));
$$;