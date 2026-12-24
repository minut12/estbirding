-- P218h: Pesakast, numbers for the "Sinu linnuaasta" page and the county game map.
-- 1. years: species per month, best day, first day, the bird seen on most days and the species new in life, per year.
-- 2. countyCards: first visit, days, the bird seen on most days and the species seen only in that county, for the career (0) and each year.
-- Counties are the smallest place. countyCards and the picture of a day never name a protected species: those are only
-- counted (onlyHidden), and topHidden says that one was seen on more days than top.
-- Everything that _pesakast_data already returns stays as it is.

set local lock_timeout = '5s';

do $x$
declare
  d text := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  a1 constant text := E'\n  )\n  select jsonb_build_object(\n    ''values'',';
  b1 constant text := $s$
  ), mon as (
    select y, m, count(distinct sp)::int as n from b where sp is not null group by y, m
  ), yday as (
    select y, d, count(distinct sp)::int as n,
           row_number() over (partition by y order by count(distinct sp) desc, d) as best,
           row_number() over (partition by y order by d) as nth
    from b where sp is not null group by y, d
  ), moment as (
    -- The picture is the bird the user has recorded least often, never a protected one.
    select q.y, q.best = 1 as is_best, q.nth = 1 as is_first,
           jsonb_build_object('date', q.d, 'species', q.n,
             'counties', coalesce((select jsonb_agg(distinct b.county) from b where b.d = q.d and b.county is not null), '[]'::jsonb),
             'bird', (select sp.name from b join sp on sp.sp = b.sp where b.d = q.d and sp.prot is null order by sp.n, sp.name limit 1)) as j
    from yday q where q.best = 1 or q.nth = 1
  ), ybird as (
    select distinct on (q.y) q.y, jsonb_build_object('name', sp.name, 'days', q.days) as j
    from (select y, sp, count(distinct d)::int as days, count(*) as n from b where sp is not null group by y, sp) q
    join sp on sp.sp = q.sp
    order by q.y, q.days desc, q.n desc, sp.name
  ), ynew as (
    select sp.first_y as y, jsonb_agg(jsonb_build_object('name', sp.name, 'date', sp.first_d,
             'rare', exists (select 1 from b where b.sp = sp.sp and b.rarity is not null)) order by sp.first_d desc, sp.name) as j
    from sp group by sp.first_y
  ), cs as (
    -- A record without a county counts as another place, so "only here" is never claimed too early.
    select p.period, coalesce(b.county, '') as county, b.sp, count(distinct b.d)::int as days, count(*) as n,
           count(*) over (partition by p.period, b.sp) = 1 as only_here
    from b cross join lateral (values (0), (b.y)) p(period)
    where b.sp is not null group by p.period, coalesce(b.county, ''), b.sp
  ), cv as (
    select p.period, b.county, min(b.d) as first_d, count(distinct b.d)::int as days
    from b cross join lateral (values (0), (b.y)) p(period)
    where b.sp is not null and b.county is not null group by p.period, b.county
  ), cc as (
    select cs.period, cs.county,
           (array_agg(jsonb_build_object('name', sp.name, 'days', cs.days) order by cs.days desc, cs.n desc, sp.name) filter (where sp.prot is null))[1] as top,
           coalesce(max(cs.days) filter (where sp.prot is not null) > coalesce(max(cs.days) filter (where sp.prot is null), 0), false) as top_hidden,
           coalesce(jsonb_agg(sp.name order by sp.name) filter (where cs.only_here and sp.prot is null), '[]'::jsonb) as only_names,
           count(*) filter (where cs.only_here and sp.prot is not null)::int as only_hidden
    from cs join sp on sp.sp = cs.sp where cs.county <> '' group by cs.period, cs.county
  )
  select jsonb_build_object(
    'values',$s$;
  a2 constant text := E'\n    ''notes'', jsonb_build_object(';
  b2 constant text := $s$
    'years', coalesce((select jsonb_agg(jsonb_build_object('year', yr.y,
        'months', (select jsonb_agg(coalesce(mon.n, 0) order by g.m) from generate_series(1, 12) g(m) left join mon on mon.y = yr.y and mon.m = g.m),
        'best', (select j from moment where moment.y = yr.y and is_best),
        'first', (select j from moment where moment.y = yr.y and is_first),
        'bird', (select j from ybird where ybird.y = yr.y),
        'fresh', coalesce((select j from ynew where ynew.y = yr.y), '[]'::jsonb)) order by yr.y) from yr), '[]'::jsonb),
    'countyCards', coalesce((select jsonb_agg(jsonb_build_object('period', cv.period, 'county', cv.county, 'first', cv.first_d, 'days', cv.days,
        'top', cc.top, 'topHidden', cc.top_hidden, 'only', cc.only_names, 'onlyHidden', cc.only_hidden) order by cv.period, cv.county)
        from cv join cc on cc.period = cv.period and cc.county = cv.county), '[]'::jsonb),
    'notes', jsonb_build_object($s$;
begin
  if length(d) - length(replace(d, a1, '')) <> length(a1) then raise exception 'P218h: anchor 1 in _pesakast_data'; end if;
  if length(d) - length(replace(d, a2, '')) <> length(a2) then raise exception 'P218h: anchor 2 in _pesakast_data'; end if;
  execute replace(replace(d, a1, b1), a2, b2);
end $x$;