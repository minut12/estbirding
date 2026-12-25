-- P220d: a species that is added to protected_species later also becomes sensitive here (P220c only set it for new rows).
-- It is only ever switched on, never off.
create or replace function public.birdweather_sync_species() returns void
language sql security definer set search_path = '' as $$
  insert into public.birdweather_species (species_sci, name_et, sensitive)
  select distinct on (s.sci) s.sci, r.name_et,
         exists (select 1 from public.protected_species p where p.name_et = r.name_et)
         or split_part(s.sci, ' ', 1) in ('Aquila', 'Clanga', 'Hieraaetus', 'Haliaeetus', 'Circaetus', 'Gyps', 'Aegypius', 'Bubo', 'Strix')
         or s.sci in ('Falco cherrug', 'Falco rusticolus')
  from public.rarity_species r
  join public.gbif_taxon_keys g on g.species_name = r.name_et
  -- BirdWeather spells one name differently and has two entries for the cattle egret
  cross join lateral unnest(case g.species_lat when 'Phalaropus fulicaria' then array['Phalaropus fulicarius']
    when 'Ardea ibis' then array['Ardea ibis', 'Bubulcus ibis'] else array[g.species_lat] end) s(sci)
  where s.sci ~ '^[A-Z][a-z]+ [a-z]+$'  -- subspecies can't be told apart by sound
  order by s.sci, r.name_et desc
  on conflict (species_sci) do update set sensitive = true
    where excluded.sensitive and not birdweather_species.sensitive;
$$;