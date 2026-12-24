-- P209b: close the public GBIF reads and show protected species' rarity records by area only.

-- Centre of the fixed P212 square (0.1 lat x 0.2 lon, floor grid, about 11 x 12 km).
create function public.protected_area_lat(v double precision) returns double precision
language sql immutable set search_path = '' as
$$ select round(((floor(v / 0.1) + 0.5) * 0.1)::numeric, 2)::double precision $$;

create function public.protected_area_lon(v double precision) returns double precision
language sql immutable set search_path = '' as
$$ select round(((floor(v / 0.2) + 0.5) * 0.2)::numeric, 1)::double precision $$;

drop policy gbif_occ_read on public.gbif_occurrences;
revoke all on public.gbif_occurrences from anon, authenticated;
revoke all on public.rarity_upstream_stats from anon, authenticated;
revoke execute on function public.rarity_lag_pairs(integer, text) from public, anon, authenticated;
revoke execute on function public.ennustus_predicted_site_cells(text[], integer[], date, integer) from public, anon, authenticated;
-- v1 is only the client's fallback for a missing v2.
revoke execute on function public.get_species_rarity_records(text) from public, anon, authenticated;

create or replace function public.get_species_rarity_records_v2(p_names text[])
returns table(record_no integer, first_date date, last_date date, locality text, county text, lat double precision, lon double precision, n_obs integer)
language plpgsql stable security definer set search_path to 'public' as
$function$
#variable_conflict use_column
declare
  r record; i int; hit int; d_km double precision;
  c_first date[] := '{}'; c_last date[] := '{}'; c_lat float8[] := '{}'; c_lon float8[] := '{}';
  c_loc text[] := '{}'; c_cty text[] := '{}'; c_n int[] := '{}';
  v_area boolean;
begin
  -- P140: as get_species_rarity_records (P121), over every name in p_names (max 5).
  if coalesce(array_length(p_names, 1), 0) = 0 or array_length(p_names, 1) > 5 then
    return;
  end if;
  if (select count(*) from public.elurikkus_observations o where o.species_name = any(p_names)) > 3000 then
    return; -- not a rarity; never cluster big species
  end if;
  -- P209: protected species get the square centre and no place name, except for admins.
  -- Records are still clustered on the exact points, so their numbers do not change.
  v_area := exists (select 1 from public.protected_species p where p.name_et = any(p_names))
            and not coalesce(public.has_role(auth.uid(), 'admin'), false);
  for r in select o.observed_at d, o.lat la, o.lon lo, o.locality loc, o.county cty
           from public.elurikkus_observations o
           where o.species_name = any(p_names) and o.observed_at is not null
           order by o.observed_at, o.lat nulls last loop
    hit := null;
    for i in 1..coalesce(array_length(c_first, 1), 0) loop
      if r.d - c_last[i] <= 7 then
        if r.la is null or c_lat[i] is null then d_km := 0;
        else d_km := 6371 * 2 * asin(sqrt(power(sin(radians(r.la - c_lat[i]) / 2), 2)
                     + cos(radians(c_lat[i])) * cos(radians(r.la)) * power(sin(radians(r.lo - c_lon[i]) / 2), 2)));
        end if;
        if d_km <= 5 then hit := i; exit; end if;
      end if;
    end loop;
    if hit is null then
      c_first := array_append(c_first, r.d); c_last := array_append(c_last, r.d);
      c_lat := array_append(c_lat, r.la); c_lon := array_append(c_lon, r.lo);
      c_loc := array_append(c_loc, r.loc); c_cty := array_append(c_cty, r.cty); c_n := array_append(c_n, 1);
    else
      c_last[hit] := greatest(c_last[hit], r.d); c_n[hit] := c_n[hit] + 1;
      if c_lat[hit] is null then c_lat[hit] := r.la; c_lon[hit] := r.lo; end if;
    end if;
  end loop;
  for i in 1..coalesce(array_length(c_first, 1), 0) loop
    record_no := i; first_date := c_first[i]; last_date := c_last[i]; county := c_cty[i];
    locality := case when v_area then null else c_loc[i] end;
    lat := case when v_area then public.protected_area_lat(c_lat[i]) else c_lat[i] end;
    lon := case when v_area then public.protected_area_lon(c_lon[i]) else c_lon[i] end;
    n_obs := c_n[i];
    return next;
  end loop;
end
$function$;
