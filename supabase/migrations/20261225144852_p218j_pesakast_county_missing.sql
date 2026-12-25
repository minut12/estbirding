-- P218j: what is missing in one county, and where the favourite bird was seen (Kristian, 25 Dec 2026).
-- 1. _pesakast_records: one observer's records with species, rarity and group. Taken out of _pesakast_data unchanged, so both use one list of names.
-- 2. _pesakast_data: reads from it; notes.favouritePlaces = records of the favourite bird per county.
-- 3. An index, so that the species of one county are counted without reading the whole table.
-- 4. get_pesakast_county: species recorded in the county that the user has not seen there, the most recorded ones first. Names only: no places,
--    no observers. The app asks only when the user's history is whole.

set local lock_timeout = '5s';

do $do$
declare
  v_def text := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  v_start int := strpos(v_def, '  with f as (');
  v_b text := E'  ), b as materialized (\n';
  v_end text := E'    where tax.bird\n';
  v_fav text := '    select name, n from sp order by n desc, name limit 1';
  v_note text := '''favourite'', (select name from fav))';
  v_anchor text;
begin
  foreach v_anchor in array array['  with f as (', v_b, v_end, v_fav, v_note] loop
    if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then raise exception 'anchor not found once: %', v_anchor; end if;
  end loop;
  execute 'create or replace function public._pesakast_records(p_observer text)
    returns table(d date, y integer, m integer, county text, cnt integer, sp text, name text, rarity text, prot text, grp text)
    language sql stable security definer set search_path to '''' as $f$' || E'\n'
    || substr(v_def, v_start, strpos(v_def, v_b) - v_start) || E'  )\n'
    || substr(v_def, strpos(v_def, v_b) + length(v_b), strpos(v_def, v_end) + length(v_end) - strpos(v_def, v_b) - length(v_b)) || '$f$';
  v_def := left(v_def, v_start - 1) || E'  with b as materialized (\n    select * from public._pesakast_records(p_observer)\n'
    || substr(v_def, strpos(v_def, v_end) + length(v_end));
  v_def := replace(v_def, v_fav, '    select sp, name, n from sp order by n desc, name limit 1');
  v_def := replace(v_def, v_note, '''favourite'', (select name from fav),
        ''favouritePlaces'', coalesce((select jsonb_agg(jsonb_build_object(''county'', q.county, ''times'', q.n) order by q.county is null, q.n desc, q.county)
            from (select b.county, count(*)::int as n from b where b.sp = (select sp from fav) group by b.county) q), ''[]''::jsonb))');
  execute v_def;
end $do$;
revoke all on function public._pesakast_records(text) from public, anon, authenticated;

create index if not exists idx_elurikkus_obs_county_species on public.elurikkus_observations (county, species_name);

create or replace function public.get_pesakast_county(p_county text, p_period integer default 0) returns jsonb
language plpgsql stable security definer set search_path to '' as $f$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
  v_county text := public.alert_county(p_county);
  v_base text := left(v_county, -length(' maakond'));
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if v_county is null or p_period is null then raise exception 'unknown county or period' using errcode = '22023'; end if;
  return (
    with c as (
      -- Every spelling that alert_county reads as this county; a change there belongs here too. The list lets the index work.
      select lower(o.species_name) as et, count(*) as n from public.elurikkus_observations o
      where o.county = any (array[v_base, v_county, v_base || 'maa', v_base || ' County', v_county || '/' || v_base || ' County', v_base || ' County/' || v_county])
      group by 1
    ), s as (
      select h.species_sci as sci, sum(c.n) as n
      from (select distinct species_sci, lower(et_name) as et from public.hk_species where et_name is not null and species_sci !~ 'sp\.$') h
      join c on c.et = h.et group by h.species_sci
    )
    -- A record without a county may be from here, so its species is not called missing.
    select coalesce(jsonb_agg(x.et_name order by s.n desc, x.et_name), '[]'::jsonb)
    from s cross join lateral (select h.et_name from public.hk_species h
                               where h.species_sci = s.sci and not h.is_subspecies and h.et_name is not null limit 1) x
    where s.sci not in (select r.sp from public._pesakast_records(v_key) r
                        where r.sp is not null and (r.county = v_county or r.county is null) and (p_period = 0 or r.y = p_period)));
end $f$;
revoke all on function public.get_pesakast_county(text, integer) from public, anon;
grant execute on function public.get_pesakast_county(text, integer) to authenticated;