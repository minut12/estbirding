-- P218f: Pesakast, the Haruldused view with pictures.
-- 1. A user's own rarities also say in which county the first one was and on how many days the species was seen.
-- 2. New get_rarity_observer_counts(): how many people have recorded each rarity in Estonia. Numbers only, never a name.
-- The county stays the smallest place shown. Everything else in _pesakast_data stays as it is.

set local lock_timeout = '5s';

do $x$
declare
  d text := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  a1 constant text := 'select rarity as name, min(d) as first_d from b where rarity is not null group by rarity';
  b1 constant text := 'select rarity as name, min(d) as first_d, count(distinct d)::int as days,
           (array_agg(county order by d) filter (where county is not null))[1] as county
    from b where rarity is not null group by rarity';
  a2 constant text := 'jsonb_build_object(''name'', name, ''date'', first_d) order by first_d desc, name) from rar)';
  b2 constant text := 'jsonb_build_object(''name'', name, ''date'', first_d, ''days'', days, ''county'', county) order by first_d desc, name) from rar)';
begin
  if length(d) - length(replace(d, a1, '')) <> length(a1) then raise exception 'P218f: anchor 1 in _pesakast_data'; end if;
  if length(d) - length(replace(d, a2, '')) <> length(a2) then raise exception 'P218f: anchor 2 in _pesakast_data'; end if;
  execute replace(replace(d, a1, b1), a2, b2);
end $x$;

-- One record can name several people, separated by commas. Words without a space ("teadmata", nicknames) are not counted.
create function public.get_rarity_observer_counts()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._pesakast_me(); -- raises for everyone without Premium
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', q.name, 'observers', q.n,
             'protected', exists (select 1 from public.protected_species p where lower(p.name_et) = lower(q.name))) order by q.n desc, q.name)
    from (
      select s.name_et as name, count(distinct lower(regexp_replace(btrim(x), '\s+', ' ', 'g')))::int as n
      from public.rarity_species s
      join public.elurikkus_observations o on o.species_name = s.name_et
      cross join lateral regexp_split_to_table(o.observer, '[,;|]') x
      where btrim(x) ~ '^\S\S+ +\S'
      group by s.name_et
    ) q), '[]'::jsonb);
end $$;
revoke all on function public.get_rarity_observer_counts() from public, anon;
grant execute on function public.get_rarity_observer_counts() to authenticated;
