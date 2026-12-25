-- P220c: birds heard by BirdWeather stations (Euroopa map). Only admins can read them, through get_birdweather_birds().
-- The birdweather-refresh Edge Function sends raw detections; birdweather_store() applies every rule and rounds places before saving.

set local lock_timeout = '5s';

create table public.birdweather_species (
  species_sci text primary key, name_et text not null,
  bw_id int unique,                          -- BirdWeather species id, filled by the Edge Function
  sensitive boolean not null default false,  -- place rounded to 0.1 degree, no recording, no station
  common_in text[] not null default '{}'     -- countries where the species is not rare
);
create table public.birdweather_blocked_stations (
  station_id text primary key, reason text not null, created_at timestamptz not null default now()
);
create table public.birdweather_birds (
  id bigint generated always as identity primary key,
  species_sci text not null references public.birdweather_species(species_sci) on delete cascade,
  country text not null, lat double precision not null, lon double precision not null,
  last_at timestamptz not null, times int not null, confidence real not null,
  station_id text, clip_url text, clip_seconds int
);
create index birdweather_birds_species_idx on public.birdweather_birds (species_sci);
create table public.birdweather_state (one boolean primary key default true check (one), refreshed_at timestamptz not null);

alter table public.birdweather_species enable row level security;
alter table public.birdweather_blocked_stations enable row level security;
alter table public.birdweather_birds enable row level security;
alter table public.birdweather_state enable row level security;
revoke all on public.birdweather_species, public.birdweather_blocked_stations, public.birdweather_birds, public.birdweather_state from anon, authenticated;

-- Copies new names from rarity_species. Sensitive = the protected list (P209) plus the eagles, vultures, owls and falcons of P105.
create function public.birdweather_sync_species() returns void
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
  on conflict (species_sci) do nothing;
$$;
select public.birdweather_sync_species();

update public.birdweather_species s set common_in = v.c
from (values
  ('Loxia pytyopsittacus', '{SE,FI}'::text[]), ('Certhia brachydactyla', '{PL}'), ('Emberiza calandra', '{PL,BY}'),
  ('Galerida cristata', '{PL,BY}'), ('Athene noctua', '{PL,BY}'), ('Anser brachyrhynchus', '{SE,FI,PL}'), ('Tyto alba', '{PL}'),
  ('Picus viridis', '{SE,PL,BY}'), ('Bubo bubo', '{SE,FI,PL}'), ('Aegolius funereus', '{SE,FI}'), ('Lagopus lagopus', '{SE,FI,RU}'),
  ('Lagopus muta', '{SE,FI}'), ('Turdus torquatus', '{SE,PL}'), ('Calcarius lapponicus', '{SE,FI}'), ('Linaria flavirostris', '{PL}'),
  ('Phalaropus lobatus', '{SE,FI}'), ('Gavia stellata', '{SE,FI}'), ('Rissa tridactyla', '{SE}'), ('Perisoreus infaustus', '{SE,FI,RU}'),
  ('Surnia ulula', '{SE,FI,RU}'), ('Strix nebulosa', '{SE,FI,BY,RU}'), ('Poecile cinctus', '{SE,FI}'), ('Emberiza rustica', '{SE,FI,RU}'),
  ('Coturnix coturnix', '{PL,BY,LT,LV}'), ('Streptopelia turtur', '{PL,BY,LT}'), ('Porzana porzana', '{SE,FI,PL,BY,LT,LV,RU}'),
  ('Zapornia parva', '{PL,BY,LT,LV}'), ('Botaurus minutus', '{PL,BY}'), ('Nycticorax nycticorax', '{PL}'), ('Saxicola rubicola', '{PL}'),
  ('Dendrocopos syriacus', '{PL,BY}'), ('Merops apiaster', '{PL}'), ('Ciconia nigra', '{PL,BY,LT,LV}'), ('Ficedula albicollis', '{PL,SE}'),
  ('Podiceps nigricollis', '{PL}'), ('Larus cachinnans', '{PL}'), ('Chlidonias hybrida', '{PL,BY}'), ('Chlidonias leucopterus', '{PL,BY}'),
  ('Corvus corone', '{PL,SE}'), ('Anthus petrosus', '{SE,FI}'), ('Eudromias morinellus', '{SE,FI}'), ('Uria aalge', '{SE,FI}'), ('Cepphus grylle', '{SE,FI}')
) v(sci, c) where s.species_sci = v.sci;

insert into public.birdweather_blocked_stations (station_id, reason)
values ('28120', 'Heard Little Crake, Little Bittern, Purple Heron and Scops Owl in December 2026');

-- p_rows: [{sp, st, co, lat, lon, at, cf, pb, url, sec}], raw detections. Replaces everything, so old birds go away by themselves.
create function public.birdweather_store(p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'birdweather_store: no rows, keeping the old birds';
  end if;
  delete from public.birdweather_birds where true;
  insert into public.birdweather_birds (species_sci, country, lat, lon, last_at, times, confidence, station_id, clip_url, clip_seconds)
  with d as (
    select distinct s.species_sci, s.sensitive, c.cc, r.st, r.lat, r.lon, r.at, r.cf,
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
         round(min(d.lat)::numeric, case when d.sensitive then 1 else 2 end), round(min(d.lon)::numeric, case when d.sensitive then 1 else 2 end),
         max(d.at), count(*), max(d.cf), case when not d.sensitive then d.st end,
         case when not d.sensitive then (array_agg(d.url order by d.cf desc, d.at desc) filter (where d.url is not null))[1] end,
         case when not d.sensitive then (array_agg(d.sec order by d.cf desc, d.at desc) filter (where d.url is not null))[1] end
  from d join good g using (species_sci, st)
  group by d.species_sci, d.sensitive, d.st;
  get diagnostics v_n = row_count;
  insert into public.birdweather_state (refreshed_at) values (now()) on conflict (one) do update set refreshed_at = excluded.refreshed_at;
  return v_n;
end $$;

-- null for everyone but admins, so the map knows not to show the switch.
create function public.get_birdweather_birds() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.has_role(auth.uid(), 'admin') then jsonb_build_object(
    'refreshed_at', (select refreshed_at from public.birdweather_state),
    'birds', coalesce((select jsonb_agg(jsonb_build_object('name', s.name_et, 'sci', s.species_sci, 'country', b.country,
        'lat', b.lat, 'lon', b.lon, 'at', b.last_at, 'times', b.times, 'confidence', round(b.confidence::numeric, 2),
        'sensitive', s.sensitive, 'station', b.station_id, 'clip', b.clip_url, 'seconds', b.clip_seconds) order by b.last_at desc)
      from public.birdweather_birds b join public.birdweather_species s using (species_sci)
      where b.last_at > now() - interval '7 days'), '[]'::jsonb)) end;
$$;

revoke all on function public.birdweather_sync_species(), public.birdweather_store(jsonb), public.get_birdweather_birds() from public, anon, authenticated;
grant execute on function public.birdweather_sync_species(), public.birdweather_store(jsonb) to service_role;
grant execute on function public.get_birdweather_birds() to authenticated;