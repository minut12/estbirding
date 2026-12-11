-- P197e (2026-12-11): leaves out Elurikkus behaviour codes n (nest) and X (Kristian, 11 Dec: not a live bird)
-- everywhere: first spring record, winter count, weekly counts. Otherwise identical to P197d.
-- P197d (2026-12-11): adds "fid" = Elurikkus occurrence id (sub_id) of the first spring record,
-- for the "ava Elurikkuses" link. Otherwise identical to P197a.
-- P197a (2026-12-09): one source for Kevadränne (panel, sidebar, raport).
-- Replaces the 3-in-7 threshold of get_species_spring_arrivals and the winter
-- heuristic of get_elurikkus_spring_arrivals. Both stay until P197b/c are released.
--
-- Rules (Kristian, 9 Dec 2026):
--   * Winter window = 1 Dec (p_year-1) .. end of February p_year (Rariliin-style).
--   * A species with any record 1 Dec .. 31 Jan is a wintering species.
--     - Its first spring record is the first February record that follows a gap of
--       21+ days with no record of that species; otherwise its first record from 1 March.
--     - Records in the winter window before that date are its winter records.
--   * A species with no Dec-Jan record: its first record from 1 Feb is its first spring record.
--   * Weekly record counts (Randeajad week numbering, weeks 1..26 of p_year) let the client
--     and the raport find this year's peak week inside the usual randeaeg.
--
-- Payload: { "y": 2026, "s": { "<species>": {
--     "w":  winter records (int, 0 when not wintering),
--     "wl": last winter record 'YYYY-MM-DD' | null,
--     "f":  first spring record 'YYYY-MM-DD' | null,
--     "fp": locality of that record | null,  "fc": county | null,  "fo": observer | null,
--     "fid": Elurikkus occurrence id of that record (elurikkus.ee/app/occurrences/occurrence/<fid>) | null,
--     "wk": [records in week 1, ..., week 26] } } }
-- jsonb (not setof) so PostgREST row caps cannot truncate it. p_year null = current year, Europe/Tallinn.

create or replace function public.get_kevadranne_v2(p_year integer default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $function$
  with y as (
    select coalesce(p_year, extract(year from (now() at time zone 'Europe/Tallinn'))::int) as yr
  ),
  b as (
    select yr,
           make_date(yr - 1, 12, 1) as w0,   -- winter start
           make_date(yr, 2, 1)      as feb,  -- Dec-Jan presence ends
           make_date(yr, 3, 1)      as mar,  -- winter window ends
           make_date(yr, 7, 1)      as y1    -- season ends
    from y
  ),
  days as (
    select o.species_name as sp, o.observed_at as d, count(*)::int as n
    from public.elurikkus_observations o, b
    where o.observed_at >= b.w0 and o.observed_at < b.y1 and o.species_name <> ''
      and coalesce(o.behavior, '') not in ('n', 'X')
    group by 1, 2
  ),
  gaps as (
    select sp, d, n, lag(d) over (partition by sp order by d) as prev_d
    from days
  ),
  sp as (
    select g.sp,
           bool_or(g.d < b.feb) as dj,
           min(g.d) filter (where g.d >= b.feb and g.d < b.mar
                              and (g.prev_d is null or g.d - g.prev_d > 21)) as feb_gap,
           min(g.d) filter (where g.d >= b.feb) as first_from_feb,
           min(g.d) filter (where g.d >= b.mar) as first_from_mar
    from gaps g, b
    group by g.sp
  ),
  arr as (
    select s.sp,
           case when not s.dj then s.first_from_feb
                else coalesce(s.feb_gap, s.first_from_mar) end as f
    from sp s
  ),
  win as (
    select d.sp, sum(d.n)::int as w, max(d.d) as wl
    from days d join sp s using (sp) join arr a using (sp), b
    where s.dj and d.d < b.mar and (a.f is null or d.d < a.f)
    group by d.sp
  ),
  first_rec as (
    select distinct on (o.species_name)
           o.species_name as sp, o.locality, o.county, o.observer, o.sub_id
    from arr a
    join public.elurikkus_observations o on o.species_name = a.sp and o.observed_at = a.f
     and coalesce(o.behavior, '') not in ('n', 'X')
    order by o.species_name, o.observed_dt nulls last, o.id
  ),
  wk as (
    select d.sp, least(26, ((extract(doy from d.d)::int - 1) / 7) + 1) as k, sum(d.n)::int as n
    from days d, b
    where d.d >= make_date(b.yr, 1, 1)
    group by 1, 2
  ),
  wka as (
    select s.sp, jsonb_agg(coalesce(wk.n, 0) order by g.k) as arr
    from sp s cross join generate_series(1, 26) as g(k)
    left join wk on wk.sp = s.sp and wk.k = g.k
    group by s.sp
  )
  select jsonb_build_object(
    'y', (select yr from b),
    's', coalesce(jsonb_object_agg(a.sp, jsonb_build_object(
           'w',  coalesce(w.w, 0),
           'wl', w.wl,
           'f',  a.f,
           'fp', fr.locality,
           'fc', fr.county,
           'fo', fr.observer,
           'fid', fr.sub_id,
           'wk', wka.arr)), '{}'::jsonb))
  from arr a
  left join win w using (sp)
  left join first_rec fr using (sp)
  join wka using (sp);
$function$;

revoke all on function public.get_kevadranne_v2(integer) from public;
grant execute on function public.get_kevadranne_v2(integer) to anon, authenticated, service_role;
