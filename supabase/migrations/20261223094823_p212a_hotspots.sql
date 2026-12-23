-- P212a: Linnukohad (hotspots). Nightly summaries of elurikkus_observations, last 3 years, 0.05 degree cells.
-- visit = observer + date + cell. Visits and per-species visits add up across months, so any choice of months is exact.
-- Protected species (categories I and II) never enter the summaries. No observer names or raw rows leave the database.

create table public.protected_species (
  name_et text primary key,
  category smallint not null check (category in (1, 2))
);
alter table public.protected_species enable row level security;
revoke all on public.protected_species from anon, authenticated;
comment on table public.protected_species is 'Protected bird species, categories I and II (RT I, 13.05.2025, 4). P212a, shared with P209.';

insert into public.protected_species (name_et, category)
select n, 1 from unnest(array['Habekakk','Kalakotkas','Kaljukotkas','Kassikakk','Madukotkas','Merikotkas','Must-toonekurg','Rabapistrik','Rabapüü','Siniraag','Soorüdi','Suur-konnakotkas','Tutkas','Väike-konnakotkas','Väike-laukhani','Väikepistrik']) n
union all
select n, 2 from unnest(array['Alk','Ameerika väikeluik','Hüüp','Jäälind','Järvekaur','Kanakull','Karvasjalg-kakk','Kirjuhahk','Kivirullija','Krüüsel','Laanerähn','Laululuik','Merivart','Metsis','Mudanepp','Mustsaba-vigle','Naaskelnokk','Nõmmekiur','Põldtsiitsitaja','Randkiur','Räusktiir','Roherähn','Rohunepp','Sarvikpütt','Sinirind','Soopart','Sooräts','Tõmmukajakas','Tutt-tiir','Väikehuik','Väikekajakas','Väikekoskel','Väikeluik','Valgeselg-kirjurähn']) n;

-- Hand-written names for the best known cells; other cells use their most reported locality.
create table public.hotspot_names (
  gi int not null,
  gj int not null,
  name text not null,
  primary key (gi, gj)
);
alter table public.hotspot_names enable row level security;
revoke all on public.hotspot_names from anon, authenticated;

insert into public.hotspot_names (gi, gj, name) values
  (1158,441,'Sõrve säär'),(1184,470,'Põõsaspea neem'),(1178,440,'Ristna'),(1164,449,'Kuressaare'),
  (1156,539,'Võru ja Tamula järv'),(1175,469,'Puise nina'),(1161,442,'Rahuste'),(1164,482,'Lao'),
  (1167,436,'Vilsandi'),(1190,530,'Kunda'),(1182,470,'Riguldi'),(1166,535,'Aardla'),(1170,444,'Ninase'),
  (1192,499,'Prangli'),(1189,494,'Paljassaare'),(1189,493,'Kopli'),(1188,493,'Haabersti'),
  (1188,491,'Tiskre ja Kakumäe'),(1163,444,'Salme'),(1161,551,'Lüübnitsa'),(1160,488,'Kabli'),(1159,439,'Türju'),
  (1162,521,'Valguta polder'),(1162,522,'Valguta polder'),(1162,550,'Räpina polder'),(1184,473,'Nõva'),
  (1167,530,'Ilmatsalu'),(1181,470,'Hara'),(1179,465,'Rumpo'),(1187,495,'Ülemiste järv'),
  (1186,467,'Osmussaar'),(1185,468,'Osmussaar'),(1171,470,'Virtsu'),(1193,513,'Pärispea'),(1193,514,'Pärispea'),
  (1167,535,'Tartu'),(1166,491,'Pärnu'),(1162,479,'Kihnu'),(1172,461,'Koguva'),(1181,451,'Tahkuna'),
  (1164,440,'Pilguse laht'),(1165,437,'Karala'),(1163,489,'Võiste'),(1167,486,'Audru polder'),
  (1171,544,'Kolkja'),(1175,473,'Haeska'),(1174,473,'Matsalu');

create materialized view public.hotspot_species_month as
with v as (
  select distinct floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj,
         extract(month from o.observed_at)::smallint as month,
         lower(btrim(o.observer)) as observer, o.observed_at, o.species_name
  from public.elurikkus_observations o
  where o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
    and not exists (select 1 from public.protected_species p where p.name_et = o.species_name)
)
select gi, gj, month, species_name, count(*)::int as visits
from v group by gi, gj, month, species_name;
create unique index hotspot_species_month_pk on public.hotspot_species_month (gi, gj, month, species_name);

create materialized view public.hotspot_cell_month as
select gi, gj, month, count(*)::int as visits
from (
  select distinct floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj,
         extract(month from o.observed_at)::smallint as month,
         lower(btrim(o.observer)) as observer, o.observed_at
  from public.elurikkus_observations o
  where o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.observer is not null
    and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
) v
group by gi, gj, month;
create unique index hotspot_cell_month_pk on public.hotspot_cell_month (gi, gj, month);

-- Group first, clean the place and county text after: 23k rows instead of 750k.
create materialized view public.hotspot_cells as
with g as (
  select floor(e.lat / 0.05)::int as gi, floor(e.lon / 0.05)::int as gj, e.locality, e.county,
         count(*) as c, sum(e.lat) as slat, sum(e.lon) as slon
  from public.elurikkus_observations e
  where e.lat between 57.3 and 59.9 and e.lon between 21.3 and 28.5
    and e.observer is not null
    and e.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
    and not exists (select 1 from public.protected_species p where p.name_et = e.species_name)
  group by 1, 2, 3, 4
), t as (
  select gi, gj, c, slat, slon,
         btrim(regexp_replace(regexp_replace(split_part(locality, ' / ', 1), '\s+(küla|linn|alevik|alev|linnaosa)$', ''), '\s+', ' ', 'g')) as place,
         case
           when county ~* '^lääne-viru' then 'Lääne-Virumaa' when county ~* '^ida-viru' then 'Ida-Virumaa'
           when county ~* '^lääne' then 'Läänemaa' when county ~* '^harju' then 'Harjumaa'
           when county ~* '^hiiu' then 'Hiiumaa' when county ~* '^jõgeva' then 'Jõgevamaa'
           when county ~* '^järva' then 'Järvamaa' when county ~* '^põlva' then 'Põlvamaa'
           when county ~* '^pärnu' then 'Pärnumaa' when county ~* '^rapla' then 'Raplamaa'
           when county ~* '^saare' then 'Saaremaa' when county ~* '^tartu' then 'Tartumaa'
           when county ~* '^valga' then 'Valgamaa' when county ~* '^viljandi' then 'Viljandimaa'
           when county ~* '^võru' then 'Võrumaa'
         end as county
  from g
), base as (
  select gi, gj, round((sum(slat) / sum(c))::numeric, 3)::float8 as lat, round((sum(slon) / sum(c))::numeric, 3)::float8 as lon
  from t group by gi, gj
), counties as (
  select distinct on (gi, gj) gi, gj, county
  from (select gi, gj, county, sum(c) as n from t where county is not null group by gi, gj, county) q
  order by gi, gj, n desc, county
), places as (
  select distinct on (gi, gj) gi, gj, place
  from (
    select gi, gj, place, sum(c) as n from t
    where place <> '' and length(place) <= 40 and place !~* '(,|maakond|vald$|^estonia$|county|parish)'
    group by gi, gj, place
  ) q
  order by gi, gj, n desc, place
), obs as (
  select gi, gj, count(*)::int as observers
  from (
    select distinct floor(e.lat / 0.05)::int as gi, floor(e.lon / 0.05)::int as gj, lower(btrim(e.observer)) as observer
    from public.elurikkus_observations e
    where e.lat between 57.3 and 59.9 and e.lon between 21.3 and 28.5
      and e.observer is not null
      and e.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
  ) v
  group by gi, gj
), sp as (
  select gi, gj, count(distinct species_name)::int as species from public.hotspot_species_month group by gi, gj
)
select b.gi, b.gj, b.lat, b.lon, coalesce(n.name, p.place, c.county, 'Nimeta koht') as name,
       c.county, o.observers, sp.species
from base b
join obs o using (gi, gj)
join sp using (gi, gj)
left join counties c using (gi, gj)
left join places p using (gi, gj)
left join public.hotspot_names n using (gi, gj);
create unique index hotspot_cells_pk on public.hotspot_cells (gi, gj);

revoke all on public.hotspot_species_month, public.hotspot_cell_month, public.hotspot_cells from public, anon, authenticated;

create function public.refresh_hotspots()
returns void
language plpgsql
security definer
set search_path = ''
set work_mem = '32MB'
as $$
begin
  refresh materialized view concurrently public.hotspot_species_month;
  refresh materialized view concurrently public.hotspot_cell_month;
  refresh materialized view concurrently public.hotspot_cells;
end;
$$;
revoke all on function public.refresh_hotspots() from public, anon, authenticated;

analyze public.hotspot_species_month;
analyze public.hotspot_cell_month;
analyze public.hotspot_cells;

-- Linnukohad is Premium: Tase 2 and admin.
insert into public.role_permissions (role, permission_key)
values ('user_level_2', 'maps.hotspots'), ('admin', 'maps.hotspots')
on conflict (role, permission_key) do nothing;

-- Ranking for the chosen months. score = expected number of species in N visits, N = 10 per month, at most 50.
-- "rank" is null for a second cell of the same place.
create function public.get_hotspots(p_months int[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int[];
  v_n int;
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select array_agg(distinct m order by m) into v_months from unnest(p_months) m where m between 1 and 12;
  v_months := coalesce(v_months, array[1,2,3,4,5,6,7,8,9,10,11,12]);
  v_n := least(50, 10 * cardinality(v_months));

  with cells as (
    select gi, gj, sum(visits)::int as visits
    from public.hotspot_cell_month where month = any (v_months)
    group by gi, gj having sum(visits) >= v_n
  ), sp as (
    select s.gi, s.gj, s.species_name, sum(s.visits)::float8 as k
    from public.hotspot_species_month s join cells c using (gi, gj)
    where s.month = any (v_months)
    group by s.gi, s.gj, s.species_name
  ), scored as (
    select c.gi, c.gj, h.lat, h.lon, h.name, h.county, c.visits, count(*)::int as species,
           round(sum(1 - power(1 - least(sp.k / c.visits, 1), v_n)))::int as score,
           sum(1 - power(1 - least(sp.k / c.visits, 1), v_n)) as raw
    from cells c join sp using (gi, gj) join public.hotspot_cells h using (gi, gj)
    where h.observers >= 5
    group by c.gi, c.gj, h.lat, h.lon, h.name, h.county, c.visits
  ), firsts as (
    select *, row_number() over (partition by name, county order by raw desc, gi, gj) as same_place from scored
  ), ranked as (
    select *, case when same_place = 1 then row_number() over (partition by (same_place = 1) order by raw desc, gi, gj) end as rnk from firsts
  )
  select jsonb_build_object('months', to_jsonb(v_months), 'n', v_n, 'places', coalesce(jsonb_agg(
    jsonb_build_object('gi', gi, 'gj', gj, 'lat', lat, 'lon', lon, 'name', name, 'county', county,
                       'visits', visits, 'species', species, 'score', score, 'rank', rnk)
    order by raw desc, gi, gj), '[]'::jsonb))
  into v_out from ranked;
  return v_out;
end;
$$;

-- One place: totals, expected species per month in 10 visits (null = too few visits), most reported species in the chosen months.
create function public.get_hotspot(p_gi int, p_gj int, p_months int[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int[];
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select array_agg(distinct m order by m) into v_months from unnest(p_months) m where m between 1 and 12;
  v_months := coalesce(v_months, array[1,2,3,4,5,6,7,8,9,10,11,12]);

  select jsonb_build_object(
    'gi', h.gi, 'gj', h.gj, 'lat', h.lat, 'lon', h.lon, 'name', h.name, 'county', h.county,
    'observers', h.observers, 'species', h.species, 'months', to_jsonb(v_months),
    'visits', (select coalesce(sum(c.visits), 0) from public.hotspot_cell_month c where c.gi = h.gi and c.gj = h.gj),
    'visits_in_months', (select coalesce(sum(c.visits), 0) from public.hotspot_cell_month c where c.gi = h.gi and c.gj = h.gj and c.month = any (v_months)),
    'by_month', (
      select jsonb_agg(jsonb_build_object('month', g.m, 'visits', coalesce(c.visits, 0), 'score',
        case when c.visits >= 10 then (
          select round(sum(1 - power(1 - least(s.visits::float8 / c.visits, 1), 10)))::int
          from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m) end) order by g.m)
      from generate_series(1, 12) g(m)
      left join public.hotspot_cell_month c on c.gi = h.gi and c.gj = h.gj and c.month = g.m),
    'top_species', (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.species_name, 'visits', t.k) order by t.k desc, t.species_name), '[]'::jsonb)
      from (
        select s.species_name, sum(s.visits)::int as k from public.hotspot_species_month s
        where s.gi = h.gi and s.gj = h.gj and s.month = any (v_months)
        group by s.species_name order by k desc, s.species_name limit 20) t)
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;

revoke all on function public.get_hotspots(int[]) from public, anon;
revoke all on function public.get_hotspot(int, int, int[]) from public, anon;
grant execute on function public.get_hotspots(int[]) to authenticated;
grant execute on function public.get_hotspot(int, int, int[]) to authenticated;

select cron.schedule('hotspots-refresh', '50 3 * * *', 'select public.refresh_hotspots()');