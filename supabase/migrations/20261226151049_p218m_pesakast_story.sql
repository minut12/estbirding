-- P218m: the stories behind the Kogumine achievements (Kristian, 26 Dec 2026): the record day, the path of species, calendar, winter, islands, flocks.
-- get_pesakast_story: only the caller's own records, Premium only. A new function; nothing that exists changes. It is asked for when such a sheet opens.
-- Counts match _pesakast_data: the best day is the first of equal days, records without a species count as records and days.

create or replace function public.get_pesakast_story() returns jsonb
language plpgsql stable security definer set search_path to '' as $f$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  return (
    with b as materialized (
      select * from public._pesakast_records(v_key)
    ), sp as (
      select sp, min(name) as name, min(d) as first_d, bool_and(m in (12, 1, 2)) as winter_only,
             -- A record without a county may be from the mainland, so it does not count as "only on the islands".
             bool_and(coalesce(county in ('Saare maakond', 'Hiiu maakond'), false)) as island_only,
             coalesce(bool_or(county = 'Saare maakond'), false) as saare, coalesce(bool_or(county = 'Hiiu maakond'), false) as hiiu
      from b where sp is not null group by sp
    ), path as (
      select name, first_d, row_number() over (order by first_d, name) as nth, count(*) over () as total from sp
    ), day as (
      select b.d, count(distinct b.sp)::int as species, count(*)::int as records,
             coalesce(jsonb_agg(distinct b.county) filter (where b.county is not null), '[]'::jsonb) as counties
      from b group by b.d
    ), ranked as (
      select day.*, row_number() over (order by species desc, d) as best, row_number() over (order by records desc, d) as busy,
             coalesce(max(species) over (order by d rows between unbounded preceding and 1 preceding), 0) as before
      from day
    ), top as (
      select * from ranked where best = 1 and species > 0
    ), yr as (
      select y, count(*)::int as records, count(distinct d)::int as days, count(distinct sp)::int as species from b group by y
    ), yfirst as (
      select distinct on (y) y, d, name from b where sp is not null order by y, d, name
    ), run as (
      select min(d) as a, max(d) as z, count(*)::int as n
      from (select d, d - (row_number() over (order by d))::int as k from (select distinct d from b) x) y group by k order by 3 desc, 1 limit 1
    ), flock as (
      select distinct on (sp) name, cnt, d, county from b where sp is not null and cnt > 0 order by sp, cnt desc, d
    ), wbird as (
      select sp, count(distinct d)::int as days, count(*) as n from b where sp is not null and m in (12, 1, 2) group by sp
    )
    select jsonb_build_object(
      'day', (select jsonb_build_object('date', t.d, 'species', t.species, 'records', t.records, 'counties', t.counties,
                'birds', (select jsonb_agg(s.name order by s.name) from sp s where s.sp in (select b.sp from b where b.d = t.d)),
                'fresh', coalesce((select jsonb_agg(s.name order by s.name) from sp s where s.first_d = t.d), '[]'::jsonb)) from top t),
      'dayRecords', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', species) order by d) from ranked where species > before), '[]'::jsonb),
      'nextDays', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', species, 'counties', counties) order by best) from ranked where best between 2 and 4 and species > 0), '[]'::jsonb),
      'busyDays', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', records, 'counties', counties) order by busy) from ranked where busy <= 3), '[]'::jsonb),
      'path', coalesce((select jsonb_agg(jsonb_build_object('n', nth, 'name', name, 'date', first_d) order by nth) from path where nth = 1 or nth % 50 = 0 or nth = total), '[]'::jsonb),
      'years', coalesce((select jsonb_agg(jsonb_build_object('year', yr.y, 'records', yr.records, 'days', yr.days, 'species', yr.species, 'bird', f.name, 'date', f.d) order by yr.y)
                         from yr left join yfirst f on f.y = yr.y), '[]'::jsonb),
      'months', coalesce((select jsonb_agg(jsonb_build_object('year', y, 'month', m, 'days', n) order by y, m)
                          from (select y, m, count(distinct d)::int as n from b group by y, m) q), '[]'::jsonb),
      'weekdays', (select jsonb_agg(coalesce(q.n, 0) order by g.w) from generate_series(1, 7) g(w)
                   left join (select extract(isodow from d)::int as w, count(distinct d)::int as n from b group by 1) q on q.w = g.w),
      'streak', (select jsonb_build_object('from', a, 'to', z, 'days', n) from run),
      'winter', jsonb_build_object(
        'months', (select jsonb_agg(coalesce(q.n, 0) order by g.o) from (values (1, 12), (2, 1), (3, 2)) g(o, m)
                   left join (select m, count(distinct sp)::int as n from b group by m) q on q.m = g.m),
        'bird', (select jsonb_build_object('name', sp.name, 'days', w.days) from wbird w join sp on sp.sp = w.sp order by w.days desc, w.n desc, sp.name limit 1),
        'only', coalesce((select jsonb_agg(name order by name) from sp where winter_only), '[]'::jsonb)),
      'islands', (select jsonb_build_object('saare', count(*) filter (where saare), 'hiiu', count(*) filter (where hiiu), 'both', count(*) filter (where saare and hiiu),
                    'only', coalesce(jsonb_agg(name order by name) filter (where island_only), '[]'::jsonb)) from sp),
      'flocks', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'n', cnt, 'date', d, 'county', county) order by cnt desc, d)
                          from (select * from flock order by cnt desc, d limit 5) q), '[]'::jsonb)));
end $f$;
revoke all on function public.get_pesakast_story() from public, anon;
grant execute on function public.get_pesakast_story() to authenticated;
