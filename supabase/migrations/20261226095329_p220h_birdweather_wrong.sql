-- P220h: an admin can mark a species at a station as wrong (a train heard as an owl). It stays marked until taken back.
create table public.birdweather_wrong (
  species_sci text not null references public.birdweather_species(species_sci) on delete cascade,
  station_id text not null,
  marked_by uuid, marked_at timestamptz not null default now(),
  primary key (species_sci, station_id)
);
alter table public.birdweather_wrong enable row level security;
revoke all on public.birdweather_wrong from anon, authenticated;

create function public.set_birdweather_wrong(p_sci text, p_station text, p_wrong boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.has_role(auth.uid(), 'admin') is not true then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_wrong then
    insert into public.birdweather_wrong (species_sci, station_id, marked_by) values (p_sci, p_station, auth.uid()) on conflict do nothing;
  else
    delete from public.birdweather_wrong where species_sci = p_sci and station_id = p_station;
  end if;
end $$;
revoke all on function public.set_birdweather_wrong(text, text, boolean) from public, anon, authenticated;
grant execute on function public.set_birdweather_wrong(text, text, boolean) to authenticated;

-- null for everyone but admins. Before anyone else gets this layer, wrong birds must be left out here, and sensitive birds
-- must be rounded and lose station_id, clip_url and more_clips.
create or replace function public.get_birdweather_birds() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.has_role(auth.uid(), 'admin') then jsonb_build_object(
    'refreshed_at', (select refreshed_at from public.birdweather_state),
    'birds', coalesce((select jsonb_agg(jsonb_build_object('name', s.name_et, 'sci', s.species_sci, 'country', b.country,
        'lat', b.lat, 'lon', b.lon, 'at', b.last_at, 'times', b.times, 'confidence', round(b.confidence::numeric, 2),
        'sensitive', s.sensitive, 'station', b.station_id, 'clip', b.clip_url, 'seconds', b.clip_seconds, 'more', b.more_clips,
        'wrong', exists (select 1 from public.birdweather_wrong w where w.species_sci = b.species_sci and w.station_id = b.station_id)) order by b.last_at desc)
      from public.birdweather_birds b join public.birdweather_species s using (species_sci)
      where b.last_at > now() - interval '7 days'), '[]'::jsonb)) end;
$$;