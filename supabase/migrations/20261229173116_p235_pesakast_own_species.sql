-- P235: birds the user has seen in Estonia and never recorded in Elurikkus, added by hand in Pesakast.
-- They count as species, in the bird groups, as protected species and as rarities; not in records, days, counties or years.
-- The minute job must not run with half of this.
select pg_advisory_xact_lock(230230);

create table public.pesakast_own_species (
  user_id uuid not null references auth.users (id) on delete cascade,
  species_sci text not null,
  seen_on date,
  seen_year int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, species_sci),
  check (seen_year between 1900 and 2200),
  check (seen_on is null or extract(year from seen_on) = seen_year)
);
alter table public.pesakast_own_species enable row level security;
revoke all on public.pesakast_own_species from public, anon, authenticated;

-- Which list of added birds a saved answer was counted with; when it differs from the list now, the minute job counts again.
alter table public.pesakast_cache add column own text not null default md5('[]');

-- The birds added by the signed-in user, named and grouped as in _pesakast_records. With only a year known,
-- d is the last day of it (or today), so a recorded sighting of the same year stays the first one. label = what is shown.
create function public._pesakast_own()
returns table (d date, y int, label text, sp text, name text, rarity text, prot text, grp text)
language sql stable security definer set search_path to ''
as $function$
  select coalesce(o.seen_on, least(make_date(o.seen_year, 12, 31), (now() at time zone 'Europe/Tallinn')::date)), o.seen_year,
         coalesce(o.seen_on::text, o.seen_year::text), o.species_sci, h.et_name,
         (select r.name_et from public.rarity_species r where lower(r.name_et) = lower(h.et_name) limit 1),
         (select p.name_et from public.protected_species p where lower(p.name_et) = lower(h.et_name) limit 1),
         public._pesakast_group(split_part(o.species_sci, ' ', 1))
  from public.pesakast_own_species o
  cross join lateral (select s.et_name from public.hk_species s
                      where s.species_sci = o.species_sci and not s.is_subspecies and s.et_name is not null and s.category ~ '^[ABC]' limit 1) h
  where o.user_id = auth.uid()
$function$;

create function public._pesakast_own_list()
returns jsonb language sql stable security definer set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'date', label) order by name), '[]'::jsonb) from public._pesakast_own()
$function$;

-- p_items: [{"name": "Hakk", "date": "2019-04-07"}, {"name": "Kodutuvi", "date": "2018"}]. All are saved or none.
create function public.save_pesakast_own(p_items jsonb)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_today date := (now() at time zone 'Europe/Tallinn')::date;
  x jsonb; v_sci text; v_date text; v_on date; v_year int;
begin
  if public._pesakast_me() is null then raise exception 'no observer name' using errcode = '22023'; end if; -- also raises for everyone without Premium
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 500 then
    raise exception 'give 1 to 500 species' using errcode = '22023';
  end if;
  for x in select e from jsonb_array_elements(p_items) e loop
    select h.species_sci into v_sci from public.hk_species h
    where lower(h.et_name) = lower(btrim(x->>'name')) and not h.is_subspecies and h.category ~ '^[ABC]' and h.species_sci !~ 'sp\.$' limit 1;
    if v_sci is null then raise exception 'unknown species' using errcode = '22023'; end if;
    v_date := x->>'date';
    if v_date ~ '^\d{4}$' then
      v_on := null; v_year := v_date::int;
    elsif v_date ~ '^\d{4}-\d{2}-\d{2}$' and pg_input_is_valid(v_date, 'date') then
      v_on := v_date::date; v_year := extract(year from v_on)::int;
    else
      raise exception 'bad date' using errcode = '22023';
    end if;
    if v_year < 1900 or v_year > extract(year from v_today) or v_on > v_today then raise exception 'bad date' using errcode = '22023'; end if;
    insert into public.pesakast_own_species as o (user_id, species_sci, seen_on, seen_year) values (auth.uid(), v_sci, v_on, v_year)
    on conflict (user_id, species_sci) do update set seen_on = excluded.seen_on, seen_year = excluded.seen_year;
  end loop;
  return public._pesakast_own_list();
end $function$;

create function public.delete_pesakast_own(p_name text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
begin
  perform public._pesakast_me(); -- raises for everyone without Premium
  delete from public.pesakast_own_species o
  where o.user_id = auth.uid() and o.species_sci in (select w.sp from public._pesakast_own() w where lower(w.name) = lower(btrim(p_name)));
  return public._pesakast_own_list();
end $function$;

revoke all on function public._pesakast_own(), public._pesakast_own_list(), public.save_pesakast_own(jsonb), public.delete_pesakast_own(text) from public, anon, authenticated;
grant execute on function public.save_pesakast_own(jsonb), public.delete_pesakast_own(text) to authenticated;

CREATE OR REPLACE FUNCTION public._pesakast_data(p_observer text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with b as materialized (
    select * from public._pesakast_records(p_observer)
  ), own as materialized (
    select * from public._pesakast_own()
  ), every as materialized (
    -- The records and, with n = 0, the birds added by hand.
    select d, y, d::text as label, county, sp, name, rarity, prot, grp, 1 as n from b
    union all select d, y, label, null, sp, name, rarity, prot, grp, 0 from own
  ), sp as (
    -- A species is new in a year only when it was not seen earlier without a record. n = 0: never recorded.
    select sp, min(name) as name, min(grp) as grp, min(prot) as prot, min(d) as first_d, min(d) filter (where n = 1) as record_d,
           case when min(y) = min(y) filter (where n = 1) then min(y) end as new_y, sum(n)::int as n
    from every where sp is not null group by sp
  ), rar as (
    select rarity as name, min(d) as first_d, (array_agg(label order by d, n desc))[1] as label,
           greatest(sum(n), 1)::int as times, greatest(count(distinct d) filter (where n = 1), 1)::int as days,
           -- The county belongs to the first record, so it is not told when the bird was seen earlier without one.
           case when (array_agg(n order by d, n desc))[1] = 1 then (array_agg(county order by d) filter (where county is not null))[1] end as county
    from every where rarity is not null group by rarity
  ), prot as (
    select prot as name, min(d) as first_d from every where prot is not null group by prot
  ), ct as (
    select 0 as period, county, count(distinct sp)::int as n from b where county is not null and sp is not null group by county
    union all
    select y, county, count(distinct sp)::int from b where county is not null and sp is not null group by y, county
  ), best_day as (
    select d, count(distinct sp)::int as n from b where sp is not null group by d order by 2 desc, 1 limit 1
  ), flock as (
    select name, cnt as n from b where cnt is not null and sp is not null order by cnt desc, d limit 1
  ), fav as (
    select sp, name, n from sp where n > 0 order by n desc, name limit 1
  ), streak as (
    select max(n)::int as n from (select count(*) as n from (select y, y - row_number() over (order by y) as k from (select distinct y from b) a) c group by k) s
  ), yr as (
    select y, count(distinct sp)::int as liigid, count(distinct d)::int as paevad, count(distinct m)::int as kuud,
           count(distinct sp) filter (where m = 5)::int as mai, count(distinct rarity)::int as haru
    from b group by y
  ), vals as (
    select 'liigid' as id, 0 as period, (select count(*) from sp)::int as v
    union all select 'vaatlused', 0, (select count(*) from b)::int
    union all select 'paevad', 0, (select count(distinct d) from b)::int
    union all select 'yhelpaeval', 0, coalesce((select n from best_day), 0)
    union all select 'maakonnas', 0, coalesce((select max(n) from ct where period = 0), 0)
    union all select 'ringreis', 0, (select count(*) from ct where period = 0)::int
    union all select 'aastad', 0, coalesce((select n from streak), 0)
    union all select 'talv', 0, (select count(distinct sp) from b where m in (12, 1, 2))::int
    union all select 'saared', 0, (select count(distinct sp) from b where county in ('Saare maakond', 'Hiiu maakond'))::int
    union all select 'parv', 0, coalesce((select n from flock), 0)
    union all select 'isendid', 0, (select least(coalesce(sum(coalesce(cnt, 1)::bigint), 0), 2000000000) from b)::int
    union all select 'isendipaev', 0, (select least(coalesce(max(n), 0), 2000000000) from (select sum(coalesce(cnt, 1)::bigint) as n from b group by d) q)::int
    union all select 'lemmik', 0, coalesce((select n from fav), 0)
    union all select g, 0, (select count(*) from sp where sp.grp = g)::int from unnest(array['hanelised', 'kanalised', 'putid', 'merelinnud', 'haigrud', 'roov', 'ruiklased', 'kahlajad', 'kajakad', 'tiirud', 'tuvid', 'kakud', 'paasud', 'jaalind', 'rahnid', 'lookesed', 'vastrikud', 'kablik', 'karbsenaplased', 'rastad', 'roolinnud', 'lehelinnud', 'tihased', 'ogijad', 'vareslased', 'kuldnokad', 'vindid', 'tsiitsitajad']) g
    union all select 'kaitse', 0, (select count(*) from prot)::int
    union all select 'haruldused', 0, (select count(*) from rar)::int
    union all select 'aastaliigid', y, liigid from yr
    union all select 'aastapaevad', y, paevad from yr
    union all select 'kuud', y, kuud from yr
    union all select 'mai', y, mai from yr
    union all select 'aastaisendid', y, least(sum(coalesce(cnt, 1)::bigint), 2000000000)::int from b group by y
    union all select 'harulaastas', y, haru from yr
    union all select 'uued', yr.y, (select count(*) from sp where sp.new_y = yr.y)::int from yr
  ), mon as materialized (
    select y, m, count(distinct sp)::int as n from b where sp is not null group by y, m
  ), yday as (
    select y, d, count(distinct sp)::int as n,
           row_number() over (partition by y order by count(distinct sp) desc, d) as best,
           row_number() over (partition by y order by d) as nth
    from b where sp is not null group by y, d
  ), moment as (
    -- The picture is the bird the user has recorded least often.
    select q.y, q.best = 1 as is_best, q.nth = 1 as is_first,
           jsonb_build_object('date', q.d, 'species', q.n,
             'counties', coalesce(md.counties, '[]'::jsonb), 'bird', md.bird) as j
    from yday q left join (
      select b.d, jsonb_agg(distinct b.county) filter (where b.county is not null) as counties,
             (array_agg(sp.name order by sp.n, sp.name) filter (where sp.name is not null))[1] as bird
      from b left join sp on sp.sp = b.sp where b.d in (select w.d from yday w where w.best = 1 or w.nth = 1) group by b.d
    ) md on md.d = q.d
    where q.best = 1 or q.nth = 1
  ), ybird as materialized (
    select distinct on (q.y) q.y, jsonb_build_object('name', sp.name, 'days', q.days) as j
    from (select y, sp, count(distinct d)::int as days, count(*) as n from b where sp is not null group by y, sp) q
    join sp on sp.sp = q.sp
    order by q.y, q.days desc, q.n desc, sp.name
  ), ynew as (
    select sp.new_y as y, jsonb_agg(jsonb_build_object('name', sp.name, 'date', sp.record_d,
             'rare', sp.sp in (select b.sp from b where b.sp is not null and b.rarity is not null)) order by sp.record_d desc, sp.name) as j
    from sp where sp.new_y is not null group by sp.new_y
  ), cs as (
    -- A record without a county and a bird added by hand count as another place, so "only here" is never claimed too early.
    select p.period, coalesce(b.county, '') as county, b.sp, count(distinct b.d)::int as days, count(*) as n,
           count(*) over (partition by p.period, b.sp) = 1 and b.sp not in (select own.sp from own where p.period in (0, own.y)) as only_here
    from b cross join lateral (values (0), (b.y)) p(period)
    where b.sp is not null group by p.period, coalesce(b.county, ''), b.sp
  ), cv as (
    select p.period, b.county, min(b.d) as first_d, count(distinct b.d)::int as days
    from b cross join lateral (values (0), (b.y)) p(period)
    where b.sp is not null and b.county is not null group by p.period, b.county
  ), cc as (
    select cs.period, cs.county,
           (array_agg(jsonb_build_object('name', sp.name, 'days', cs.days) order by cs.days desc, cs.n desc, sp.name))[1] as top,
           coalesce(jsonb_agg(sp.name order by sp.name) filter (where cs.only_here), '[]'::jsonb) as only_names
    from cs join sp on sp.sp = cs.sp where cs.county <> '' group by cs.period, cs.county
  )
  select jsonb_build_object(
    'values', (select jsonb_agg(jsonb_build_object('id', id, 'period', period, 'value', v)) from vals),
    'seen', coalesce((select jsonb_object_agg(g, names) from (
        select grp as g, jsonb_agg(name order by first_d, name) as names from sp where grp is not null group by grp
        union all select 'kaitse', jsonb_agg(name order by first_d, name) from prot having count(*) > 0) s), '{}'::jsonb),
    'rarities', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'date', label, 'times', times, 'days', days, 'county', county) order by first_d desc, name) from rar), '[]'::jsonb),
    'counties', coalesce((select jsonb_agg(jsonb_build_object('period', period, 'county', county, 'species', n) order by period, n desc, county) from ct), '[]'::jsonb),
    'years', coalesce((select jsonb_agg(jsonb_build_object('year', yr.y,
        'months', (select jsonb_agg(coalesce(mon.n, 0) order by g.m) from generate_series(1, 12) g(m) left join mon on mon.y = yr.y and mon.m = g.m),
        'best', (select j from moment where moment.y = yr.y and is_best),
        'first', (select j from moment where moment.y = yr.y and is_first),
        'bird', (select j from ybird where ybird.y = yr.y),
        'fresh', coalesce((select j from ynew where ynew.y = yr.y), '[]'::jsonb)) order by yr.y) from yr), '[]'::jsonb),
    'countyCards', coalesce((select jsonb_agg(jsonb_build_object('period', cv.period, 'county', cv.county, 'first', cv.first_d, 'days', cv.days,
        'top', cc.top, 'only', cc.only_names) order by cv.period, cv.county)
        from cv join cc on cc.period = cv.period and cc.county = cv.county), '[]'::jsonb),
    'notes', jsonb_build_object(
        'bestDay', (select d from best_day),
        'topCounty', (select county from ct where period = 0 order by n desc, county limit 1),
        'flock', (select name from flock),
        'favourite', (select name from fav),
        'favouritePlaces', coalesce((select jsonb_agg(jsonb_build_object('county', q.county, 'times', q.n) order by q.county is null, q.n desc, q.county)
            from (select b.county, count(*)::int as n from b where b.sp = (select sp from fav) group by b.county) q), '[]'::jsonb))
  )
$function$;

CREATE OR REPLACE FUNCTION public._pesakast_story()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  return (
    with b as materialized (
      select * from public._pesakast_records(v_key)
    ), own as materialized (
      select * from public._pesakast_own()
    ), sp as (
      -- Where and when exactly a bird added by hand was seen is not known, so it is never "only" somewhere.
      select sp, min(name) as name, min(d) as first_d, bool_and(m in (12, 1, 2)) and sp not in (select own.sp from own) as winter_only,
             -- A record without a county may be from the mainland, so it does not count as "only on the islands".
             bool_and(coalesce(county in ('Saare maakond', 'Hiiu maakond'), false)) and sp not in (select own.sp from own) as island_only,
             coalesce(bool_or(county = 'Saare maakond'), false) as saare, coalesce(bool_or(county = 'Hiiu maakond'), false) as hiiu
      from b where sp is not null group by sp
    ), path as (
      select name, label, row_number() over (order by first_d, name) as nth, count(*) over () as total
      from (select sp, min(name) as name, min(d) as first_d, (array_agg(label order by d, n desc))[1] as label
            from (select sp, name, first_d as d, first_d::text as label, 1 as n from sp union all select sp, name, d, label, 0 from own) q group by sp) l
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
                'fresh', coalesce((select jsonb_agg(s.name order by s.name) from sp s where s.first_d = t.d and not exists (select 1 from own where own.sp = s.sp and own.d < s.first_d)), '[]'::jsonb)) from top t),
      'dayRecords', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', species) order by d) from ranked where species > before), '[]'::jsonb),
      'nextDays', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', species, 'counties', counties) order by best) from ranked where best between 2 and 4 and species > 0), '[]'::jsonb),
      'busyDays', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', records, 'counties', counties) order by busy) from ranked where busy <= 3), '[]'::jsonb),
      'path', coalesce((select jsonb_agg(jsonb_build_object('n', nth, 'name', name, 'date', label) order by nth) from path where nth = 1 or nth % 50 = 0 or nth = total), '[]'::jsonb),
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
end $function$;

CREATE OR REPLACE FUNCTION public.get_pesakast_year(p_year integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if p_year is null then raise exception 'no year' using errcode = '22023'; end if;
  return (
    with b as materialized (
      select * from public._pesakast_records(v_key)
    ), sp as (
      -- Added by hand counts only when it is from an earlier year than the first record.
      select q.sp, min(q.name) as name, coalesce(min(q.d) filter (where q.n = 1 and q.y = q.first_y), min(q.d)) as first_d
      from (select e.*, min(e.y) over (partition by e.sp) as first_y
            from (select b.sp, b.name, b.d, b.y, 1 as n from b where b.sp is not null union all select w.sp, w.name, w.d, w.y, 0 from public._pesakast_own() w) e) q group by q.sp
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
end $function$;

CREATE OR REPLACE FUNCTION public.get_pesakast_targets()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        and lower(r.name_et) not in (select lower(w.rarity) from public._pesakast_own() w where w.rarity is not null)
    ), o as materialized (
      select l.name, w.k, x.observed_at as d, x.observed_at - w.a as day, public.alert_county(x.county) as county
      from lacks l cross join win w join public.elurikkus_observations x on x.species_name = l.name and x.observed_at between w.a and w.z
      where x.observed_at <= v_today and x.individual_count is distinct from 0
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
                 where x.individual_count is distinct from 0 and x.observed_at > (v_today - interval '10 years')::date and x.observed_at <= v_today group by 1, 2) p on p.species_name = six.name and p.m = m.m
      group by six.name
    )
    select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'years', q.years, 'county', c.county,
                    'from', best.from_d, 'to', best.to_d, 'months', mon.months) order by q.years desc, q.days desc, q.name), '[]'::jsonb)
    from six q join best on best.name = q.name join mon on mon.name = q.name left join c on c.name = q.name);
end $function$;

CREATE OR REPLACE FUNCTION public.get_my_pesakast()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text := public._pesakast_me();
  v_key text := lower(v_name);
  v_state text;
  v_rows int := 0;
  v_at timestamptz;
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_out jsonb; v_data jsonb;
begin
  v_out := jsonb_build_object('year', v_year, 'claimFrom', 2026,
    'defs', (select jsonb_agg(jsonb_build_object('id', d.id, 'yearly', d.yearly, 'levels', to_jsonb(d.levels)) order by d.ord) from public._pesakast_defs() d));
  if v_name is null then return v_out || '{"state":"no_name"}'::jsonb; end if;

  -- Both names of the user: starts the fetch, refreshes it after 6 h and takes in finished pages.
  select x.state, x.updated_at into v_state, v_at from public._observer_refresh(v_name) x;
  if v_state = 'invalid_name' then return v_out || '{"state":"invalid_name"}'::jsonb; end if;
  select count(*) into v_rows from public._observer_rows(v_key);

  -- While a long history is read for the first time only the progress is told. nextAt = when it is refreshed at the earliest.
  if not exists (select 1 from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))
                 and f.total > 5000 and f.whole_at is null and f.completed_at is null) then v_data := public._pesakast_answer(v_key); end if;
  if v_data is null then
    return v_out || jsonb_build_object('state', 'loading', 'records', 0, 'progress', public._observer_progress(v_key),
      'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                           order by c.period, c.achievement, c.level)
                          from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb));
  end if;
  return v_out || v_data || jsonb_build_object(
    'state', v_state, 'records', v_rows, 'updatedAt', v_at, 'own', public._pesakast_own_list(),
    -- The numbers of a long history are from before the last change of the added birds; new ones come within a minute or two.
    'counting', exists (select 1 from public.pesakast_cache c where c.user_id = auth.uid() and c.own <> md5(public._pesakast_own_list()::text))
      and (select coalesce(sum(f.total), 0) from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))) > 20000,
    'nextAt', (select min(f.requested_at) + interval '6 hours' from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))),
    'partial', coalesce((select q.partial from public._pesakast_fetch(v_key) q), false),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                         order by c.period, c.achievement, c.level)
                        from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.observer_history_tick()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_who text; u record; v_names text; v_stamp timestamptz; v_began timestamptz := clock_timestamp(); v_story jsonb; v_own text;
begin
  if not pg_try_advisory_xact_lock(230230) then return; end if;
  for v_who in select f.observer from public.elurikkus_observer_fetch f where f.completed_at is null order by f.requested_at loop
    exit when clock_timestamp() > v_began + interval '35 seconds';
    begin
      perform public._observer_advance(v_who, true);
    exception when others then
      -- An answer that cannot be taken in must not stop the others, nor come back every minute.
      raise warning 'observer history %: %', v_who, sqlerrm;
      update public.elurikkus_observer_steps set rid = null, tries = tries + 1 where observer = v_who and rid is not null;
      update public.elurikkus_observer_fetch set rid = null, completed_at = now() where observer = v_who and rid is not null;
    end;
  end loop;
  for u in
    select p.id, lower(btrim(p.elurikkus_observer)) as key from public.profiles p
    where exists (select 1 from public.elurikkus_observer_fetch f where f.wanted and f.total > 5000 and f.completed_at is not null
                  and f.observer in (lower(btrim(p.elurikkus_observer)), lower(btrim(p.elurikkus_observer_alias))))
  loop
    exit when clock_timestamp() > v_began + interval '35 seconds';
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u.id)::text, true);
    select string_agg(k, '|') into v_names from public._observer_keys(u.key) k;
    v_own := md5(public._pesakast_own_list()::text); -- read before counting: a change in between is counted next time
    select max(f.completed_at) into v_stamp from public.elurikkus_observer_fetch f
    where f.observer in (select public._observer_keys(u.key))
    having sum(f.total) > 20000 and bool_and(f.completed_at is not null);
    if v_stamp is not null and not exists (select 1 from public.pesakast_cache c where c.user_id = u.id and c.names = v_names and c.stamp >= v_stamp and c.own = v_own) then
      begin
        v_story := null;
        begin
          v_story := public._pesakast_story();
        exception when others then raise warning 'pesakast story %: %', u.id, sqlerrm; -- also for a user without Premium
        end;
        insert into public.pesakast_cache (user_id, names, stamp, data, story, own) values (u.id, v_names, v_stamp, public._pesakast_data(u.key), v_story, v_own)
        on conflict (user_id) do update set names = excluded.names, stamp = excluded.stamp, data = excluded.data, story = excluded.story, own = excluded.own;
      exception when others then raise warning 'pesakast cache %: %', u.id, sqlerrm;
      end;
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $function$;