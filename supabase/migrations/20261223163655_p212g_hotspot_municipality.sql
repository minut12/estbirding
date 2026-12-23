-- P212g: category I protected species of the municipality, for species whose records name only a municipality (Kassikakk).
-- Names only, never counted in any number. Elurikkus itself publishes the municipality, so nothing finer is revealed.
-- hotspot_municipality: 0.05 degree cell -> municipality. Borders: Haldus- ja asustusjaotus, Maa- ja Ruumiamet, 01.10.2018 (open data),
-- with Toila vald joined to Johvi vald (2025). Packed per row of cells: "gi:gj.name gj.name ... end.0", a name holds until the next gj.
create table public.hotspot_municipality (gi int not null, gj int not null, name text not null, primary key (gi, gj));
alter table public.hotspot_municipality enable row level security;
revoke all on public.hotspot_municipality from public, anon, authenticated;
insert into public.hotspot_municipality (gi, gj, name)
with n as (
  select string_to_array('Alutaguse vald,Anija vald,Antsla vald,Elva vald,Haapsalu linn,Haljala vald,Harku vald,Hiiumaa vald,Häädemeeste vald,Järva vald,Jõelähtme vald,Jõgeva vald,Jõhvi vald,Kadrina vald,Kambja vald,Kanepi vald,Kastre vald,Kehtna vald,Keila linn,Kihnu vald,Kiili vald,Kohila vald,Kohtla-Järve linn,Kose vald,Kuusalu vald,Loksa linn,Luunja vald,Lääne-Harju vald,Lääne-Nigula vald,Lääneranna vald,Lüganuse vald,Maardu linn,Muhu vald,Mulgi vald,Mustvee vald,Märjamaa vald,Narva linn,Narva-Jõesuu linn,Nõo vald,Otepää vald,Paide linn,Peipsiääre vald,Pärnu linn,Põhja-Pärnumaa vald,Põhja-Sakala vald,Põltsamaa vald,Põlva vald,Raasiku vald,Rae vald,Rakvere linn,Rakvere vald,Rapla vald,Ruhnu vald,Räpina vald,Rõuge vald,Saarde vald,Saaremaa vald,Saku vald,Saue vald,Setomaa vald,Sillamäe linn,Tallinn,Tapa vald,Tartu linn,Tartu vald,Tori vald,Tõrva vald,Türi vald,Valga vald,Viimsi vald,Viljandi linn,Viljandi vald,Vinni vald,Viru-Nigula vald,Vormsi vald,Väike-Maarja vald,Võru linn,Võru vald', ',') as names
), r as (
  select split_part(t, ':', 1)::int as gi, split_part(t, ':', 2) as p
  from string_to_table('1150:456.53 529.55 548.0|1151:465.53 525.69 529.55 547.60 548.0|1152:461.53 524.69 529.55 546.60 549.0|1153:464.53 523.69 529.55 530.3 531.55 543.78 545.55 546.78 547.60 548.78 549.0|1154:433.57 462.53 522.69 529.3 534.55 543.78 548.60 551.0|1155:434.57 464.53 520.69 529.3 536.55 539.78 548.60 551.0|1156:434.57 457.53 517.67 520.69 528.3 533.78 536.55 537.78 539.77 541.78 547.60 556.0|1157:436.57 457.53 487.9 515.67 521.69 528.3 533.78 551.60 557.0|1158:434.57 461.53 473.20 481.9 493.56 511.67 521.69 525.40 528.3 534.78 535.16 538.78 539.47 541.78 544.54 547.78 551.60 556.0|1159:434.57 461.53 473.20 483.9 494.56 505.34 512.67 522.69 525.40 532.16 539.47 543.54 549.60 554.0|1160:436.57 465.53 474.20 485.9 494.56 501.34 512.67 523.40 532.16 539.47 544.54 550.60 554.0|1161:434.57 469.20 483.43 485.9 494.56 501.34 515.72 516.67 521.4 524.40 526.4 527.40 531.16 539.47 546.54 551.60 553.0|1162:434.57 469.20 483.43 487.9 493.56 501.34 502.56 503.34 514.72 517.67 518.72 521.4 528.40 532.15 533.16 539.47 546.54 551.60 552.0|1163:429.57 469.20 482.43 487.9 493.56 502.34 514.72 521.4 528.39 530.15 534.16 535.15 537.47 546.54 551.0|1164:432.57 475.20 480.43 488.9 492.56 505.34 512.72 522.4 529.39 530.15 537.47 538.17 539.47 546.54 550.0|1165:428.57 469.30 477.43 488.9 493.56 505.45 506.34 509.72 522.4 529.39 532.15 535.17 547.54 550.0|1166:428.57 469.30 477.43 491.9 492.43 495.56 503.45 507.72 522.4 529.64 530.39 532.15 536.17 547.54 550.0|1167:430.57 470.30 478.43 491.66 493.43 500.45 506.72 511.71 513.72 523.4 530.64 536.27 539.17 547.54 549.65 551.0|1168:430.57 469.30 479.43 489.66 500.45 509.72 524.4 525.65 530.64 534.65 537.27 538.65 539.27 541.42 545.17 546.54 548.0|1169:435.57 467.33 470.30 479.43 489.66 500.45 515.72 516.45 517.72 523.65 537.42 539.65 540.42 545.0|1170:435.57 464.33 470.30 486.43 487.44 490.66 502.44 504.45 516.72 521.46 526.65 527.46 528.65 537.42 545.0|1171:437.57 461.33 462.57 463.33 469.30 486.44 491.66 494.44 497.66 498.44 505.45 515.72 516.45 517.72 519.46 528.65 537.42 545.0|1172:439.57 461.33 469.30 485.44 505.68 511.45 516.46 528.12 534.65 536.35 537.42 545.0|1173:439.57 447.8 455.57 461.33 467.30 486.36 488.44 498.18 499.44 506.68 514.10 515.45 516.46 525.12 535.35 539.42 544.0|1174:439.57 443.8 465.5 468.30 480.29 481.30 483.36 490.44 491.36 493.44 498.18 501.44 502.68 503.44 505.68 513.10 516.46 525.12 534.35 539.42 543.0|1175:439.8 465.5 475.29 476.30 477.29 483.36 494.18 501.68 512.10 520.46 525.12 534.35 541.42 542.0|1176:437.8 466.5 474.29 483.36 495.52 496.18 502.68 511.41 512.10 521.46 523.12 537.35 540.0|1177:435.8 464.75 466.5 474.29 483.36 492.52 496.18 502.68 510.41 515.10 523.12 528.76 529.12 535.35 540.0|1178:437.8 464.75 466.5 474.29 483.36 492.52 496.18 501.52 502.68 504.52 506.68 511.41 514.10 523.76 526.12 527.76 529.12 531.76 532.12 535.35 542.0|1179:439.8 461.75 468.29 470.5 471.29 472.5 473.29 482.36 491.52 497.18 500.52 506.68 510.41 516.10 523.76 531.73 536.35 542.1 555.0|1180:435.8 461.75 468.29 483.59 486.36 492.52 499.18 500.52 504.24 508.41 516.10 521.76 530.73 536.35 539.1 556.0|1181:437.8 462.75 468.29 482.59 487.36 491.52 504.24 508.41 511.10 514.41 516.10 519.63 521.76 529.73 536.1 556.0|1182:441.8 462.75 466.29 482.59 491.22 496.52 501.24 509.10 520.63 523.76 530.73 537.1 557.0|1183:441.8 462.75 466.29 476.28 483.59 491.22 499.24 509.2 510.10 520.63 525.76 529.73 539.31 544.1 558.0|1184:446.8 463.29 475.28 487.59 493.58 498.24 506.2 511.10 512.63 515.10 516.63 526.73 537.31 543.1 558.38 559.0|1185:454.8 466.29 474.28 489.59 491.58 496.21 499.49 502.48 505.2 513.63 522.14 524.51 527.73 535.31 542.1 548.13 549.1 553.13 554.38 561.37 563.0|1186:467.29 473.28 487.19 489.7 490.59 491.58 495.21 496.49 497.21 498.49 500.48 504.2 516.25 518.14 524.51 527.50 528.73 530.51 531.73 536.31 543.13 544.1 545.23 546.13 550.1 551.13 553.38 561.37 564.0|1187:467.29 474.28 486.7 489.59 491.7 492.62 496.49 500.48 504.11 505.2 514.25 519.14 525.51 532.73 534.74 535.31 544.13 551.23 552.13 554.38 563.37 565.0|1188:479.28 486.7 491.62 498.49 499.11 506.25 518.14 522.6 528.51 532.74 539.31 544.13 545.23 546.13 554.61 556.38 560.37 562.38 563.37 564.0|1189:486.7 491.62 498.70 499.32 501.11 505.25 517.14 519.6 520.14 521.6 528.74 539.31 543.13 554.61 560.38 562.0|1190:486.7 488.70 493.62 494.70 499.11 507.25 516.6 530.74 541.31 545.13 554.61 555.0|1191:488.70 493.62 495.70 503.11 510.25 514.26 515.25 517.6 531.74 542.13 547.0|1192:488.70 505.11 509.25 517.6 535.74 536.0|1193:491.70 508.25 518.6 531.0|1194:494.70 514.25 531.6 532.0|1196:527.6 528.0', '|') t
), s as (
  select r.gi, split_part(x, '.', 1)::int as gj, split_part(x, '.', 2)::int as k,
         lead(split_part(x, '.', 1)::int) over (partition by r.gi order by split_part(x, '.', 1)::int) as gj_end
  from r cross join lateral string_to_table(r.p, ' ') x
)
select s.gi, g.gj, n.names[s.k] from s cross join n cross join lateral generate_series(s.gj, s.gj_end - 1) g(gj) where s.k > 0;

create materialized view public.hotspot_municipality_protected as
select case when btrim(o.locality) = 'Toila vald' then 'Jõhvi vald' else btrim(o.locality) end as municipality, o.species_name
from public.elurikkus_observations o
join public.protected_species p on p.name_et = o.species_name and p.category = 1
where o.observer is not null
  and o.observed_at >= (now() at time zone 'Europe/Tallinn')::date - interval '3 years'
  and (btrim(o.locality) = 'Toila vald' or exists (select 1 from public.hotspot_municipality m where m.name = btrim(o.locality)))
group by 1, 2
having count(distinct lower(btrim(o.observer))) >= 2;
create unique index hotspot_municipality_protected_pk on public.hotspot_municipality_protected (municipality, species_name);
revoke all on public.hotspot_municipality_protected from public, anon, authenticated;
analyze public.hotspot_municipality;
analyze public.hotspot_municipality_protected;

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
  refresh materialized view concurrently public.hotspot_area_protected;
  refresh materialized view concurrently public.hotspot_area_species;
  refresh materialized view concurrently public.hotspot_area_trips;
  refresh materialized view concurrently public.hotspot_municipality_protected;
end;
$$;

-- New "municipality": its name and the category I species reported there that the 10 km square does not already list.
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
      from public.hotspot_municipality m where m.gi = h.gi and m.gj = h.gj)
  ) into v_out
  from public.hotspot_cells h where h.gi = p_gi and h.gj = p_gj;
  return v_out;
end;
$$;