-- P218n: the year page and Haruldused of Pesakast (Kristian, 26 Dec 2026). Two new read-only functions, Premium only; nothing that exists changes.
-- get_pesakast_year: one year of the caller's own records: every day, the species count against the year before, the four seasons and what is not seen yet.
-- get_pesakast_targets: rarities the caller lacks that others have recorded in the next 30 days of the year, in how many of the last ten years and in which county.

create or replace function public.get_pesakast_year(p_year int) returns jsonb
language plpgsql stable security definer set search_path to '' as $f$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if p_year is null then raise exception 'no year' using errcode = '22023'; end if;
  return (
    with b as materialized (
      select * from public._pesakast_records(v_key)
    ), sp as (
      select sp, min(name) as name, min(d) as first_d from b where sp is not null group by sp
    ), nth as (
      select sp, name, first_d, row_number() over (order by first_d, name) as n from sp
    ), ys as (
      select y, sp, min(d) as first_d, count(distinct d)::int as days from b where sp is not null and y in (p_year, p_year - 1) group by y, sp
    ), race as (
      select y, first_d, sum(count(*)) over (partition by y order by first_d)::int as n from ys group by y, first_d
    ), day as (
      select b.d, count(distinct b.sp)::int as n, count(distinct b.sp) filter (where sp.first_d = b.d)::int as fresh
      from b left join sp on sp.sp = b.sp where b.y = p_year group by b.d
    ), se as (
      select case when b.m in (12, 1, 2) then 'talv' when b.m <= 5 then 'kevad' when b.m <= 8 then 'suvi' else 'sygis' end as id, b.d, b.sp, sp.name, sp.first_d
      from b left join sp on sp.sp = b.sp where b.y = p_year
    ), bird as (
      -- The bird seen on most days; when no bird was seen on two days, a species seen for the first time ever goes first.
      select distinct on (id) id, name, days, fresh
      from (select id, name, count(distinct d)::int as days, count(*) as n, bool_or(first_d = d) as fresh from se where sp is not null group by id, sp, name) q
      order by id, days desc, (days = 1 and fresh) desc, n desc, name
    )
    select jsonb_build_object(
      'year', p_year,
      'days', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', n, 'fresh', fresh) order by d) from day), '[]'::jsonb),
      'race', coalesce((select jsonb_agg(jsonb_build_object('date', first_d, 'n', n) order by first_d) from race where y = p_year), '[]'::jsonb),
      'before', coalesce((select jsonb_agg(jsonb_build_object('date', first_d, 'n', n) order by first_d) from race where y = p_year - 1), '[]'::jsonb),
      'seasons', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'species', q.species, 'days', q.days, 'fresh', q.fresh,
                    'bird', bird.name, 'birdDays', bird.days, 'birdFresh', coalesce(bird.fresh, false)))
                  from (select id, count(distinct sp)::int as species, count(distinct d)::int as days, count(distinct sp) filter (where first_d = d)::int as fresh from se group by id) q
                  left join bird on bird.id = q.id), '[]'::jsonb),
      'numbers', coalesce((select jsonb_object_agg(name, n) from nth where extract(year from first_d) = p_year), '{}'::jsonb),
      'rare', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'date', d, 'county', county) order by d, name)
                        from (select distinct on (rarity) rarity as name, d, county from b where y = p_year and rarity is not null order by rarity, d, county) q), '[]'::jsonb),
      'flock', (select jsonb_build_object('name', name, 'n', cnt, 'date', d, 'county', county) from b where y = p_year and sp is not null and cnt > 1 order by cnt desc, d, name limit 1),
      'missed', coalesce((select jsonb_agg(jsonb_build_object('name', sp.name, 'days', o.days) order by o.days desc, sp.name)
                          from ys o join sp on sp.sp = o.sp
                          where o.y = p_year - 1 and not exists (select 1 from ys t where t.y = p_year and t.sp = o.sp)), '[]'::jsonb)));
end $f$;
revoke all on function public.get_pesakast_year(int) from public, anon;
grant execute on function public.get_pesakast_year(int) to authenticated;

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
      select l.name, w.k, x.observed_at as d, public.alert_county(x.county) as county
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
    )
    select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'years', q.years, 'county', c.county) order by q.years desc, q.days desc, q.name), '[]'::jsonb)
    from (select * from t order by years desc, days desc, name limit 6) q left join c on c.name = q.name);
end $f$;
revoke all on function public.get_pesakast_targets() from public, anon;
grant execute on function public.get_pesakast_targets() to authenticated;
