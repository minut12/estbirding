-- P212j: exact spots inside a hotspot (about 300 m), from the pins of Elurikkus records of the last 3 years.
-- Rules: a spot needs 3 different observers (a single observer's pin can be a home feeder), a species needs 2 in that spot.
-- Protected species are never in the spots, their species or their numbers; only admins get their own pins, separately.
create table public.species_habitat (name_et text primary key, habitat text not null check (habitat in ('v', 'm', 'n')));
alter table public.species_habitat enable row level security;
revoke all on public.species_habitat from public, anon, authenticated;
comment on table public.species_habitat is 'Colour of a spot: v = water and shore, m = forest and garden, n = meadow and reeds. Species seen in every habitat are left out.';
insert into public.species_habitat (name_et, habitat)
select unnest(string_to_array('Sinikael-part,Sõtkas,Kühmnokk-luik,Jääkoskel,Piilpart,Tuttvart,Aul,Rääkspart,Viupart,Rohukoskel,Mustvaeras,Ristpart,Luitsnokk-part,Tõmmuvaeras,Hahk,Punapea-vart,Mustlagle,Rägapart,Mandariinpart,Kuninghahk,Punanokk-vart,Ida-mustvaeras,Siberi tõmmuvaeras,Punakurk-kaur,Tundrakaur,Tuttpütt,Hallpõsk-pütt,Väikepütt,Mustkael-pütt,Kormoran,Jõgitiir,Merikajakas,Randtiir,Mustviires,Väiketiir,Valgetiib-viires,Habeviires,Kaljukajakas,Karbuskajakas,Lõunatirk,Söödikänn,Merisk,Karkjalg,Hallhaigur,Hõbehaigur,Siidhaigur,Lauk,Tait,Liivatüll,Väiketüll,Plüü,Punajalg-tilder,Heletilder,Vihitaja,Metstilder,Mudatilder,Tumetilder,Lammitilder,Vöötsaba-vigle,Väikekoovitaja,Suurrüdi,Kõvernokk-rüdi,Värbrüdi,Väikerüdi,Leeterüdi,Merirüdi,Plütt,Veetallaja,Puna-veetallaja,Hallkibu,Vesipapp,Jõgivästrik', ',')), 'v'
union all select unnest(string_to_array('Suur-kirjurähn,Musträhn,Väike-kirjurähn,Hallpea-rähn,Tamme-kirjurähn,Väänkael,Rasvatihane,Sinitihane,Salutihane,Põhjatihane,Tutt-tihane,Musttihane,Sabatihane,Kägu,Pasknäär,Mänsak,Puukoristaja,Porr,Käblik,Võsaraat,Musträstas,Laulurästas,Hallrästas,Hoburästas,Vainurästas,Kodukakk,Händkakk,Värbkakk,Kõrvukräts,Vöötkakk,Laanepüü,Peoleo,Pöialpoiss,Lääne-pöialpoiss,Pruunselg-põõsalind,Mustpea-põõsalind,Aed-põõsalind,Väike-põõsalind,Vööt-põõsalind,Kaelustuvi,Õõnetuvi,Kaelus-turteltuvi,Turteltuvi,Metsvint,Rohevint,Leevike,Siisike,Ohakalind,Karmiinleevike,Suurnokk-vint,Põhjavint,Urvalind,Kuuse-käbilind,Koldvint,Männi-käbilind,Vööt-käbilind,Männileevike,Siidisaba,Metskiur,Punarind,Ööbik,Must-kärbsenäpp,Hall-kärbsenäpp,Väike-kärbsenäpp,Kaelus-kärbsenäpp,Must-lepalind,Talvike,Käosulane,Väike-käosulane,Väike-lehelind,Salu-lehelind,Mets-lehelind,Nõlva-lehelind,Vööt-lehelind,Tuhk-lehelind,Kuld-lehelind,Raudkull,Herilaseviu,Metskurvits,Öösorr', ',')), 'm'
union all select unnest(string_to_array('Rukkirääk,Rooruik,Täpikhuik,Kiivitaja,Rüüt,Tikutaja,Suurkoovitaja,Kõrkja-roolind,Soo-roolind,Aed-roolind,Rästas-roolind,Tiigi-roolind,Võsa-ritsiklind,Roo-ritsiklind,Jõgi-ritsiklind,Roohabekas,Kukkurtihane,Rootsiitsitaja,Halltsiitsitaja,Lapi tsiitsitaja,Hangelind,Põldlõoke,Nõmmelõoke,Tuttlõoke,Sarviklõoke,Välja-väikelõoke,Sookiur,Tundrakiur,Hänilane,Kuldhänilane,Kadakatäks,Kivitäks,Euroopa kaelustäks,Liiv-kivitäks,Hallõgija,Punaselg-õgija,Mustlauk-õgija,Kanepilind,Mägi-kanepilind,Roo-loorkull,Välja-loorkull,Soo-loorkull,Stepi-loorkull,Tuuletallaja,Nurmkana,Põldvutt,Teder,Valge-toonekurg,Vaenukägu,Väikehüüp', ',')), 'n';

-- a = floor(lat / 0.0025), b = floor(lon / 0.005): 20 x 10 spots fit exactly in a hotspot cell. lat, lon = middle of the pins; visits = vaatluspaevad per month.
create materialized view public.hotspot_spots as
with r as materialized ( -- group first, clean the names after
  select floor(o.lat / 0.0025)::int as a, floor(o.lon / 0.005)::int as b, o.observer, o.observed_at::date as d, avg(o.lat) as lat, avg(o.lon) as lon
  from public.elurikkus_observations o
  where o.observer is not null and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
    and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.species_name not in (select p.name_et from public.protected_species p)
  group by 1, 2, 3, 4
), e as (
  select a, b, lower(btrim(observer)) as ob, d, extract(month from d)::int as month, avg(lat) as lat, avg(lon) as lon from r group by 1, 2, 3, 4
)
select a, b, round(avg(lat)::numeric, 5)::float8 as lat, round(avg(lon)::numeric, 5)::float8 as lon,
       array[count(*) filter (where month = 1), count(*) filter (where month = 2), count(*) filter (where month = 3), count(*) filter (where month = 4), count(*) filter (where month = 5), count(*) filter (where month = 6), count(*) filter (where month = 7), count(*) filter (where month = 8), count(*) filter (where month = 9), count(*) filter (where month = 10), count(*) filter (where month = 11), count(*) filter (where month = 12)]::int[] as visits
from e group by a, b having count(distinct ob) >= 3;
create unique index hotspot_spots_pk on public.hotspot_spots (a, b);
analyze public.hotspot_spots;

create materialized view public.hotspot_spot_species as
with r as materialized (
  select floor(o.lat / 0.0025)::int as a, floor(o.lon / 0.005)::int as b, o.species_name, o.observer, o.observed_at::date as d
  from public.elurikkus_observations o
  where o.observer is not null and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
    and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and o.species_name not in (select p.name_et from public.protected_species p)
  group by 1, 2, 3, 4, 5
), e as materialized (
  select distinct r.a, r.b, r.species_name, lower(btrim(r.observer)) as ob, r.d from r join public.hotspot_spots s on s.a = r.a and s.b = r.b
), w as ( -- two observers = the first and the last name differ; joining e to itself here made Postgres run for minutes
  select a, b, species_name, d, min(ob) over x <> max(ob) over x as two from e window x as (partition by a, b, species_name)
)
select a, b, species_name, extract(month from d)::smallint as month, count(*)::int as k from w where two group by 1, 2, 3, 4;
create unique index hotspot_spot_species_pk on public.hotspot_spot_species (a, b, species_name, month);

-- Admins only: pins of protected species, with no minimum number of observers.
create materialized view public.hotspot_spot_protected as
select floor(o.lat / 0.0025)::int as a, floor(o.lon / 0.005)::int as b, o.species_name, extract(month from o.observed_at)::smallint as month,
       avg(o.lat) as lat, avg(o.lon) as lon, count(distinct (lower(btrim(o.observer)), o.observed_at::date))::int as k
from public.elurikkus_observations o join public.protected_species p on p.name_et = o.species_name
where o.observer is not null and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
  and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
group by 1, 2, 3, 4;
create unique index hotspot_spot_protected_pk on public.hotspot_spot_protected (a, b, species_name, month);
revoke all on public.hotspot_spots, public.hotspot_spot_species, public.hotspot_spot_protected from public, anon, authenticated;
analyze public.hotspot_spot_species;
analyze public.hotspot_spot_protected;

-- spots: [lat, lon, vaatluspaevad]; species: name, habitat, at: [spot number, vaatluspaevad]. "protected" is there only for admins.
create function public.hotspot_spots_of(p_gi int, p_gj int, p_months int[], p_admin boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with s as (
    select row_number() over (order by a, b) - 1 as i, x.* from (
      select a, b, lat, lon, (select sum(visits[m]) from unnest(p_months) m) as v from public.hotspot_spots
      where a between p_gi * 20 and p_gi * 20 + 19 and b between p_gj * 10 and p_gj * 10 + 9) x
    where v > 0
  ), k as (
    select x.species_name, s.i, sum(x.k) as k from s join public.hotspot_spot_species x on x.a = s.a and x.b = s.b
    where x.month = any (p_months) group by 1, 2
  ), sp as (
    select k.species_name, jsonb_agg(jsonb_build_array(k.i, k.k) order by k.k desc, k.i) as at, sum(k.k) as n from k group by 1
  ), pr as (
    select species_name, a, b, avg(lat) as lat, avg(lon) as lon, sum(k) as k from public.hotspot_spot_protected
    where p_admin and a between p_gi * 20 and p_gi * 20 + 19 and b between p_gj * 10 and p_gj * 10 + 9 and month = any (p_months) group by 1, 2, 3
  )
  select jsonb_build_object(
    'spots', (select coalesce(jsonb_agg(jsonb_build_array(lat, lon, v) order by i), '[]'::jsonb) from s),
    'species', (select coalesce(jsonb_agg(jsonb_build_object('name', sp.species_name, 'h', h.habitat, 'at', sp.at) order by sp.n desc, sp.species_name), '[]'::jsonb)
                from sp left join public.species_habitat h on h.name_et = sp.species_name))
    || case when p_admin then jsonb_build_object('protected', (
      select coalesce(jsonb_agg(jsonb_build_object('name', x.species_name, 'at', x.at) order by x.species_name), '[]'::jsonb)
      from (select species_name, jsonb_agg(jsonb_build_array(round(lat::numeric, 5), round(lon::numeric, 5), k) order by k desc) as at from pr group by 1) x)) else '{}'::jsonb end;
$$;
revoke all on function public.hotspot_spots_of(int, int, int[], boolean) from public, anon, authenticated;

-- About 8 s more in the second nightly part (03:55 UTC).
create or replace function public.refresh_hotspot_areas()
returns void
language plpgsql
security definer
set search_path = ''
set work_mem = '32MB'
as $$
begin
  refresh materialized view concurrently public.hotspot_area_protected;
  refresh materialized view concurrently public.hotspot_area_species;
  refresh materialized view concurrently public.hotspot_area_trips;
  refresh materialized view concurrently public.hotspot_municipality_protected;
  refresh materialized view concurrently public.hotspot_rarity_month;
  refresh materialized view concurrently public.hotspot_rarity_season;
  refresh materialized view concurrently public.hotspot_spots;
  refresh materialized view concurrently public.hotspot_spot_species;
  refresh materialized view concurrently public.hotspot_spot_protected;
end;
$$;

-- New "spots" from hotspot_spots_of.
create or replace function public.get_hotspot(p_gi int, p_gj int, p_months int[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int[];
  v_ai int := floor(p_gi / 2.0)::int;
  v_aj int := floor(p_gj / 4.0)::int;
  v_trips int;
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select array_agg(distinct m order by m) into v_months from unnest(p_months) m where m between 1 and 12;
  v_months := coalesce(v_months, array[1,2,3,4,5,6,7,8,9,10,11,12]);
  select coalesce(sum(visits), 0) into v_trips from public.hotspot_cell_month where gi = p_gi and gj = p_gj and month = any (v_months);

  with pm as ( -- share of the square's trips per month
    select s.month, s.species_name, sum(s.k) / t.v as r
    from public.hotspot_area_species s
    join (select month, sum(visits)::float8 as v from public.hotspot_area_trips where ai = v_ai and aj = v_aj group by month) t using (month)
    where s.ai = v_ai and s.aj = v_aj
    group by s.month, s.species_name, t.v
  ), top as (
    select species_name, sum(visits) * 100.0 / nullif(v_trips, 0) as pct, false as area
    from public.hotspot_species_month where gi = p_gi and gj = p_gj and month = any (v_months) group by species_name
    union all
    select s.species_name, least(sum(s.k) * 100 / (select sum(visits) from public.hotspot_area_trips where ai = v_ai and aj = v_aj and month = any (v_months)), 100)::numeric, true
    from public.hotspot_area_species s where s.ai = v_ai and s.aj = v_aj and s.month = any (v_months)
    group by s.species_name
  )
  select jsonb_build_object(
    'gi', h.gi, 'gj', h.gj, 'lat', h.lat, 'lon', h.lon, 'name', h.name, 'county', h.county,
    'observers', h.observers, 'months', to_jsonb(v_months),
    'species', h.species + (select count(*) from public.hotspot_area_protected a where a.ai = v_ai and a.aj = v_aj),
    'visits', (select coalesce(sum(c.visits), 0) from public.hotspot_cell_month c where c.gi = h.gi and c.gj = h.gj),
    'visits_in_months', v_trips,
    'by_month', (
      select jsonb_agg(jsonb_build_object('month', g.m, 'visits', coalesce(c.visits, 0),
        'species', (select count(*) from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m)
                   + coalesce((select round(sum(1 - power(1 - least(pm.r, 1), c.visits)))::int from pm where pm.month = g.m), 0),
        'score', case when c.visits >= 10 then round(
          (select sum(1 - power(1 - least(s.visits::float8 / c.visits, 1), 10)) from public.hotspot_species_month s where s.gi = h.gi and s.gj = h.gj and s.month = g.m)
          + coalesce((select sum(1 - power(1 - least(pm.r, 1), 10)) from pm where pm.month = g.m), 0))::int end) order by g.m)
      from generate_series(1, 12) g(m)
      left join public.hotspot_cell_month c on c.gi = h.gi and c.gj = h.gj and c.month = g.m),
    'best', public.hotspot_best_dates(h.gi, h.gj),
    'protected', (
      select coalesce(jsonb_agg(jsonb_build_object('name', a.species_name, 'pct', round(t.pct)::int) order by t.pct desc nulls last, a.species_name), '[]'::jsonb)
      from public.hotspot_area_protected a left join top t on t.area and t.species_name = a.species_name
      where a.ai = v_ai and a.aj = v_aj),
    'top_species', (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.species_name, 'pct', round(t.pct)::int, 'area', t.area) order by t.pct desc, t.species_name), '[]'::jsonb)
      from (select * from top where pct is not null order by pct desc, species_name limit 20) t),
    'municipality', (
      select jsonb_build_object('name', m.name, 'species', (
        select coalesce(jsonb_agg(p.species_name order by p.species_name), '[]'::jsonb) from public.hotspot_municipality_protected p
        where p.municipality = m.name
          and not exists (select 1 from public.hotspot_area_protected a where a.ai = v_ai and a.aj = v_aj and a.species_name = p.species_name)))
      from public.hotspot_municipality m where m.gi = h.gi and m.gj = h.gj),
    'rarities', public.hotspot_rarities(h.gi, h.gj, v_months),
    'spots', public.hotspot_spots_of(h.gi, h.gj, v_months, public.has_role(auth.uid(), 'admin'))
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;