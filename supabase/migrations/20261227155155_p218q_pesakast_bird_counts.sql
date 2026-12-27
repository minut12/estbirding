-- P218q: bird counts in Pesakast: three achievements (isendid, isendipaev, aastaisendid) bring it to 50 achievements and 200 levels.
-- get_pesakast_birds tells their stories. A record without a count is one bird.
do $do$
declare
  v_defs text := pg_get_functiondef('public._pesakast_defs()'::regprocedure);
  v_data text := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  v_last text := '(47, ''harulaastas'', true, array[1, 3, 6, 10])';
  v_parv text := '    union all select ''parv'', 0, coalesce((select n from flock), 0)';
  v_mai text := '    union all select ''mai'', y, mai from yr';
begin
  if strpos(v_defs, v_last) = 0 or strpos(v_data, v_parv) = 0 or strpos(v_data, v_mai) = 0 or strpos(v_data, 'isendid') > 0 then
    raise exception 'the functions are not the expected ones';
  end if;
  execute replace(v_defs, v_last, v_last || ',
    (48, ''isendid'', false, array[1000, 10000, 50000, 200000]),
    (49, ''isendipaev'', false, array[100, 500, 2500, 10000]),
    (50, ''aastaisendid'', true, array[500, 2500, 10000, 50000])');
  v_data := replace(v_data, v_parv, v_parv || '
    union all select ''isendid'', 0, (select least(coalesce(sum(coalesce(cnt, 1)::bigint), 0), 2000000000) from b)::int
    union all select ''isendipaev'', 0, (select least(coalesce(max(n), 0), 2000000000) from (select sum(coalesce(cnt, 1)::bigint) as n from b group by d) q)::int');
  v_data := replace(v_data, v_mai, v_mai || '
    union all select ''aastaisendid'', y, least(sum(coalesce(cnt, 1)::bigint), 2000000000)::int from b group by y');
  execute v_data;
end $do$;

-- p_year 0 = all years. Only the caller's own records; the county is the smallest place.
create function public.get_pesakast_birds(p_year int default 0) returns jsonb
language plpgsql stable security definer set search_path to '' as $f$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if p_year is null then raise exception 'no year' using errcode = '22023'; end if;
  return (
    with b as materialized (
      select r.*, coalesce(r.cnt, 1)::bigint as n from public._pesakast_records(v_key) r where p_year = 0 or r.y = p_year
    ), day as (
      select d, sum(n) as n, count(distinct sp)::int as species, array_agg(distinct county order by county) filter (where county is not null) as counties
      from b group by d order by 2 desc, d limit 5
    ), top as (
      select d from day order by n desc, d limit 1
    )
    select jsonb_build_object(
      'year', p_year,
      'birds', coalesce((select sum(n) from b), 0),
      'records', (select count(*) from b),
      'species', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'n', n, 'times', times) order by n desc, name)
                           from (select min(name) as name, sum(n) as n, count(*) as times from b where sp is not null group by sp having sum(n) > 0 order by 2 desc, 1 limit 5) q), '[]'::jsonb),
      'months', (select jsonb_agg(coalesce((select sum(b.n) from b where b.m = g.m), 0) order by g.m) from generate_series(1, 12) g(m)),
      'days', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'n', n, 'species', species, 'counties', to_jsonb(coalesce(counties, '{}'))) order by n desc, d) from day), '[]'::jsonb),
      'dayBirds', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'n', n) order by n desc, name)
                            from (select min(name) as name, sum(n) as n from b where sp is not null and d = (select d from top) group by sp having sum(n) > 0 order by 2 desc, 1 limit 5) q), '[]'::jsonb)));
end $f$;
revoke all on function public.get_pesakast_birds(int) from public, anon;
grant execute on function public.get_pesakast_birds(int) to authenticated;
