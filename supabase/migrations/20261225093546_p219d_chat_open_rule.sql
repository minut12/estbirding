-- P219d: the chat of a find is open until 5 days after the last sighting (was 3), so every new sighting extends it,
-- but never longer than 14 days from the first one. The find itself stays in the list for 60 days.
create or replace function public.find_chat_open(p_find uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rarity_finds f where f.id = p_find
                 and (now() at time zone 'Europe/Tallinn')::date <= least(f.last_date + 5, f.first_date + 14)
                 and not public.find_is_protected(f.species_name))
$$;