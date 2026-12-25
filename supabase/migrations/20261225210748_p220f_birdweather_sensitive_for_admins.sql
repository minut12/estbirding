-- P220f: admins see sensitive birds like the others: about 1 km, with the station and the recording.
-- The tables stay closed and get_birdweather_birds() still gives null to everyone but admins.
-- Before anyone else gets this layer, that function must round sensitive birds and leave out station_id and clip_url.
create or replace function public.birdweather_store(p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'birdweather_store: no rows, keeping the old birds';
  end if;
  delete from public.birdweather_birds where true;
  insert into public.birdweather_birds (species_sci, country, lat, lon, last_at, times, confidence, station_id, clip_url, clip_seconds)
  with d as (
    select distinct s.species_sci, c.cc, r.st, r.lat, r.lon, r.at, r.cf,
           case when r.url like 'https://media.birdweather.com/%' then r.url end as url, nullif(round(r.sec)::int, 0) as sec
    from jsonb_to_recordset(p_rows) r(sp int, st text, co text, lat float8, lon float8, at timestamptz, cf real, pb real, url text, sec float8)
    join public.birdweather_species s on s.bw_id = r.sp
    join (values ('Estonia', 'EE'), ('Finland', 'FI'), ('Sweden', 'SE'), ('Latvia', 'LV'), ('Lithuania', 'LT'),
                 ('Poland', 'PL'), ('Belarus', 'BY'), ('Russian Federation', 'RU')) c(name, cc) on c.name = r.co
    where r.cf >= 0.8 and r.pb >= 0.04     -- pb = how likely the species is there in that week
      and r.at > now() - interval '7 days' and r.at < now() + interval '1 hour'
      and r.lat between 34 and 72 and r.lon between -25 and 45
      and not c.cc = any (s.common_in)
      and not exists (select 1 from public.birdweather_blocked_stations b where b.station_id = r.st)
  ), good as (  -- 3 or more on the same day at the same station
    select distinct species_sci, st from d group by species_sci, st, (at at time zone 'Europe/Tallinn')::date having count(*) >= 3
  )
  select d.species_sci, min(d.cc),
         round(min(d.lat)::numeric, 2), round(min(d.lon)::numeric, 2),
         max(d.at), count(*), max(d.cf), d.st,
         (array_agg(d.url order by d.cf desc, d.at desc) filter (where d.url is not null))[1],
         (array_agg(d.sec order by d.cf desc, d.at desc) filter (where d.url is not null))[1]
  from d join good g using (species_sci, st)
  group by d.species_sci, d.st;
  get diagnostics v_n = row_count;
  insert into public.birdweather_state (refreshed_at) values (now()) on conflict (one) do update set refreshed_at = excluded.refreshed_at;
  return v_n;
end $$;
comment on column public.birdweather_species.sensitive is 'Place, station and recording are for admins only';