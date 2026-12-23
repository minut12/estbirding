-- P212h: "Harulduste aeg" - rarities that come back to a hotspot in the chosen months, from GBIF and Elurikkus records since 2016.
-- rarity_species: the R, SR and MR names of species_meta_v1.json on 23.12.2026. The app draws the badge from its own live list;
-- a species that becomes a rarity later must be added here too.
create table public.rarity_species (name_et text primary key);
alter table public.rarity_species enable row level security;
revoke all on public.rarity_species from public, anon, authenticated;
insert into public.rarity_species (name_et)
select unnest(string_to_array('Halltsiitsitaja,Hele-urvalind,Jääkajakas,Kaelus-kärbsenäpp,Kaelusrästas,Kaljukajakas,Karvasjalg-kakk,Kassikakk,Kirjuhahk,Koldjalg-hõbekajakas,Krüüsel,Kuld-lehelind,Kuninghahk,Laisaba-änn,Lammitilder,Lapi tsiitsitaja,Lõuna-hõbekajakas,Lõunatirk,Lühinokk-hani,Mandariinpart,Must-toonekurg,Mägi-kanepilind,Männi-käbilind,Nõmmekiur,Punajalg-pistrik,Punakael-lagle,Punakurk-kaur,Põhjatsiitsitaja,Põldvutt,Randkiur,Roherähn,Roosa-kuldnokk,Sarviklõoke,Stepi-loorkull,Suur-konnakotkas,Söödikänn,Tundrakaur,Tundrakiur,Turteltuvi,Tuttlõoke,Täpikhuik,Veetallaja,Väike-käosulane,Väike-laukhani,Väikehuik,Väikehüüp,Värbrüdi,Vööt-käbilind,Vööt-lehelind,Vöötkakk,Aedporr,Euroopa kaelustäks,Habekakk,Habeviires,Ida-mustvaeras,Jääkaur,Kalda-rädilind,Karbuskajakas,Karkjalg,Kirde-mustlagle,Leet-käosulane,Liiv-kivitäks,Lumehani,Lääne-lehelind,Madukotkas,Mesilasenäpp,Mustkael-pütt,Mustlauk-õgija,Mustvares,Mägiraat,Männileevike,Niidukiur,Nõgipart,Padu-roolind,Pikksaba-änn,Puna-veetallaja,Punanokk-vart,Roosterind-tüll,Ruugerüdi,Siberi lehelind,Siidhaigur,Siniraag,Sinisaba,Suuränn,Tuhk-lehelind,Tulipart,Tõmmuiibis,Vaaraohani,Valgesilm-vart,Valgetiib-viires,Väiketsiitsitaja,Välja-väikelõoke,Värbhuik,Vööthani,Aafrika harksaba,Alverüdi,Ameerika piilpart,Ameerika tuuletallaja,Ameerika vihitaja,Ameerika viupart,Ameerika väikeluik,Atlandi tormipääsu,Atlantise tormilind,Baleaari tormilind,Eskimo lagle,Grööni suur-laukhani,Hallkibu,Hallrüdi,Harksaba-kajakas,Haugaskotkas,Heleflamingo,Hiid-merikotkas,Hiina tiigihaigur,Himaalaja lehelind,Hõbehaugas,Idahänilane,Jahipistrik,Jämejalg,Jää-tormilind,Kaeluskotkas,Kanada kurg,Kiripugu-rüdi,Kivikakk,Kivipääsuke,Kivisiirak,Koldhaigur,Kuldtsiitsitaja,Kumai-kaeluskotkas,Käharpelikan,Kääbuskormoran,Kääbuskotkas,Kääpakotkas,Kõnnu-pääsujooksur,Kõnnuõgija,Kõrbe-kivitäks,Kõrbe-põõsalind,Kõrbejooksur,Kõrbeleevike,Kõrbetüll,Kübarkoskel,Laanenäär,Lannuvart,Lasuurtihane,Loorkakk,Luitsnokk-iibis,Lumekakk,Lumepüü,Lunn,Lääne-mustlagle,Lääne-sabatihane,Läänesõtkas,Mongoolia kiur,Mongoolia kõnnuõgija,Mustjalg-tüll,Mustkurk-raat,Mustluik,Mustpea-hänilane,Mustpea-tsiitsitaja,Mustpugu-rästas,Mägikiur,Männitalvike,Mõrsjapart,Naerutiir,Neitsikurg,Niidu-kaelustäks,Niidu-ritsiklind,Nunn-kivitäks,Ohhoota hõbekajakas,Peegel-tormilind,Pelikan,Pikkjalg-rüdi,Polaarkajakas,Prillvaeras,Pruunõgija,Puna-rägapart,Punakurk-põõsalind,Punapea-tsiitsitaja,Punapea-õgija,Punasaba-kõnnuõgija,Punasaba-õgija,Purpurhaigur,Põhja-kirjurästas,Põhja-lehelind,Põhja-tormilind,Põhja-tormipääsu,Rabapüü,Raipekotkas,Raisakotkas,Randkajakas,Randpiiritaja,Roosakajakas,Roosatiir,Roostepääsuke,Rubiinööbik,Ruskerästas,Salu-kirjurähn,Salupäll,Siberi raat,Siberi tõmmuvaeras,Siberi väike-lehelind,Sini-rägapart,Stepi-hallõgija,Stepi-pääsujooksur,Stepi-tuuletallaja,Stepikajakas,Stepikiivitaja,Stepikotkas,Stepilõoke,Stepipistrik,Stepiviu,Stepivuril,Suula,Suur-turteltuvi,Suur-veetallaja,Suurpiiritaja,Sõnnpea-sõtkas,Taigakiur,Taigatihane,Tarna-roolind,Triip-ritsiklind,Tundra-neppvigle,Tundrarüüt,Tutt-karakaara,Tõmmu-lehelind,Vahemere tormilind,Valgepära-rüdi,Valgesaba-kiivitaja,Vandelkajakas,Veisehaigur,Väike-lumehani,Väikealk,Väiketrapp,Vöötnokk-kajakas,Älverüdi,Ööhaigur', ','));

-- Per 0.05 degree cell. Protected species are left out (they have their own lists). GBIF "Mustvares" is mostly Hallvares, so not used.
create materialized view public.hotspot_rarity_month as
with o as (
  select species_name, observed_at::date as d, lat, lon from public.gbif_occurrences
  where country_code = 'EE' and species_name <> 'Mustvares'
  union all
  select species_name, observed_at::date, lat, lon from public.elurikkus_observations
)
select floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj, o.species_name, extract(month from o.d)::smallint as month,
       array_agg(distinct extract(year from o.d)::int) as years, count(distinct o.d)::int as days
from o join public.rarity_species r on r.name_et = o.species_name
where o.d >= date '2016-01-01' and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
  and not exists (select 1 from public.protected_species p where p.name_et = o.species_name)
group by 1, 2, 3, 4;
create unique index hotspot_rarity_month_pk on public.hotspot_rarity_month (gi, gj, species_name, month);

-- Best time in Estonia: the middle half of the days (one cell, one day = 1) in the first (Jan-Jul) and second (Aug-Dec) part of the year.
create materialized view public.hotspot_rarity_season as
with o as (
  select species_name, observed_at::date as d, lat, lon from public.gbif_occurrences
  where country_code = 'EE' and species_name <> 'Mustvares'
  union all
  select species_name, observed_at::date, lat, lon from public.elurikkus_observations
), u as (
  select distinct o.species_name, o.d, floor(o.lat / 0.05)::int as gi, floor(o.lon / 0.05)::int as gj
  from o join public.rarity_species r on r.name_et = o.species_name
  where o.d >= date '2016-01-01' and o.lat between 57.3 and 59.9 and o.lon between 21.3 and 28.5
    and not exists (select 1 from public.protected_species p where p.name_et = o.species_name)
)
select species_name, (case when extract(month from d) <= 7 then 1 else 2 end)::smallint as half,
       percentile_disc(0.25) within group (order by to_char(d, 'MM-DD')) as from_md,
       percentile_disc(0.75) within group (order by to_char(d, 'MM-DD')) as to_md
from u group by 1, 2
having count(*) >= 5 -- a span over 75 days says nothing, so it is left out
  and percentile_disc(0.75) within group (order by extract(doy from d)) - percentile_disc(0.25) within group (order by extract(doy from d)) <= 75;
create unique index hotspot_rarity_season_pk on public.hotspot_rarity_season (species_name, half);
revoke all on public.hotspot_rarity_month, public.hotspot_rarity_season from public, anon, authenticated;
analyze public.hotspot_rarity_month;
analyze public.hotspot_rarity_season;

-- The place and its 8 neighbour cells (about 10 km). A species counts when seen in 2 or more different years in the chosen months.
-- by_month: how many species pass that rule in each month, for the "best time" hint.
create function public.hotspot_rarities(p_gi int, p_gj int, p_months int[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with r as (
    select species_name, month, years, days from public.hotspot_rarity_month
    where gi between p_gi - 1 and p_gi + 1 and gj between p_gj - 1 and p_gj + 1
  ), y as (
    select r.species_name, count(distinct u.y)::int as years
    from r cross join lateral unnest(r.years) u(y) where r.month = any (p_months)
    group by r.species_name having count(distinct u.y) >= 2
  ), half as (
    select distinct on (species_name) species_name, half
    from (select species_name, case when month <= 7 then 1 else 2 end as half, sum(days) as days from r where month = any (p_months) group by 1, 2) x
    order by species_name, days desc, half
  ), m as (
    select month, count(*)::int as n
    from (select r.month, r.species_name from r cross join lateral unnest(r.years) u(y) group by 1, 2 having count(distinct u.y) >= 2) x
    group by month
  )
  select jsonb_build_object(
    'list', (select coalesce(jsonb_agg(jsonb_build_object('name', y.species_name, 'years', y.years, 'from', s.from_md, 'to', s.to_md)
                                       order by y.years desc, y.species_name), '[]'::jsonb)
             from y join half using (species_name) left join public.hotspot_rarity_season s on s.species_name = y.species_name and s.half = half.half),
    'by_month', (select jsonb_agg(coalesce(m.n, 0) order by g.k) from generate_series(1, 12) g(k) left join m on m.month = g.k));
$$;
revoke all on function public.hotspot_rarities(int, int, int[]) from public, anon, authenticated;

-- The nightly refresh is split in two, so each part stays far under the 120 s statement limit.
create or replace function public.refresh_hotspots()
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
  refresh materialized view concurrently public.hotspot_species_pentad;
  refresh materialized view concurrently public.hotspot_cell_pentad;
end;
$$;

create function public.refresh_hotspot_areas()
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
end;
$$;
revoke all on function public.refresh_hotspot_areas() from public, anon, authenticated;
select cron.schedule('hotspots-refresh-areas', '55 3 * * *', 'select public.refresh_hotspot_areas()');

-- New "rarities" from hotspot_rarities.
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
    'rarities', public.hotspot_rarities(h.gi, h.gj, v_months)
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;