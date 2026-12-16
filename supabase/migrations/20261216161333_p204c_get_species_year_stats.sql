create or replace function public.get_species_year_stats(p_species text, p_from_year int default 2020)
returns table(year int, obs_count int, first_date date)
language sql stable security definer set search_path to 'public'
as $function$
  -- P204c: per-year Elurikkus record count and first date of one species (Ulevaade "Aasta lind" card).
  -- Exact species_name match (idx_elurikkus_obs_species_observed). Nest records (behavior n/X) are
  -- not live birds and are left out, as in Kevadranne (P197e). No coordinates are returned.
  select extract(year from o.observed_at)::int, count(*)::int, min(o.observed_at)
  from public.elurikkus_observations o
  where o.species_name = p_species
    and o.observed_at >= make_date(greatest(p_from_year, 1990), 1, 1)
    and coalesce(o.behavior, '') not in ('n', 'X')
  group by 1 order by 1;
$function$;
revoke all on function public.get_species_year_stats(text, int) from public;
grant execute on function public.get_species_year_stats(text, int) to anon, authenticated;