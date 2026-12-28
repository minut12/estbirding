-- P218r: 1. "Haruldused aastas" was too easy (1, 3, 6, 10): in 2026 57 observers had 10 rarities, 14 had 25.
-- 2. A record with the count 0 says that the bird was looked for and not found, so Pesakast, the crossouts and
-- "Sinu viimane vaatlus" leave it out. It stays in the table, because a complete fetch is known by its number of rows.
do $m$
declare r record; v_def text; n int;
begin
  for r in select * from (values
    ('public._pesakast_defs()', '''harulaastas'', true, array[1, 3, 6, 10]', '''harulaastas'', true, array[1, 5, 15, 25]'),
    ('public._observer_rows(text)', 'where not (coalesce(f.complete, false) and o.fetched_at < f.requested_at)',
      'where not (coalesce(f.complete, false) and o.fetched_at < f.requested_at)' || E'\n    and o.individual_count is distinct from 0'),
    ('public.get_observer_latest_obs_v2(text, text, text)', 'where o.observer = v_key and o.observed_at is not null',
      'where o.observer = v_key and o.observed_at is not null and o.individual_count is distinct from 0'),
    ('public.get_observer_latest_obs_v2(text, text, text)', 'where e.species_name = p_species',
      'where e.species_name = p_species and e.individual_count is distinct from 0'),
    ('public.get_rarity_observer_counts()', 'on o.species_name = s.name_et', 'on o.species_name = s.name_et and o.individual_count is distinct from 0'),
    ('public.get_pesakast_species()', 'from public.elurikkus_observations group by 1',
      'from public.elurikkus_observations where individual_count is distinct from 0 group by 1'),
    ('public.get_pesakast_county(text, integer)', 'where o.county = any (', 'where o.individual_count is distinct from 0 and o.county = any ('),
    ('public.get_pesakast_targets()', 'where x.observed_at <= v_today', 'where x.observed_at <= v_today and x.individual_count is distinct from 0'),
    ('public.get_pesakast_targets()', 'where x.observed_at > (v_today - interval ''10 years'')::date',
      'where x.individual_count is distinct from 0 and x.observed_at > (v_today - interval ''10 years'')::date')
  ) t(fn, old, new) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, r.old, ''))) <> length(r.old) then
      raise exception 'P218r: not found exactly once in %: %', r.fn, r.old;
    end if;
    execute replace(v_def, r.old, r.new);
  end loop;
  -- Collected levels that are not reached any more are taken back (three rows, one user; the ninth woodpecker was a 0).
  delete from public.achievement_claims
  where (achievement = 'harulaastas' and period = 2026 and level in (3, 4)) or (achievement = 'rahnid' and period = 0 and level = 4);
  get diagnostics n = row_count;
  if n > 3 then raise exception 'P218r: % collected levels, expected 3', n; end if;
end $m$;
