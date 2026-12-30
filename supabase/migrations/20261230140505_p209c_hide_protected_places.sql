-- P209c: exact places of protected species leave every public table and function. Everyone gets the centre of the
-- fixed square (P209b, about 11 x 12 km) and the county; the originals are kept in protected_exact, for admins only.

set local lock_timeout = '5s';
set local statement_timeout = '90s';

alter table public.protected_species add column sci text, add column name_en text, add column ebird_code text;
update public.protected_species p set sci = x.sci_name, name_en = x.com_name_en, ebird_code = x.ebird_code
from (select distinct on (g.species_name) g.species_name, s.sci_name, s.com_name_en, s.ebird_code
      from public.gbif_taxon_keys g join public.species_info s on s.sci_name = g.species_lat order by g.species_name) x
where x.species_name = p.name_et;
do $$ begin
  if exists (select 1 from public.protected_species where sci is null or name_en is null or ebird_code is null) then
    raise exception 'a protected species has no scientific name, English name or eBird code';
  end if;
end $$;
alter table public.protected_species alter column sci set not null, alter column name_en set not null, alter column ebird_code set not null,
  add column name_key text generated always as (lower(name_et)) stored,
  add column sci_key text generated always as (lower(split_part(sci, ' ', 1) || ' ' || split_part(sci, ' ', 2))) stored;

create table public.protected_exact (
  src text not null, key text not null, data jsonb not null, saved_at timestamptz not null default now(),
  primary key (src, key)
);
alter table public.protected_exact enable row level security;
revoke all on public.protected_exact from public, anon, authenticated;
grant select on public.protected_exact to service_role;

-- Matches the Estonian name or the first two words of the scientific name.
create function public.protected_match(p_name text, p_sci text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.protected_species p where p.name_key = (select lower(btrim(p_name)))
      or p.sci_key = (select lower(split_part(btrim(p_sci), ' ', 1) || ' ' || split_part(btrim(p_sci), ' ', 2))))
$$;
create function public.protected_hidden(p_name text, p_sci text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.protected_match(p_name, p_sci) and not coalesce(public.has_role(auth.uid(), 'admin'), false)
$$;
-- A number becomes the square centre, anything else null.
create function public.protected_coord(v jsonb, is_lat boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then
    to_jsonb(case when is_lat then public.protected_area_lat(v::text::float8) else public.protected_area_lon(v::text::float8) end)
    else 'null'::jsonb end
$$;
-- 'area' marks what is already hidden, so a second pass changes nothing.
create function public.protected_sites(p_sites jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(s) <> 'object' or s ? 'area' then s else
      -- eta_basis holds the distance and the bearing from a public point, which together give the site away.
      s || jsonb_build_object('area', true, 'eta_basis', null, 'label', s->'county',
        'lat', public.protected_coord(s->'lat', true), 'lon', public.protected_coord(s->'lon', false))
    end order by n), '[]'::jsonb)
  from jsonb_array_elements(p_sites) with ordinality as x(s, n)
$$;
-- Report rows: sightings in Estonia (kind 'obs'), first spring records ('first') and predictions ('predicted').
create function public.protected_entries(p_rows jsonb, p_kind text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_rows) is distinct from 'array' then p_rows else (
    select coalesce(jsonb_agg(case
        when jsonb_typeof(e) <> 'object' or e ? 'area' or not public.protected_match(e->>'species_et', e->>'species_lat') then e
        when p_kind = 'first' then e || '{"area": true, "locality": null}'
        when p_kind = 'obs' then case when coalesce(e->>'country_code', 'EE') <> 'EE' then e else
          e || jsonb_build_object('area', true, 'lat', public.protected_coord(e->'lat', true), 'lng', public.protected_coord(e->'lng', false),
            'location', coalesce(e->>'region', e->>'sub_region', ''), 'region', null, 'sub_id', null, 'description_et', null, 'comparison_et', null,
            'rarity_reason', case when exists (select 1 from regexp_split_to_table(lower(coalesce(e->>'location', '')), '[^[:alpha:]]+') w
                                               where length(w) >= 4 and strpos(lower(coalesce(e->>'rarity_reason', '')), left(w, greatest(4, length(w) - 2))) > 0)
                             then null else e->'rarity_reason' end) end
        else e || jsonb_build_object('area', true)
          || case when e ? 'ee_last_location' then '{"ee_last_location": null}'::jsonb else '{}'::jsonb end
          || case when e ? 'likely_arrival_sites_et' then '{"likely_arrival_sites_et": []}'::jsonb else '{}'::jsonb end
          || case when jsonb_typeof(e->'predicted_sites') = 'array' then jsonb_build_object('predicted_sites', public.protected_sites(e->'predicted_sites')) else '{}'::jsonb end
          || case when jsonb_typeof(e->'sites') = 'array' then jsonb_build_object('sites', public.protected_sites(e->'sites')) else '{}'::jsonb end
      end order by n), '[]'::jsonb)
    from jsonb_array_elements(p_rows) with ordinality as x(e, n)) end
$$;

-- Null when the text names the place of a protected sighting in Estonia; a municipality, town or county may stay.
-- Rows already hidden carry only the county, so they are not compared again.
create function public.protected_text(p_text jsonb, p_rows jsonb, p_place text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_text) = 'string' and jsonb_typeof(p_rows) = 'array' and exists (
      select 1 from jsonb_array_elements(p_rows) e
        cross join lateral regexp_split_to_table(lower(regexp_replace(coalesce(e->>p_place, ''), '[[:alpha:]-]+ (vald|linn|maakond)|[[:alpha:]-]*maa\M', '', 'gi')), '[^[:alpha:]]+') w
      where length(w) >= 5 and not e ? 'area' and coalesce(e->>'country_code', 'EE') = 'EE' and public.protected_match(e->>'species_et', e->>'species_lat')
        and strpos(lower(p_text#>>'{}'), left(w, greatest(5, length(w) - 2))) > 0
      union all
      -- Short names such as Eru: the first word of the place, with its capital letter.
      select 1 from jsonb_array_elements(p_rows) e cross join lateral substring(e->>p_place from '^[[:upper:]][[:lower:]]{2,3}\M') f
      where not e ? 'area' and e->>p_place !~ ' (vald|linn|maakond)$' and coalesce(e->>'country_code', 'EE') = 'EE' and public.protected_match(e->>'species_et', e->>'species_lat')
        and p_text#>>'{}' ~ ('\m' || f))
    then 'null'::jsonb else p_text end
$$;

-- One row per species. An upsert passes here twice (insert, then update with the already hidden values), and the
-- refresh writes its own last answer back, so a hidden point or place never replaces the saved original.
create function public.protected_cache_hide() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  s jsonb;
  hidden jsonb;
  f text;
  places text[] := case tg_table_name when 'ebird_cache' then array['location_name', 'sub_id'] else array['locality', 'municipality', 'open_url'] end;
begin
  if tg_table_name = 'ebird_cache' then
    if not exists (select 1 from public.protected_species p where p.name_en = j->>'species_name' or p.ebird_code = j->>'species_code') then return new; end if;
  elsif not public.protected_match(j->>'species_name', null) then return new;
  end if;
  hidden := j || jsonb_build_object('lat', public.protected_coord(j->'lat', true), 'lon', public.protected_coord(j->'lon', false));
  foreach f in array places loop
    hidden := hidden || jsonb_build_object(f, case when f = 'open_url' then j->'search_url' else 'null'::jsonb end);
  end loop;
  select data into s from public.protected_exact where src = tg_table_name and key = j->>'species_name';
  if j->'lat' = hidden->'lat' and j->'lon' = hidden->'lon'
     and public.protected_coord(s->'lat', true) = j->'lat' and public.protected_coord(s->'lon', false) = j->'lon' then
    j := j || jsonb_build_object('lat', s->'lat', 'lon', s->'lon');
  end if;
  if left(s->>'t', 10) = left(j->>'t', 10) then
    foreach f in array places loop
      if j->f = hidden->f then j := j || jsonb_build_object(f, s->f); end if;
    end loop;
  end if;
  insert into public.protected_exact as x (src, key, data) values (tg_table_name, j->>'species_name', j)
  on conflict (src, key) do update set data = excluded.data, saved_at = now() where x.data is distinct from excluded.data;
  new := jsonb_populate_record(new, hidden);
  return new;
end $$;

create function public.protected_snapshot_hide() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n text; p jsonb; h jsonb;
begin
  if jsonb_typeof(new.points_json) is distinct from 'object' then return new; end if;
  for n in select k from jsonb_object_keys(new.points_json) k where public.protected_match(k, null) loop
    p := new.points_json->n;
    continue when jsonb_typeof(p) <> 'object';
    h := p || jsonb_build_object('lat', public.protected_coord(p->'lat', true), 'lon', public.protected_coord(p->'lon', false), 'locality', null, 'municipality', null)
           || case when p ? 'districts' then '{"districts": null}'::jsonb else '{}'::jsonb end
           || case when p ? 'eestiOmavalitsused' then '{"eestiOmavalitsused": null}'::jsonb else '{}'::jsonb end;
    continue when h = p;
    insert into public.protected_exact (src, key, data) values ('linnuliigid_snapshot', n, p)
    on conflict (src, key) do update set data = excluded.data, saved_at = now();
    new.points_json := jsonb_set(new.points_json, array[n], h);
  end loop;
  return new;
end $$;

create function public.protected_report_hide() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  h jsonb := '{}';
  orig jsonb;
begin
  if tg_table_name = 'vaatluste_raport' then
    h := jsonb_build_object('estonia_entries', public.protected_entries(j->'estonia_entries', 'obs'),
      'intro_et', public.protected_text(j->'intro_et', j->'estonia_entries', 'location'),
      -- This text lists every sighting with its place, and the app does not show it.
      'estonia_narrative_et', case when j->'estonia_narrative_et' <> 'null' and exists (
          select 1 from jsonb_array_elements(case when jsonb_typeof(j->'estonia_entries') = 'array' then j->'estonia_entries' else '[]' end) e
          where coalesce(e->>'country_code', 'EE') = 'EE' and public.protected_match(e->>'species_et', e->>'species_lat')) then 'null'::jsonb else j->'estonia_narrative_et' end,
      'source_data', case when j->'source_data' ? 'estonia' then (j->'source_data') || jsonb_build_object('estonia', public.protected_entries(j->'source_data'->'estonia', 'obs')) else j->'source_data' end);
  elsif tg_table_name = 'elurikkus_raport' then
    h := jsonb_build_object('estonia_entries', public.protected_entries(j->'estonia_entries', 'obs'),
      'kevadranne_arrivals', public.protected_entries(j->'kevadranne_arrivals', 'first'),
      'intro_et', public.protected_text(j->'intro_et', j->'estonia_entries', 'location'),
      'kevadranne_narrative_et', public.protected_text(public.protected_text(j->'kevadranne_narrative_et', j->'estonia_entries', 'location'), j->'kevadranne_arrivals', 'locality'));
  else
    h := jsonb_build_object('entries', public.protected_entries(j->'entries', 'predicted'),
      'corridor_watchlist', public.protected_entries(j->'corridor_watchlist', 'predicted'),
      'evidence_lists', case when j->'evidence_lists' ? 'hooaeg' then (j->'evidence_lists') || jsonb_build_object('hooaeg', public.protected_entries(j->'evidence_lists'->'hooaeg', 'predicted')) else j->'evidence_lists' end);
  end if;
  -- Only the columns that change; a later write of one column keeps the saved others.
  select jsonb_object_agg(k, j->k) into orig from jsonb_object_keys(h) k where h->k is distinct from j->k;
  if orig is null then return new; end if;
  insert into public.protected_exact as x (src, key, data) values (tg_table_name, j->>'id', orig)
  on conflict (src, key) do update set data = x.data || excluded.data, saved_at = now();
  new := jsonb_populate_record(new, (select jsonb_object_agg(k, h->k) from jsonb_object_keys(orig) k));
  return new;
end $$;

create trigger protected_hide before insert or update on public.elurikkus_cache for each row execute function public.protected_cache_hide();
create trigger protected_hide before insert or update on public.ebird_cache for each row execute function public.protected_cache_hide();
create trigger protected_hide before insert or update of points_json on public.linnuliigid_snapshot for each row execute function public.protected_snapshot_hide();
create trigger protected_hide before insert or update of estonia_entries, source_data, intro_et, estonia_narrative_et on public.vaatluste_raport for each row execute function public.protected_report_hide();
create trigger protected_hide before insert or update of estonia_entries, kevadranne_arrivals, intro_et, kevadranne_narrative_et on public.elurikkus_raport for each row execute function public.protected_report_hide();
create trigger protected_hide before insert or update of entries, corridor_watchlist, evidence_lists on public.toenaosus_raport for each row execute function public.protected_report_hide();

-- What is stored today goes through the same triggers.
update public.elurikkus_cache set lat = lat;
update public.ebird_cache set lat = lat;
update public.linnuliigid_snapshot set points_json = points_json;
update public.vaatluste_raport set estonia_entries = estonia_entries;
update public.elurikkus_raport set estonia_entries = estonia_entries;
update public.toenaosus_raport set entries = entries;

-- The originals for admins: the two caches, the snapshot and the newest report of each kind.
create function public.get_protected_exact() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.has_role(auth.uid(), 'admin'), false) then raise exception 'admins only' using errcode = '42501'; end if;
  return (select coalesce(jsonb_object_agg(src, m), '{}'::jsonb) from (
      select src, jsonb_object_agg(key, data) m from public.protected_exact
      where src in ('elurikkus_cache', 'ebird_cache', 'linnuliigid_snapshot') group by src) c)
    || (select coalesce(jsonb_object_agg(x.src, x.data || jsonb_build_object('id', x.key)), '{}'::jsonb) from public.protected_exact x
      where (x.src, x.key) in (
        (select 'vaatluste_raport', id::text from public.vaatluste_raport order by generated_at desc limit 1) union all
        (select 'elurikkus_raport', id::text from public.elurikkus_raport order by generated_at desc limit 1) union all
        (select 'toenaosus_raport', id::text from public.toenaosus_raport order by generated_at desc limit 1)));
end $$;

create or replace function public.get_kevadranne_v2(p_year integer default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $function$
  with y as (
    select coalesce(p_year, extract(year from (now() at time zone 'Europe/Tallinn'))::int) as yr
  ),
  b as (
    select yr,
           make_date(yr - 1, 12, 1) as w0,   -- winter start
           make_date(yr, 2, 1)      as feb,  -- Dec-Jan presence ends
           make_date(yr, 3, 1)      as mar,  -- winter window ends
           make_date(yr, 7, 1)      as y1    -- season ends
    from y
  ),
  days as (
    select o.species_name as sp, o.observed_at as d, count(*)::int as n
    from public.elurikkus_observations o, b
    where o.observed_at >= b.w0 and o.observed_at < b.y1 and o.species_name <> ''
      and coalesce(o.behavior, '') not in ('n', 'X')
    group by 1, 2
  ),
  gaps as (
    select sp, d, n, lag(d) over (partition by sp order by d) as prev_d
    from days
  ),
  sp as (
    select g.sp,
           bool_or(g.d < b.feb) as dj,
           min(g.d) filter (where g.d >= b.feb and g.d < b.mar
                              and (g.prev_d is null or g.d - g.prev_d > 21)) as feb_gap,
           min(g.d) filter (where g.d >= b.feb) as first_from_feb,
           min(g.d) filter (where g.d >= b.mar) as first_from_mar
    from gaps g, b
    group by g.sp
  ),
  arr as (
    select s.sp,
           case when not s.dj then s.first_from_feb
                else coalesce(s.feb_gap, s.first_from_mar) end as f
    from sp s
  ),
  win as (
    select d.sp, sum(d.n)::int as w, max(d.d) as wl
    from days d join sp s using (sp) join arr a using (sp), b
    where s.dj and d.d < b.mar and (a.f is null or d.d < a.f)
    group by d.sp
  ),
  first_rec as (
    select distinct on (o.species_name)
           o.species_name as sp, o.locality, o.county, o.observer, o.sub_id
    from arr a
    join public.elurikkus_observations o on o.species_name = a.sp and o.observed_at = a.f
     and coalesce(o.behavior, '') not in ('n', 'X')
    order by o.species_name, o.observed_dt nulls last, o.id
  ),
  wk as (
    select d.sp, least(26, ((extract(doy from d.d)::int - 1) / 7) + 1) as k, sum(d.n)::int as n
    from days d, b
    where d.d >= make_date(b.yr, 1, 1)
    group by 1, 2
  ),
  wka as (
    select s.sp, jsonb_agg(coalesce(wk.n, 0) order by g.k) as arr
    from sp s cross join generate_series(1, 26) as g(k)
    left join wk on wk.sp = s.sp and wk.k = g.k
    group by s.sp
  )
  select jsonb_build_object(
    'y', (select yr from b),
    's', coalesce(jsonb_object_agg(a.sp, jsonb_build_object(
           'w',  coalesce(w.w, 0),
           'wl', w.wl,
           'f',  a.f,
           -- P209c: a protected species shows its county only, except to admins.
           'fp', case when h.hide then null else fr.locality end,
           'fc', fr.county,
           'fo', fr.observer,
           'fid', case when h.hide then null else fr.sub_id end,
           'wk', wka.arr)), '{}'::jsonb))
  from arr a
  left join win w using (sp)
  left join first_rec fr using (sp)
  join wka using (sp)
  cross join lateral (select public.protected_hidden(a.sp, null) as hide) h;
$function$;

CREATE OR REPLACE FUNCTION public.get_observer_latest_obs_v2(p_species text, p_sci text, p_observer text)
 RETURNS TABLE(state text, observed_at date, locality text, county text, individual_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net', 'extensions'
AS $function$
declare
  v_name text := btrim(coalesce(p_observer, ''));
  v_key text := lower(btrim(coalesce(p_observer, '')));
  f public.elurikkus_observer_fetch%rowtype;
  v_found boolean;
  r record;
begin
  if v_name !~ '^[[:alpha:]][[:alpha:] .''-]{3,78}[[:alpha:].]$' then
    state := 'invalid'; return next; return;
  end if;

  select * into f from public.elurikkus_observer_fetch where observer = v_key;
  v_found := found;
  -- start (or refresh after 6 h) the reading
  if not v_found or (f.completed_at is not null and f.requested_at < now() - interval '6 hours') then
    if (select count(*) from public.elurikkus_observer_fetch x where x.requested_at > now() - interval '1 hour') < 30 then
      insert into public.elurikkus_observer_fetch as t (observer, name, rid, requested_at)
      values (v_key, v_name, public._observer_ask(v_name, '* TO *', true), now())
      on conflict (observer) do update set name = excluded.name, rid = excluded.rid, requested_at = now(), completed_at = null
      where t.completed_at is not null and t.requested_at < now() - interval '6 hours';
    end if;
  elsif f.completed_at is null then
    perform public._observer_advance(v_key, false);
  end if;
  select * into f from public.elurikkus_observer_fetch where observer = v_key;

  -- answer: newest dated record of this species (own history, else the shared table)
  -- P209c: a protected species shows its county only, except to admins.
  for r in
    select * from (
      select o.observed_at, o.locality, o.county, o.individual_count
      from public.elurikkus_observer_obs o
      where o.observer = v_key and o.observed_at is not null and o.individual_count is distinct from 0
        -- P131b: Estonian name decides; the scientific name only for records without one
        -- (Elurikkus 'vares' = Corvus corone s.l. must not count as Mustvares)
        and (lower(o.common_name_est) = lower(p_species)
             or (o.common_name_est is null and p_sci is not null and p_sci <> ''
                 and (o.taxon_name = p_sci or o.taxon_name like p_sci || ' %')))
      union all
      select e.observed_at, e.locality, e.county, e.individual_count
      from public.elurikkus_observations e
      where e.species_name = p_species and e.individual_count is distinct from 0
        and e.observer ~* ('(^|,\s*)' || regexp_replace(v_name, '([.])', '\\\1', 'g') || '\s*(,|$)')
    ) u
    order by u.observed_at desc nulls last
    limit 1
  loop
    state := 'ok'; observed_at := r.observed_at;
    locality := case when public.protected_hidden(p_species, p_sci) then null else r.locality end;
    county := r.county; individual_count := r.individual_count;
    return next; return;
  end loop;

  -- Without the whole history "never seen" would be too early to say.
  state := case when f.observer is not null and f.completed_at is not null and (f.total = 0 or f.whole_at is not null) then 'none' else 'loading' end;
  return next;
end $function$;

revoke execute on function public.protected_match(text, text), public.protected_hidden(text, text), public.protected_coord(jsonb, boolean),
  public.protected_sites(jsonb), public.protected_entries(jsonb, text), public.protected_text(jsonb, jsonb, text), public.protected_cache_hide(), public.protected_snapshot_hide(),
  public.protected_report_hide(), public.get_protected_exact() from public, anon, authenticated;
grant execute on function public.get_protected_exact() to authenticated;
-- v1 has no caller left; v2 above replaced it.
revoke execute on function public.get_observer_latest_obs(text, text) from public, anon, authenticated;