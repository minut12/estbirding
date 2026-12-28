-- P230: whole Elurikkus histories, also of people with 200 000 records (P131 read at most the newest 5000).
-- One question every 6 hours gives the number of records, the number per year and the newest 5000. A shorter history is
-- complete with that. A longer one is read in the background year by year, for Pesakast users only, and later only the
-- years whose number has changed are read again. Only birds in Estonia with a date; "looked for and not found" is left out.
alter table public.elurikkus_observer_fetch
  add column name text, add column rid bigint, add column wanted boolean not null default false,
  add column whole_at timestamptz, add column full_at timestamptz, add column facets jsonb not null default '{}', add column years jsonb not null default '{}';
comment on column public.elurikkus_observer_fetch.wanted is 'P230: read the whole history, not only the newest 5000';
comment on column public.elurikkus_observer_fetch.whole_at is 'P230: last time every record was known; null = some are missing';
comment on column public.elurikkus_observer_fetch.full_at is 'P230: start of the last reading of every year; again after 30 days, for changes that leave the number of records the same';
comment on column public.elurikkus_observer_fetch.facets is 'P230: records per year as Elurikkus says; years = the same for the years that are read';
update public.elurikkus_observer_fetch set whole_at = completed_at where total between 1 and 5000 and completed_at is not null;
update public.elurikkus_observer_fetch set requested_at = now() - interval '7 hours', completed_at = coalesce(completed_at, now()) where total > 5000 or completed_at is null;

create table public.elurikkus_observer_steps (
  observer text not null, year int not null, d_from date not null, got int not null default 0,
  rid bigint, asked_at timestamptz, tries int not null default 0, started_at timestamptz not null default now(),
  primary key (observer, year));
alter table public.elurikkus_observer_steps enable row level security;
revoke all on public.elurikkus_observer_steps from anon, authenticated;
comment on table public.elurikkus_observer_steps is 'P230: years of long histories that are still to be read';

create table public.pesakast_cache (
  user_id uuid not null references auth.users(id) on delete cascade, names text not null, stamp timestamptz not null, data jsonb not null,
  primary key (user_id));
alter table public.pesakast_cache enable row level security;
revoke all on public.pesakast_cache from anon, authenticated;
comment on table public.pesakast_cache is 'P230: _pesakast_data of users with more than 20 000 records, counted in the background; empty it when _pesakast_data changes';

create function public._observer_ask(p_name text, p_dates text, p_newest boolean) returns bigint
language sql security definer set search_path to 'public', 'net', 'extensions'
as $function$
  select net.http_post(
    'https://elurikkus.ee/api/occurrences/search',
    body => jsonb_build_object(
      'q', 'recorded_by:"' || p_name || '" AND class:Aves AND country:Estonia AND NOT occurrence_status:absent AND event_date:[' || p_dates || ']',
      'facets', case when p_newest then '[{"field":"year","limit":300}]'::jsonb else '[]'::jsonb end,
      'pagination', jsonb_build_object('offset', 0, 'limit', 5000,
        'order', jsonb_build_object('by', 'event_datetime_point', 'ascending', not p_newest))),
    headers => '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds => 100000)
$function$;

create function public._observer_ingest(p_key text, p_results jsonb) returns void
language sql security definer set search_path to ''
as $function$
  insert into public.elurikkus_observer_obs as o (observer, sub_id, taxon_name, common_name_est, observed_at, locality, county, individual_count, fetched_at)
  select distinct on (x->>'id') p_key, x->>'id', x->>'taxon_name', nullif(x->>'common_name_est', ''),
         case when pg_input_is_valid(left(x->>'event_date', 10), 'date') then left(x->>'event_date', 10)::date end,
         left(coalesce(nullif(x->>'locality', ''), nullif(x->>'municipality', ''), nullif(x->>'county', '')), 200),
         left(nullif(x->>'county', ''), 100),
         case when x->>'individual_count' ~ '^\d{1,9}$' then (x->>'individual_count')::int end,
         now()
  from jsonb_array_elements(p_results) x
  where x->>'id' ~ '^\d+$'
    -- P131b: the Elurikkus phrase query also matches partial names; keep exact observers only
    and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(x->'recorded_by') = 'array'
                   then x->'recorded_by' else '[]'::jsonb end) rb where lower(btrim(rb)) = p_key)
  order by x->>'id'
  on conflict (observer, sub_id) do update set taxon_name = excluded.taxon_name, common_name_est = excluded.common_name_est,
    observed_at = excluded.observed_at, locality = excluded.locality, county = excluded.county,
    individual_count = excluded.individual_count, fetched_at = excluded.fetched_at
$function$;

-- Which years are still to be read: those whose number of records is not the one read before.
create function public._observer_plan(p_key text) returns int
language plpgsql security definer set search_path to ''
as $function$
declare n int;
begin
  -- Without the number of every year nothing can be said about what is missing.
  if (select f.total > coalesce((select sum(v::int) from jsonb_each_text(f.facets) e(k, v)), 0) from public.elurikkus_observer_fetch f where f.observer = p_key) then
    update public.elurikkus_observer_fetch set completed_at = coalesce(completed_at, now()) where observer = p_key;
    return 0;
  end if;
  update public.elurikkus_observer_fetch set years = '{}', full_at = now() where observer = p_key and (full_at is null or full_at < now() - interval '30 days');
  -- A year that Elurikkus no longer has is gone here too.
  delete from public.elurikkus_observer_obs o using public.elurikkus_observer_fetch f
  where f.observer = p_key and o.observer = p_key and f.facets <> '{}'
    and (o.observed_at is null or not f.facets ? extract(year from o.observed_at)::int::text);
  update public.elurikkus_observer_fetch f
  set years = coalesce((select jsonb_object_agg(y.key, y.value) from jsonb_each(f.years) y where f.facets ? y.key), '{}')
  where f.observer = p_key;
  insert into public.elurikkus_observer_steps (observer, year, d_from)
  select p_key, x.key::int, make_date(x.key::int, 1, 1)
  from public.elurikkus_observer_fetch f cross join lateral jsonb_each(f.facets) x
  where f.observer = p_key and x.value is distinct from f.years -> x.key and x.key ~ '^[12]\d{3}$'
  on conflict do nothing;
  select count(*) into n from public.elurikkus_observer_steps where observer = p_key;
  update public.elurikkus_observer_fetch
  set completed_at = case when n = 0 then now() end, whole_at = case when n = 0 then now() else whole_at end where observer = p_key;
  return n;
end $function$;

-- Takes in what Elurikkus has answered and asks for more. p_heavy = the background job, which has time for large answers.
create function public._observer_advance(p_key text, p_heavy boolean) returns void
language plpgsql security definer set search_path to ''
as $function$
declare
  f public.elurikkus_observer_fetch%rowtype;
  s public.elurikkus_observer_steps%rowtype;
  v_status int; v_len int; j jsonb; n int; v_count int; v_last date; v_next date;
begin
  select * into f from public.elurikkus_observer_fetch where observer = p_key for update skip locked;
  if not found or f.completed_at is not null then return; end if;

  if f.rid is not null then
    select r.status_code, octet_length(r.content) into v_status, v_len from net._http_response r where r.id = f.rid;
    if not found and f.requested_at > now() - interval '3 minutes' then return; end if;
    if v_status = 200 and v_len > 3000000 and not p_heavy then return; end if;
    j := null;
    -- An answer that cannot be read counts as none.
    begin
      if v_status = 200 then
        select r.content::jsonb into j from net._http_response r where r.id = f.rid and r.content like '{%';
      end if;
      if jsonb_typeof(j->'results') = 'array' and (jsonb_array_length(j->'results') >= (j->>'count')::int
          or (select sum((y->>'count')::int) from jsonb_array_elements(j#>'{facets,terms,year}') y) >= (j->>'count')::int) then
        perform public._observer_ingest(p_key, j->'results');
      else
        j := null;
      end if;
    exception when others then
      raise warning 'observer history %: %', p_key, sqlerrm;
      j := null;
    end;
    delete from net._http_response r where r.id = f.rid;
    if j is null then
      -- No usable answer: the saved history stays; the next try is after 6 hours.
      update public.elurikkus_observer_fetch set rid = null, completed_at = now() where observer = p_key;
      return;
    end if;
    v_count := coalesce((j->>'count')::int, 0);
    n := jsonb_array_length(j->'results');
    update public.elurikkus_observer_fetch
    set rid = null, total = v_count,
        facets = coalesce((select jsonb_object_agg(y->>'value', (y->>'count')::int) from jsonb_array_elements(j#>'{facets,terms,year}') y), '{}')
    where observer = p_key returning * into f;
    if v_count = 0 then
      update public.elurikkus_observer_fetch set completed_at = now(), whole_at = null where observer = p_key;
    elsif n >= v_count then
      -- Everything is here, so older rows were deleted in Elurikkus.
      delete from public.elurikkus_observer_obs where observer = p_key and fetched_at < f.requested_at;
      delete from public.elurikkus_observer_steps where observer = p_key;
      update public.elurikkus_observer_fetch set completed_at = now(), whole_at = now(), years = facets where observer = p_key;
    elsif f.wanted then
      perform public._observer_plan(p_key);
    else
      update public.elurikkus_observer_fetch set completed_at = now(), whole_at = null where observer = p_key;
    end if;
  end if;
  if not p_heavy then return; end if;

  for s in select * from public.elurikkus_observer_steps where observer = p_key and rid is not null order by year desc loop
    select r.status_code into v_status from net._http_response r where r.id = s.rid;
    if not found and s.asked_at > now() - interval '3 minutes' then continue; end if;
    j := null;
    begin
      if v_status = 200 then
        select r.content::jsonb into j from net._http_response r where r.id = s.rid and r.content like '{%';
      end if;
      -- Fewer records than the year has: not to be believed, the saved ones would be deleted.
      if jsonb_typeof(j->'results') = 'array' and (s.got > 0 or (j->>'count')::int >= (f.facets->>s.year::text)::int) then
        perform public._observer_ingest(p_key, j->'results');
      else
        j := null;
      end if;
    exception when others then
      raise warning 'observer history % %: %', p_key, s.year, sqlerrm;
      j := null;
    end;
    delete from net._http_response r where r.id = s.rid;
    if j is null then
      update public.elurikkus_observer_steps set rid = null, tries = tries + 1 where observer = p_key and year = s.year;
      continue;
    end if;
    n := jsonb_array_length(j->'results');
    if n >= coalesce((j->>'count')::int, 0) then
      delete from public.elurikkus_observer_obs
      where observer = p_key and observed_at between make_date(s.year, 1, 1) and make_date(s.year, 12, 31) and fetched_at < s.started_at;
      update public.elurikkus_observer_fetch set years = years || jsonb_build_object(s.year::text, facets -> s.year::text) where observer = p_key;
      delete from public.elurikkus_observer_steps where observer = p_key and year = s.year;
    else
      -- The answer is in the order of time (UTC), so the day before the last one may lack records too.
      select max(left(x->>'event_date', 10)::date) into v_last from jsonb_array_elements(j->'results') x
      where pg_input_is_valid(left(x->>'event_date', 10), 'date');
      v_next := greatest(coalesce(v_last, s.d_from) - 1, s.d_from + 1);
      update public.elurikkus_observer_steps set d_from = v_next, got = got + n, rid = null, tries = 0 where observer = p_key and year = s.year;
    end if;
  end loop;

  -- A year that fails five times is left for the next round. A history that was whole keeps its saved records and its old time.
  delete from public.elurikkus_observer_steps where observer = p_key and tries >= 5;

  select * into f from public.elurikkus_observer_fetch where observer = p_key;
  if f.completed_at is null and not exists (select 1 from public.elurikkus_observer_steps where observer = p_key) then
    update public.elurikkus_observer_fetch
    set completed_at = now(), whole_at = case when f.years = f.facets then now() else whole_at end where observer = p_key;
  end if;
  -- Four questions at a time, the newest years first.
  for s in select * from public.elurikkus_observer_steps q where q.observer = p_key and q.rid is null order by q.year desc
    limit greatest(0, 4 - (select count(*) from public.elurikkus_observer_steps where rid is not null))
  loop
    update public.elurikkus_observer_steps
    set rid = public._observer_ask(f.name, to_char(s.d_from, 'YYYY-MM-DD') || ' TO ' || s.year || '-12-31', false), asked_at = now()
    where observer = p_key and year = s.year;
  end loop;
end $function$;

-- One observer: busy, loading, failed, not_found or ok. A long history that was whole before stays ok while it is read again.
create function public._observer_state(p_key text) returns text
language sql stable security definer set search_path to ''
as $function$
  select coalesce((select case
    when f.completed_at is null and (f.total is null or f.total <= 5000 or f.whole_at is null) then 'loading'
    when f.total is null then 'failed' when f.total = 0 then 'not_found' else 'ok' end
    from public.elurikkus_observer_fetch f where f.observer = p_key), 'busy')
$function$;

-- The first name and the second one, as keys.
create function public._observer_keys(p_key text) returns setof text
language sql stable security definer set search_path to ''
as $function$
  select p_key union all select lower(a.name) from public._observer_alias(p_key) a(name) where a.name is not null
$function$;

-- The records of the first name and the second one, each record once.
create or replace function public._observer_rows(p_key text) returns setof public.elurikkus_observer_obs
language sql stable security definer set search_path to ''
as $function$
  select distinct on (o.sub_id) o.*
  from public._observer_keys(p_key) k(observer) join public.elurikkus_observer_obs o on o.observer = k.observer
  where o.individual_count is distinct from 0
  order by o.sub_id, o.fetched_at desc, o.observer
$function$;

-- Starts the reading of both names, refreshes it after 6 h, takes in small answers and asks for the whole history.
create or replace function public._observer_refresh(p_name text) returns table (state text, updated_at timestamptz)
language plpgsql security definer set search_path to ''
as $function$
declare
  v_key text := lower(p_name);
  v_alias text := public._observer_alias(v_key);
  v_state text; v_second text; v_who text;
begin
  -- The empty species finds no record.
  select x.state into v_state from public.get_observer_latest_obs_v2('', null, p_name) x limit 1;
  if v_state = 'invalid' then return query select 'invalid_name'::text, null::timestamptz; return; end if;
  if v_alias is not null then perform public.get_observer_latest_obs_v2('', null, v_alias); end if;
  for v_who in select k from public._observer_keys(v_key) k loop
    -- Never waits for the background job; the next question of the page sets it then.
    update public.elurikkus_observer_fetch f set wanted = true
    where f.observer = (select q.observer from public.elurikkus_observer_fetch q where q.observer = v_who and not q.wanted for update skip locked);
    -- The newest 5000 were enough for the map; Pesakast needs the rest.
    if found and exists (select 1 from public.elurikkus_observer_fetch f where f.observer = v_who and f.completed_at is not null and f.total > 5000 and f.whole_at is null) then
      perform public._observer_plan(v_who);
    end if;
  end loop;
  v_state := public._observer_state(v_key);
  if v_alias is not null then
    v_second := public._observer_state(lower(v_alias));
    -- The first name decides; the second one can only be waited for, or stand in when the first has no records.
    v_state := case when v_state = 'busy' then 'busy'
                    when 'loading' in (v_state, v_second) then 'loading'
                    when v_state = 'not_found' and v_second in ('ok', 'failed') then v_second else v_state end;
  end if;
  return query select v_state, case when v_state <> 'loading' then
    (select min(coalesce(f.whole_at, f.completed_at)) from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))) end;
end $function$;

-- How far a long history is: records read, all of them, and about when it is ready.
create function public._observer_progress(p_key text) returns jsonb
language sql stable security definer set search_path to ''
as $function$
  select jsonb_build_object('total', q.total, 'read', least(q.n, q.total),
    'readyAt', date_trunc('minute', now()) + make_interval(mins => 2 + ceil(q.pages / 4.0)::int))
  from (
    select sum(f.total)::int as total,
           sum((select count(*) from public.elurikkus_observer_obs o where o.observer = f.observer))::int as n,
           coalesce(sum((select sum(1 + greatest(0, coalesce((f.facets ->> s.year::text)::int, 0) - s.got) / 4500)
                         from public.elurikkus_observer_steps s where s.observer = f.observer)), 0)::int as pages
    from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(p_key))
  ) q where q.total > 5000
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
    state := 'ok'; observed_at := r.observed_at; locality := r.locality; county := r.county; individual_count := r.individual_count;
    return next; return;
  end loop;

  -- Without the whole history "never seen" would be too early to say.
  state := case when f.observer is not null and f.completed_at is not null and (f.total = 0 or f.whole_at is not null) then 'none' else 'loading' end;
  return next;
end $function$;

CREATE OR REPLACE FUNCTION public.get_my_observer_alias(p_retry boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text; v_status text; v_alias text; v_key text;
  f public.elurikkus_observer_fetch%rowtype;
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = '42501'; end if;
  select p.status, lower(btrim(p.elurikkus_observer)) into v_status, v_name from public.profiles p where p.id = auth.uid();
  if v_status = 'disabled' then raise exception 'account disabled' using errcode = '42501'; end if;
  v_alias := public._observer_alias(v_name);
  if v_alias is null then return jsonb_build_object('state', 'none', 'records', 0); end if;
  v_key := lower(v_alias);
  if p_retry then
    update public.elurikkus_observer_fetch q
    set name = v_alias, rid = public._observer_ask(v_alias, '* TO *', true), total = null, requested_at = now(), completed_at = null
    where q.observer = v_key and q.completed_at is not null and coalesce(q.total, 0) = 0
      and q.requested_at < now() - interval '10 seconds'
      and (select count(*) from public.elurikkus_observer_fetch x where x.requested_at > now() - interval '1 hour') < 30;
  end if;
  perform public.get_observer_latest_obs_v2('', null, v_alias);
  select * into f from public.elurikkus_observer_fetch q where q.observer = v_key;
  return jsonb_build_object(
    -- The number of a long history is known before all of it is read.
    'state', case when f.observer is null then 'busy' when f.total is null and f.completed_at is null then 'loading' when f.total is null then 'failed'
                  when f.total = 0 then 'not_found' else 'ok' end,
    'records', case when f.total > 5000 then f.total else (select count(*) from public.elurikkus_observer_obs o where o.observer = v_key) end);
end $function$;

CREATE OR REPLACE FUNCTION public._pesakast_records(p_observer text)
 RETURNS TABLE(d date, y integer, m integer, county text, cnt integer, sp text, name text, rarity text, prot text, grp text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with rec as materialized (
    select o.taxon_name as sci, lower(btrim(coalesce(o.common_name_est, ''))) as et, o.observed_at as d,
           extract(year from o.observed_at)::int as y, extract(month from o.observed_at)::int as m,
           o.county as raw, o.individual_count as cnt
    from public._observer_rows(p_observer) o
    where o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
  ), ct as materialized (
    -- One row per spelling of a county, because looking it up for every record is slow.
    select c.raw, public.alert_county(c.raw) as county from (select distinct raw from rec) c
  ), tax as materialized (
    -- One row per name used in the records. The Estonian name decides, then the scientific name;
    -- subspecies become their species, "vares" and "hallvares" are one species, group names give no species.
    select t.sci, t.et, coalesce(h1.species_sci, h2.species_sci, r.name_et) as sp,
           coalesce(hs.et_name, r.name_et, h1.species_sci, h2.species_sci) as name,
           public._pesakast_group(split_part(coalesce(h1.species_sci, h2.species_sci, ''), ' ', 1)) as grp,
           coalesce(r.name_et, rs.name_et) as rarity, coalesce(ps.name_et, p.name_et) as prot,
           coalesce(h1.species_sci, h2.species_sci, r.name_et) is not null
             or exists (select 1 from public.hk_species g where split_part(g.species_sci, ' ', 1) = split_part(t.sci, ' ', 1)) as bird
    from (select distinct sci, et from rec) t
    left join lateral (select h.species_sci from public.hk_species h
                       where t.et <> '' and lower(h.et_name) = t.et and h.species_sci !~ 'sp\.$'
                         and t.sci !~ '( x |×|/| sp\.)' and t.sci like '% %'
                       order by h.is_subspecies limit 1) h1 on true
    left join lateral (select h.species_sci from public.hk_species h
                       where h.species_sci = split_part(t.sci, ' ', 1) || ' ' || split_part(t.sci, ' ', 2)
                         and h.species_sci !~ 'sp\.$' and t.sci !~ '( x |×|/| sp\.)'
                       limit 1) h2 on h1.species_sci is null
    left join lateral (select h.et_name from public.hk_species h
                       where h.species_sci = coalesce(h1.species_sci, h2.species_sci) and not h.is_subspecies limit 1) hs on true
    left join public.rarity_species r on lower(r.name_et) = t.et and t.et <> ''
    left join public.rarity_species rs on lower(rs.name_et) = lower(hs.et_name)
    left join public.protected_species p on lower(p.name_et) = t.et and t.et <> ''
    left join public.protected_species ps on lower(ps.name_et) = lower(hs.et_name)
  )
    select rec.d, rec.y, rec.m, ct.county, rec.cnt, tax.sp, tax.name, tax.rarity, tax.prot, tax.grp
    from rec join tax on coalesce(tax.sci, '') = coalesce(rec.sci, '') and tax.et = rec.et
    left join ct on ct.raw = rec.raw
    where tax.bird
$function$;

CREATE OR REPLACE FUNCTION public._pesakast_data(p_observer text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with b as materialized (
    select * from public._pesakast_records(p_observer)
  ), sp as (
    select sp, min(name) as name, min(grp) as grp, min(prot) as prot, min(d) as first_d, min(y) as first_y, count(*)::int as n
    from b where sp is not null group by sp
  ), rar as (
    select rarity as name, min(d) as first_d, count(*)::int as times, count(distinct d)::int as days,
           (array_agg(county order by d) filter (where county is not null))[1] as county
    from b where rarity is not null group by rarity
  ), prot as (
    select prot as name, min(d) as first_d from b where prot is not null group by prot
  ), ct as (
    select 0 as period, county, count(distinct sp)::int as n from b where county is not null and sp is not null group by county
    union all
    select y, county, count(distinct sp)::int from b where county is not null and sp is not null group by y, county
  ), best_day as (
    select d, count(distinct sp)::int as n from b where sp is not null group by d order by 2 desc, 1 limit 1
  ), flock as (
    select name, cnt as n from b where cnt is not null and sp is not null order by cnt desc, d limit 1
  ), fav as (
    select sp, name, n from sp order by n desc, name limit 1
  ), streak as (
    select max(n)::int as n from (select count(*) as n from (select y, y - row_number() over (order by y) as k from (select distinct y from b) a) c group by k) s
  ), yr as (
    select y, count(distinct sp)::int as liigid, count(distinct d)::int as paevad, count(distinct m)::int as kuud,
           count(distinct sp) filter (where m = 5)::int as mai, count(distinct rarity)::int as haru
    from b group by y
  ), vals as (
    select 'liigid' as id, 0 as period, (select count(*) from sp)::int as v
    union all select 'vaatlused', 0, (select count(*) from b)::int
    union all select 'paevad', 0, (select count(distinct d) from b)::int
    union all select 'yhelpaeval', 0, coalesce((select n from best_day), 0)
    union all select 'maakonnas', 0, coalesce((select max(n) from ct where period = 0), 0)
    union all select 'ringreis', 0, (select count(*) from ct where period = 0)::int
    union all select 'aastad', 0, coalesce((select n from streak), 0)
    union all select 'talv', 0, (select count(distinct sp) from b where m in (12, 1, 2))::int
    union all select 'saared', 0, (select count(distinct sp) from b where county in ('Saare maakond', 'Hiiu maakond'))::int
    union all select 'parv', 0, coalesce((select n from flock), 0)
    union all select 'isendid', 0, (select least(coalesce(sum(coalesce(cnt, 1)::bigint), 0), 2000000000) from b)::int
    union all select 'isendipaev', 0, (select least(coalesce(max(n), 0), 2000000000) from (select sum(coalesce(cnt, 1)::bigint) as n from b group by d) q)::int
    union all select 'lemmik', 0, coalesce((select n from fav), 0)
    union all select g, 0, (select count(*) from sp where sp.grp = g)::int from unnest(array['hanelised', 'kanalised', 'putid', 'merelinnud', 'haigrud', 'roov', 'ruiklased', 'kahlajad', 'kajakad', 'tiirud', 'tuvid', 'kakud', 'paasud', 'jaalind', 'rahnid', 'lookesed', 'vastrikud', 'kablik', 'karbsenaplased', 'rastad', 'roolinnud', 'lehelinnud', 'tihased', 'ogijad', 'vareslased', 'kuldnokad', 'vindid', 'tsiitsitajad']) g
    union all select 'kaitse', 0, (select count(*) from prot)::int
    union all select 'haruldused', 0, (select count(*) from rar)::int
    union all select 'aastaliigid', y, liigid from yr
    union all select 'aastapaevad', y, paevad from yr
    union all select 'kuud', y, kuud from yr
    union all select 'mai', y, mai from yr
    union all select 'aastaisendid', y, least(sum(coalesce(cnt, 1)::bigint), 2000000000)::int from b group by y
    union all select 'harulaastas', y, haru from yr
    union all select 'uued', yr.y, (select count(*) from sp where sp.first_y = yr.y)::int from yr
  ), mon as materialized (
    select y, m, count(distinct sp)::int as n from b where sp is not null group by y, m
  ), yday as (
    select y, d, count(distinct sp)::int as n,
           row_number() over (partition by y order by count(distinct sp) desc, d) as best,
           row_number() over (partition by y order by d) as nth
    from b where sp is not null group by y, d
  ), moment as (
    -- The picture is the bird the user has recorded least often.
    select q.y, q.best = 1 as is_best, q.nth = 1 as is_first,
           jsonb_build_object('date', q.d, 'species', q.n,
             'counties', coalesce(md.counties, '[]'::jsonb), 'bird', md.bird) as j
    from yday q left join (
      select b.d, jsonb_agg(distinct b.county) filter (where b.county is not null) as counties,
             (array_agg(sp.name order by sp.n, sp.name) filter (where sp.name is not null))[1] as bird
      from b left join sp on sp.sp = b.sp where b.d in (select w.d from yday w where w.best = 1 or w.nth = 1) group by b.d
    ) md on md.d = q.d
    where q.best = 1 or q.nth = 1
  ), ybird as materialized (
    select distinct on (q.y) q.y, jsonb_build_object('name', sp.name, 'days', q.days) as j
    from (select y, sp, count(distinct d)::int as days, count(*) as n from b where sp is not null group by y, sp) q
    join sp on sp.sp = q.sp
    order by q.y, q.days desc, q.n desc, sp.name
  ), ynew as (
    select sp.first_y as y, jsonb_agg(jsonb_build_object('name', sp.name, 'date', sp.first_d,
             'rare', sp.sp in (select b.sp from b where b.sp is not null and b.rarity is not null)) order by sp.first_d desc, sp.name) as j
    from sp group by sp.first_y
  ), cs as (
    -- A record without a county counts as another place, so "only here" is never claimed too early.
    select p.period, coalesce(b.county, '') as county, b.sp, count(distinct b.d)::int as days, count(*) as n,
           count(*) over (partition by p.period, b.sp) = 1 as only_here
    from b cross join lateral (values (0), (b.y)) p(period)
    where b.sp is not null group by p.period, coalesce(b.county, ''), b.sp
  ), cv as (
    select p.period, b.county, min(b.d) as first_d, count(distinct b.d)::int as days
    from b cross join lateral (values (0), (b.y)) p(period)
    where b.sp is not null and b.county is not null group by p.period, b.county
  ), cc as (
    select cs.period, cs.county,
           (array_agg(jsonb_build_object('name', sp.name, 'days', cs.days) order by cs.days desc, cs.n desc, sp.name))[1] as top,
           coalesce(jsonb_agg(sp.name order by sp.name) filter (where cs.only_here), '[]'::jsonb) as only_names
    from cs join sp on sp.sp = cs.sp where cs.county <> '' group by cs.period, cs.county
  )
  select jsonb_build_object(
    'values', (select jsonb_agg(jsonb_build_object('id', id, 'period', period, 'value', v)) from vals),
    'seen', coalesce((select jsonb_object_agg(g, names) from (
        select grp as g, jsonb_agg(name order by first_d, name) as names from sp where grp is not null group by grp
        union all select 'kaitse', jsonb_agg(name order by first_d, name) from prot having count(*) > 0) s), '{}'::jsonb),
    'rarities', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'date', first_d, 'times', times, 'days', days, 'county', county) order by first_d desc, name) from rar), '[]'::jsonb),
    'counties', coalesce((select jsonb_agg(jsonb_build_object('period', period, 'county', county, 'species', n) order by period, n desc, county) from ct), '[]'::jsonb),
    'years', coalesce((select jsonb_agg(jsonb_build_object('year', yr.y,
        'months', (select jsonb_agg(coalesce(mon.n, 0) order by g.m) from generate_series(1, 12) g(m) left join mon on mon.y = yr.y and mon.m = g.m),
        'best', (select j from moment where moment.y = yr.y and is_best),
        'first', (select j from moment where moment.y = yr.y and is_first),
        'bird', (select j from ybird where ybird.y = yr.y),
        'fresh', coalesce((select j from ynew where ynew.y = yr.y), '[]'::jsonb)) order by yr.y) from yr), '[]'::jsonb),
    'countyCards', coalesce((select jsonb_agg(jsonb_build_object('period', cv.period, 'county', cv.county, 'first', cv.first_d, 'days', cv.days,
        'top', cc.top, 'only', cc.only_names) order by cv.period, cv.county)
        from cv join cc on cc.period = cv.period and cc.county = cv.county), '[]'::jsonb),
    'notes', jsonb_build_object(
        'bestDay', (select d from best_day),
        'topCounty', (select county from ct where period = 0 order by n desc, county limit 1),
        'flock', (select name from flock),
        'favourite', (select name from fav),
        'favouritePlaces', coalesce((select jsonb_agg(jsonb_build_object('county', q.county, 'times', q.n) order by q.county is null, q.n desc, q.county)
            from (select b.county, count(*)::int as n from b where b.sp = (select sp from fav) group by b.county) q), '[]'::jsonb))
  )
$function$;

create or replace function public._pesakast_fetch(p_observer text) returns table (done boolean, partial boolean)
language sql stable security definer set search_path to ''
as $function$
  -- Both names of the user together. A second name that is not asked for yet only makes the history partial.
  select not coalesce(bool_or(q.st = 'loading'), false),
         not coalesce(bool_or(q.st = 'loading'), false) and coalesce(bool_or(q.st = 'busy' or q.total is null or (q.total > 0 and q.whole_at is null)), false)
  from (
    select public._observer_state(k.observer) as st, f.total, f.whole_at
    from public._observer_keys(p_observer) k(observer) left join public.elurikkus_observer_fetch f on f.observer = k.observer
  ) q
  where exists (select 1 from public.elurikkus_observer_fetch x where x.observer = p_observer)
$function$;

-- Counting 200 000 records takes too long for a page, so for a long history the background job has done it. null = not yet.
create function public._pesakast_answer(p_key text) returns jsonb
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if (select coalesce(sum(f.total), 0) from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(p_key))) <= 20000 then
    return public._pesakast_data(p_key);
  end if;
  return (select c.data from public.pesakast_cache c
          where c.user_id = auth.uid() and c.names = (select string_agg(k, '|') from public._observer_keys(p_key) k));
end $function$;

CREATE OR REPLACE FUNCTION public.get_my_pesakast()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text := public._pesakast_me();
  v_key text := lower(v_name);
  v_state text;
  v_rows int := 0;
  v_at timestamptz;
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_out jsonb; v_data jsonb;
begin
  v_out := jsonb_build_object('year', v_year, 'claimFrom', 2026,
    'defs', (select jsonb_agg(jsonb_build_object('id', d.id, 'yearly', d.yearly, 'levels', to_jsonb(d.levels)) order by d.ord) from public._pesakast_defs() d));
  if v_name is null then return v_out || '{"state":"no_name"}'::jsonb; end if;

  -- Both names of the user: starts the fetch, refreshes it after 6 h and takes in finished pages.
  select x.state, x.updated_at into v_state, v_at from public._observer_refresh(v_name) x;
  if v_state = 'invalid_name' then return v_out || '{"state":"invalid_name"}'::jsonb; end if;
  select count(*) into v_rows from public._observer_rows(v_key);

  -- While a long history is read for the first time only the progress is told. nextAt = when it is refreshed at the earliest.
  if not exists (select 1 from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))
                 and f.total > 5000 and f.whole_at is null and f.completed_at is null) then v_data := public._pesakast_answer(v_key); end if;
  if v_data is null then
    return v_out || jsonb_build_object('state', 'loading', 'records', 0, 'progress', public._observer_progress(v_key),
      'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                           order by c.period, c.achievement, c.level)
                          from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb));
  end if;
  return v_out || v_data || jsonb_build_object(
    'state', v_state, 'records', v_rows, 'updatedAt', v_at,
    'nextAt', (select min(f.requested_at) + interval '6 hours' from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))),
    'partial', coalesce((select q.partial from public._pesakast_fetch(v_key) q), false),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                         order by c.period, c.achievement, c.level)
                        from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.claim_pesakast(p_id text DEFAULT NULL::text, p_period integer DEFAULT NULL::integer, p_level integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_key text := lower(public._pesakast_me());
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_done boolean;
  v_partial boolean;
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if num_nonnulls(p_id, p_period, p_level) not in (0, 3) then
    raise exception 'give id, period and level, or nothing' using errcode = '22023';
  end if;
  select q.done, q.partial into v_done, v_partial from public._pesakast_fetch(v_key) q;
  if v_done is not true then raise exception 'history loading' using errcode = 'PT409'; end if;
  insert into public.achievement_claims (user_id, observer, achievement, period, level)
  select auth.uid(), v_key, d.id, v.period, l.n
  from jsonb_to_recordset(public._pesakast_answer(v_key) -> 'values') as v(id text, period int, value int)
  join public._pesakast_defs() d on d.id = v.id
  cross join lateral unnest(d.levels) with ordinality as l(need, n)
  where l.need <= v.value
    and (v.period = 0 or v.period between 2026 and v_year)
    and (d.id <> 'uued' or not v_partial)
    and (p_id is null or (d.id = p_id and v.period = p_period and l.n <= p_level))
  on conflict do nothing;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                    order by c.period, c.achievement, c.level)
                   from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.get_my_seen_species()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text; v_status text; v_on boolean; v_key text; v_state text := 'no_name';
  v_eb text; v_eb_state text := 'no_name'; v_eb_req timestamptz; v_eb_total int; v_eb_done int;
  v_at timestamptz;
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_names jsonb; v_count int; v_all text;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.auto_crossout') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select nullif(btrim(coalesce(p.elurikkus_observer, '')), ''), p.status, p.auto_crossout, public._ebird_key(p.ebird_observer)
    into v_name, v_status, v_on, v_eb from public.profiles p where p.id = auth.uid();
  if v_status = 'disabled' then raise exception 'account disabled' using errcode = '42501'; end if;
  if not coalesce(v_on, false) then return jsonb_build_object('state', 'off', 'year', v_year); end if;
  if v_name is null and v_eb is null then return jsonb_build_object('state', 'no_name', 'year', v_year); end if;

  if v_name is not null then
    v_key := lower(v_name);
    -- Both names: starts the fetch, refreshes it after 6 h and takes in finished pages (as get_my_pesakast does).
    select x.state, x.updated_at into v_state, v_at from public._observer_refresh(v_name) x;
    if v_state = 'invalid_name' then v_key := null; end if;
    -- Of a long history only this year is needed, and it is read first.
    if v_state = 'loading' and not exists (select 1 from public._observer_keys(v_key) k(observer) left join public.elurikkus_observer_fetch x on x.observer = k.observer
        where x.observer is null or x.rid is not null or x.total is null
           or exists (select 1 from public.elurikkus_observer_steps s where s.observer = k.observer and s.year = v_year)) then
      v_state := 'ok'; v_at := now();
    end if;
  end if;

  if v_eb is not null then
    insert into public.ebird_observers as o (observer) values (v_eb)
    on conflict (observer) do update set active = true, requested_at = now() where not o.active;
    select o.requested_at into v_eb_req from public.ebird_observers o where o.observer = v_eb;
    -- A new name needs every day of the year up to the day it was added. A day that failed does not hold it up.
    select count(*), count(*) filter (where greatest(s.scanned_at, s.attempted_at) >= v_eb_req) into v_eb_total, v_eb_done
    from generate_series(make_date(v_year, 1, 1)::timestamp, (v_eb_req at time zone 'Europe/Tallinn')::date::timestamp, interval '1 day') g(d)
    left join public.ebird_day_scans s on s.day = g.d::date;
    v_eb_state := case
      when v_eb_done < v_eb_total
        or exists (select 1 from public.ebird_observer_lists l where l.observer = v_eb and l.codes is null and l.fails = 0) then 'loading'
      when exists (select 1 from public.ebird_observer_lists l where l.observer = v_eb) then 'ok'
      else 'not_found' end;
  end if;

  with t as (
    select distinct o.taxon_name as sci, lower(btrim(coalesce(o.common_name_est, ''))) as et, false as eb
    from public._observer_rows(v_key) o
    where o.observed_at >= make_date(v_year, 1, 1)
      and o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
    union
    select distinct x.sci_name, lower(btrim(coalesce(n.name, ''))), true
    from public.ebird_observer_lists l
    cross join lateral unnest(l.codes) c(code)
    join public.ebird_taxa x on x.code = c.code and x.species_code is not null
    left join lateral unnest(x.names) n(name) on true
    where l.observer = v_eb and l.day >= make_date(v_year, 1, 1)
  ), m as (
    -- Same name rules as _pesakast_data: the Estonian name decides, then the scientific name.
    select t.et, t.eb, coalesce(h1.species_sci, h2.species_sci, case when t.eb then t.sci end) as sp
    from t
    left join lateral (select h.species_sci from public.hk_species h
                       where t.et <> '' and lower(h.et_name) = t.et and h.species_sci !~ 'sp\.$'
                         and t.sci !~ '( x |×|/| sp\.)' and t.sci like '% %'
                       order by h.is_subspecies limit 1) h1 on true
    left join lateral (select h.species_sci from public.hk_species h
                       where h.species_sci = split_part(t.sci, ' ', 1) || ' ' || split_part(t.sci, ' ', 2)
                         and h.species_sci !~ 'sp\.$' and t.sci !~ '( x |×|/| sp\.)'
                       limit 1) h2 on h1.species_sci is null
  ), n as (
    select m.et as name from m where m.et <> '' and m.sp is not null
    union
    select lower(x.name) from m
    join public.hk_species h on h.species_sci = m.sp and not h.is_subspecies
    cross join lateral (values (h.et_name), (h.et_alt_name)) x(name)
    where nullif(btrim(x.name), '') is not null
  )
  select coalesce((select jsonb_agg(upper(left(n.name, 1)) || substr(n.name, 2) order by n.name) from n), '[]'::jsonb),
         (select count(distinct m.sp) from m)
    into v_names, v_count;

  -- Elurikkus answers within minutes, so it is waited for; a new eBird name can take half an hour.
  v_all := case
    when v_state in ('loading', 'busy') then v_state
    when 'ok' in (v_state, v_eb_state) then 'ok'
    when v_eb_state = 'loading' then 'loading'
    when v_state <> 'no_name' then v_state
    else v_eb_state end;
  return jsonb_build_object('state', v_all, 'year', v_year, 'count', v_count, 'names', v_names, 'updatedAt', v_at,
    'sources', jsonb_build_object('elurikkus', v_state, 'ebird', v_eb_state),
    'ebirdDays', case when v_eb is not null then jsonb_build_object('done', v_eb_done, 'total', v_eb_total) end);
end $function$;

-- Every minute: moves unfinished histories forward and counts Pesakast for the long ones. Nothing to do = nothing done.
create function public.observer_history_tick() returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_who text; u record; v_names text; v_stamp timestamptz; v_began timestamptz := clock_timestamp();
begin
  if not pg_try_advisory_xact_lock(230230) then return; end if;
  for v_who in select f.observer from public.elurikkus_observer_fetch f where f.completed_at is null order by f.requested_at loop
    exit when clock_timestamp() > v_began + interval '35 seconds';
    begin
      perform public._observer_advance(v_who, true);
    exception when others then
      -- An answer that cannot be taken in must not stop the others, nor come back every minute.
      raise warning 'observer history %: %', v_who, sqlerrm;
      update public.elurikkus_observer_steps set rid = null, tries = tries + 1 where observer = v_who and rid is not null;
      update public.elurikkus_observer_fetch set rid = null, completed_at = now() where observer = v_who and rid is not null;
    end;
  end loop;
  for u in
    select p.id, lower(btrim(p.elurikkus_observer)) as key from public.profiles p
    where exists (select 1 from public.elurikkus_observer_fetch f where f.wanted and f.total > 5000 and f.completed_at is not null
                  and f.observer in (lower(btrim(p.elurikkus_observer)), lower(btrim(p.elurikkus_observer_alias))))
  loop
    exit when clock_timestamp() > v_began + interval '35 seconds';
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u.id)::text, true);
    select string_agg(k, '|') into v_names from public._observer_keys(u.key) k;
    select max(f.completed_at) into v_stamp from public.elurikkus_observer_fetch f
    where f.observer in (select public._observer_keys(u.key))
    having sum(f.total) > 20000 and bool_and(f.completed_at is not null);
    if v_stamp is not null and not exists (select 1 from public.pesakast_cache c where c.user_id = u.id and c.names = v_names and c.stamp >= v_stamp) then
      begin
        insert into public.pesakast_cache (user_id, names, stamp, data) values (u.id, v_names, v_stamp, public._pesakast_data(u.key))
        on conflict (user_id) do update set names = excluded.names, stamp = excluded.stamp, data = excluded.data;
      exception when others then raise warning 'pesakast cache %: %', u.id, sqlerrm;
      end;
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $function$;


revoke all on function public._observer_ask(text, text, boolean), public._observer_ingest(text, jsonb), public._observer_plan(text),
  public._observer_advance(text, boolean), public._observer_state(text), public._observer_keys(text), public._observer_progress(text),
  public._pesakast_answer(text), public.observer_history_tick() from public, anon, authenticated;

select cron.schedule('observer-history', '* * * * *', 'select public.observer_history_tick()');