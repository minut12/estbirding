-- P218p: Otsi praegu says when: get_pesakast_targets also sends the best ten days of the next month (from, to) and the sighting days per month.
create or replace function public.get_pesakast_targets() returns jsonb
language plpgsql stable security definer set search_path to '' as $f$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
  v_today date := (now() at time zone 'Europe/Tallinn')::date;
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  return (
    with win as (
      select k, (v_today - make_interval(years => k))::date as a, (v_today - make_interval(years => k))::date + 30 as z from generate_series(1, 10) k
    ), lacks as (
      select r.name_et as name from public.rarity_species r
      where lower(r.name_et) not in (select lower(b.rarity) from public._pesakast_records(v_key) b where b.rarity is not null)
    ), o as materialized (
      select l.name, w.k, x.observed_at as d, x.observed_at - w.a as day, public.alert_county(x.county) as county
      from lacks l cross join win w join public.elurikkus_observations x on x.species_name = l.name and x.observed_at between w.a and w.z
      where x.observed_at <= v_today
    ), t as (
      select name, count(distinct k)::int as years, count(distinct d) as days, count(*) as n from o group by name having count(distinct k) >= 2
    ), c as (
      -- One county only when it stands out: seen there on at least two days, and no other county has as much.
      select name, min(county) as county
      from (select q.*, rank() over (partition by name order by days desc, n desc) as r
            from (select name, county, count(distinct d) as days, count(*) as n from o where county is not null group by 1, 2) q where days >= 2) z
      where r = 1 group by name having count(*) = 1
    ), six as (
      select * from t order by years desc, days desc, name limit 6
    ), best as (
      -- The ten days with the most sighting days; from and to are the first and last of them somebody saw it on. One sighting day is no best time.
      select distinct on (name) name, case when days >= 2 then v_today + a end as from_d, case when days >= 2 then v_today + z end as to_d
      from (select o.name, s, count(distinct o.d) as days, min(o.day) as a, max(o.day) as z
            from generate_series(0, 21) s join o on o.day between s and s + 9 join six on six.name = o.name group by o.name, s) q
      order by name, days desc, s
    ), mon as (
      -- Sighting days in every month of the last ten years.
      select six.name, jsonb_agg(coalesce(p.days, 0) order by m.m) as months
      from six cross join generate_series(1, 12) m(m)
      left join (select x.species_name, extract(month from x.observed_at)::int as m, count(distinct x.observed_at) as days
                 from public.elurikkus_observations x join six on six.name = x.species_name
                 where x.observed_at > (v_today - interval '10 years')::date and x.observed_at <= v_today group by 1, 2) p on p.species_name = six.name and p.m = m.m
      group by six.name
    )
    select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'years', q.years, 'county', c.county,
                    'from', best.from_d, 'to', best.to_d, 'months', mon.months) order by q.years desc, q.days desc, q.name), '[]'::jsonb)
    from six q join best on best.name = q.name join mon on mon.name = q.name left join c on c.name = q.name);
end $f$;
revoke all on function public.get_pesakast_targets() from public, anon;
grant execute on function public.get_pesakast_targets() to authenticated;
