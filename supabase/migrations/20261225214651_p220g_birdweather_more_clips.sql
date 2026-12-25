-- P220g: up to three recordings of a bird when the station's recordings are shorter than 9 seconds.
set local lock_timeout = '5s';
alter table public.birdweather_birds add column more_clips text[];  -- the second and third recording

create or replace function public.birdweather_store(p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'birdweather_store: no rows, keeping the old birds';
  end if;
  delete from public.birdweather_birds where true;
  insert into public.birdweather_birds (species_sci, country, lat, lon, last_at, times, confidence, station_id, clip_url, clip_seconds, more_clips)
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
  ), clip as (  -- the surest recordings first; one recording can hold several detections
    select species_sci, st, url, max(sec) as sec, row_number() over (partition by species_sci, st order by max(cf) desc, max(at) desc) as n
    from d where url is not null group by species_sci, st, url
  )
  select d.species_sci, min(d.cc),
         round(min(d.lat)::numeric, 2), round(min(d.lon)::numeric, 2),
         max(d.at), count(*), max(d.cf), d.st,
         min(c.url), min(c.sec),
         case when min(c.sec) < 9 then (select array_agg(m.url order by m.n) from clip m where m.species_sci = d.species_sci and m.st = d.st and m.n in (2, 3)) end
  from d join good g using (species_sci, st)
  left join clip c on c.species_sci = d.species_sci and c.st = d.st and c.n = 1
  group by d.species_sci, d.st;
  get diagnostics v_n = row_count;
  insert into public.birdweather_state (refreshed_at) values (now()) on conflict (one) do update set refreshed_at = excluded.refreshed_at;
  return v_n;
end $$;

-- null for everyone but admins. Before anyone else gets this layer, sensitive birds must be rounded here
-- and lose station_id, clip_url and more_clips.
create or replace function public.get_birdweather_birds() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.has_role(auth.uid(), 'admin') then jsonb_build_object(
    'refreshed_at', (select refreshed_at from public.birdweather_state),
    'birds', coalesce((select jsonb_agg(jsonb_build_object('name', s.name_et, 'sci', s.species_sci, 'country', b.country,
        'lat', b.lat, 'lon', b.lon, 'at', b.last_at, 'times', b.times, 'confidence', round(b.confidence::numeric, 2),
        'sensitive', s.sensitive, 'station', b.station_id, 'clip', b.clip_url, 'seconds', b.clip_seconds, 'more', b.more_clips) order by b.last_at desc)
      from public.birdweather_birds b join public.birdweather_species s using (species_sci)
      where b.last_at > now() - interval '7 days'), '[]'::jsonb)) end;
$$;