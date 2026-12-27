-- P222a: the user's own public eBird checklists from Estonia, for the automatic crossout (P221).
-- eBird blocks Supabase, so the Edge Function ebird-lists-refresh reads eBird through the Netlify relay
-- and stores the result here. Only checklists of users who turned the setting on are kept.
-- The schedule that calls ebird_lists_tick() is a separate migration.

alter table public.profiles add column if not exists ebird_observer text;
alter table public.profiles drop constraint if exists profiles_ebird_observer_len;
alter table public.profiles add constraint profiles_ebird_observer_len check (char_length(ebird_observer) <= 120);
grant update (ebird_observer) on public.profiles to authenticated;

create table public.ebird_observers (
  observer text primary key,                       -- _ebird_key(name)
  active boolean not null default true,            -- somebody with this name has the setting on
  requested_at timestamptz not null default now()  -- days scanned before this must be read again
);
create table public.ebird_day_scans (
  day date primary key,
  scanned_at timestamptz,
  attempted_at timestamptz,
  fails int not null default 0,
  retry_at timestamptz,
  capped boolean not null default false,           -- eBird's 200 limit was hit even per county
  last_error text
);
create table public.ebird_observer_lists (
  observer text not null references public.ebird_observers(observer) on delete cascade,
  sub_id text not null,
  day date not null,
  num_species int,
  codes text[],                                    -- null = not read yet
  fetched_at timestamptz,
  stale boolean not null default false,
  fails int not null default 0,
  retry_at timestamptz,
  primary key (observer, sub_id)
);
create index ebird_observer_lists_day on public.ebird_observer_lists (day);
create table public.ebird_taxa (
  code text primary key,
  species_code text,                               -- null = not a species (spuh, slash, hybrid)
  sci_name text,
  names text[] not null default '{}',              -- Estonian names used by the maps
  updated_at timestamptz not null default now()
);
create table public.ebird_scan_state (
  id boolean primary key default true check (id),
  lease_until timestamptz,
  blocked_until timestamptz,
  last_run_at timestamptz,
  last_error text
);
insert into public.ebird_scan_state (id) values (true);

alter table public.ebird_observers enable row level security;
alter table public.ebird_day_scans enable row level security;
alter table public.ebird_observer_lists enable row level security;
alter table public.ebird_taxa enable row level security;
alter table public.ebird_scan_state enable row level security;
revoke all on public.ebird_observers, public.ebird_day_scans, public.ebird_observer_lists,
  public.ebird_taxa, public.ebird_scan_state from public, anon, authenticated;

create function public._ebird_key(p_name text) returns text
language sql immutable set search_path to '' as $function$
  select nullif(lower(regexp_replace(btrim(normalize(coalesce(p_name, ''), nfc)), '\s+', ' ', 'g')), '');
$function$;

-- Keeps ebird_observers in step with the profiles and drops last year's rows.
create function public._ebird_sync_observers() returns void
language plpgsql security definer set search_path to '' as $function$
declare
  v_jan1 date := make_date(extract(year from now() at time zone 'Europe/Tallinn')::int, 1, 1);
begin
  delete from public.ebird_observers o
  where not exists (select 1 from public.profiles p where public._ebird_key(p.ebird_observer) = o.observer);
  delete from public.ebird_observer_lists where day < v_jan1;
  delete from public.ebird_day_scans where day < v_jan1;

  with wanted as (
    select distinct public._ebird_key(p.ebird_observer) as observer
    from public.profiles p
    where p.auto_crossout and public._ebird_key(p.ebird_observer) is not null
      and p.status is distinct from 'disabled' and public.has_permission(p.id, 'maps.auto_crossout')
  ), off as (
    update public.ebird_observers o set active = false
    where o.active and not exists (select 1 from wanted w where w.observer = o.observer)
  )
  insert into public.ebird_observers as o (observer)
  select w.observer from wanted w
  on conflict (observer) do update set active = true, requested_at = now() where not o.active;
end $function$;

-- Days to read now: new names first, then the last 14 days every 8 hours and older days once a week.
create function public._ebird_due_days(p_limit int) returns table (day date)
language sql stable security definer set search_path to '' as $function$
  with c as (
    select (now() at time zone 'Europe/Tallinn')::date as today,
           (select max(o.requested_at) from public.ebird_observers o where o.active) as req
  ), d as (
    select g.d::date as day, s.scanned_at, s.retry_at, c.today, c.req
    from c
    cross join lateral generate_series(date_trunc('year', c.today::timestamp), c.today::timestamp, interval '1 day') g(d)
    left join public.ebird_day_scans s on s.day = g.d::date
    where c.req is not null
  )
  select d.day from d
  where coalesce(d.retry_at, '-infinity') <= now()
    and (d.scanned_at is null or d.scanned_at < d.req
         or d.scanned_at < now() - case when d.day > d.today - 14 then interval '7 hours 50 minutes' else interval '7 days' end)
  order by (d.scanned_at is null or d.scanned_at < d.req) desc, d.day desc
  limit p_limit;
$function$;

create function public._ebird_due_lists(p_limit int) returns table (sub_id text)
language sql stable security definer set search_path to '' as $function$
  select l.sub_id from public.ebird_observer_lists l
  join public.ebird_observers o on o.observer = l.observer and o.active
  where (l.codes is null or l.stale) and coalesce(l.retry_at, '-infinity') <= now()
  group by l.sub_id order by max(l.day) desc limit p_limit;
$function$;

create function public._ebird_due_codes(p_limit int) returns table (code text)
language sql stable security definer set search_path to '' as $function$
  select x.code from (select distinct unnest(l.codes) as code from public.ebird_observer_lists l) x
  left join public.ebird_taxa t on t.code = x.code
  where t.code is null or (t.species_code is not null and t.names = '{}' and t.updated_at < now() - interval '7 days')
  limit p_limit;
$function$;

-- Called by pg_cron. Calls the Edge Function only when there is something to read.
create function public.ebird_lists_tick() returns text
language plpgsql security definer set search_path to '' as $function$
declare s public.ebird_scan_state%rowtype;
begin
  perform public._ebird_sync_observers();
  if not exists (select 1 from public.ebird_observers where active) then return 'nobody'; end if;
  select * into s from public.ebird_scan_state;
  if s.blocked_until > now() then return 'blocked'; end if;
  if s.lease_until > now() then return 'busy'; end if;
  if not exists (select 1 from public._ebird_due_days(1)) and not exists (select 1 from public._ebird_due_lists(1))
     and not exists (select 1 from public._ebird_due_codes(1)) then return 'idle'; end if;
  perform public.m7_call_ef('ebird-lists-refresh', '{}'::jsonb);
  return 'called';
end $function$;

-- One run at a time. Returns the work and the names to look for.
create function public.ebird_lists_claim(p_days int default 40, p_lists int default 20) returns jsonb
language plpgsql security definer set search_path to '' as $function$
begin
  perform public._ebird_sync_observers();
  update public.ebird_scan_state set lease_until = now() + interval '115 seconds', last_run_at = now()
  where coalesce(lease_until, '-infinity') <= now() and coalesce(blocked_until, '-infinity') <= now();
  if not found then return jsonb_build_object('skip', true); end if;
  return jsonb_build_object('skip', false, 'startedAt', now(),
    'observers', coalesce((select jsonb_agg(o.observer) from public.ebird_observers o where o.active), '[]'::jsonb),
    'days', coalesce((select jsonb_agg(d.day) from public._ebird_due_days(p_days) d), '[]'::jsonb),
    'lists', coalesce((select jsonb_agg(l.sub_id) from public._ebird_due_lists(p_lists) l), '[]'::jsonb),
    'codes', coalesce((select jsonb_agg(c.code) from public._ebird_due_codes(200) c), '[]'::jsonb));
end $function$;

-- kind day:       {day, startedAt, capped, lists: [{subId, name, n}]}  -> {lists: [subId to read]}
-- kind checklist: {subId, codes: [...]}                                -> {codes: [unknown codes]}
-- kind taxa:      {taxa: [{code, speciesCode, sciName, names: [...]}]}
-- kind fail:      {day | subId, error}
-- kind finish:    {blockedMinutes, error}
create function public.ebird_lists_save(p_kind text, p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_day date; v_codes text[]; v_out jsonb := '{}'::jsonb;
begin
  if p_kind = 'day' then
    v_day := (p->>'day')::date;
    delete from public.ebird_observer_lists l using public.ebird_observers o
    where l.observer = o.observer and o.active and l.day = v_day and not coalesce((p->>'capped')::boolean, false)
      and not exists (select 1 from jsonb_array_elements(p->'lists') x where x->>'subId' = l.sub_id);
    insert into public.ebird_observer_lists as l (observer, sub_id, day, num_species)
    select distinct on (o.observer, x->>'subId') o.observer, x->>'subId', v_day, (x->>'n')::int
    from jsonb_array_elements(p->'lists') x
    join public.ebird_observers o on o.observer = public._ebird_key(x->>'name') and o.active
    where x->>'subId' ~ '^S\d{4,12}$'
    on conflict (observer, sub_id) do update set day = excluded.day, num_species = excluded.num_species,
      stale = l.stale or l.num_species is distinct from excluded.num_species or l.fetched_at < now() - interval '30 days';
    insert into public.ebird_day_scans as s (day, scanned_at, attempted_at, capped)
    values (v_day, (p->>'startedAt')::timestamptz, now(), coalesce((p->>'capped')::boolean, false))
    on conflict (day) do update set scanned_at = excluded.scanned_at, attempted_at = excluded.attempted_at,
      capped = excluded.capped, fails = 0, retry_at = null, last_error = null;
    select jsonb_build_object('lists', coalesce(jsonb_agg(distinct l.sub_id), '[]'::jsonb)) into v_out
    from public.ebird_observer_lists l where l.day = v_day and (l.codes is null or l.stale)
      and coalesce(l.retry_at, '-infinity') <= now();
  elsif p_kind = 'checklist' then
    v_codes := array(select distinct jsonb_array_elements_text(p->'codes'));
    update public.ebird_observer_lists set codes = v_codes, fetched_at = now(), stale = false, fails = 0, retry_at = null
    where sub_id = p->>'subId';
    select jsonb_build_object('codes', coalesce(jsonb_agg(c), '[]'::jsonb)) into v_out
    from unnest(v_codes) c where not exists (select 1 from public.ebird_taxa t where t.code = c);
  elsif p_kind = 'taxa' then
    insert into public.ebird_taxa (code, species_code, sci_name, names)
    select x->>'code', nullif(x->>'speciesCode', ''), nullif(x->>'sciName', ''),
           array(select jsonb_array_elements_text(coalesce(x->'names', '[]'::jsonb)))
    from jsonb_array_elements(p->'taxa') x where coalesce(x->>'code', '') <> ''
    on conflict (code) do update set species_code = excluded.species_code, sci_name = excluded.sci_name,
      names = excluded.names, updated_at = now();
  elsif p_kind = 'fail' and p ? 'subId' then
    update public.ebird_observer_lists set fails = fails + 1, retry_at = now() + least(fails + 1, 24) * interval '1 hour'
    where sub_id = p->>'subId';
  elsif p_kind = 'fail' then
    insert into public.ebird_day_scans as s (day, attempted_at, fails, retry_at, last_error)
    values ((p->>'day')::date, now(), 1, now() + interval '1 hour', left(p->>'error', 300))
    on conflict (day) do update set attempted_at = now(), fails = s.fails + 1,
      retry_at = now() + least(s.fails + 1, 24) * interval '1 hour', last_error = excluded.last_error;
  elsif p_kind = 'finish' then
    update public.ebird_scan_state set lease_until = null, last_error = left(p->>'error', 300),
      blocked_until = case when (p->>'blockedMinutes')::int > 0 then now() + (p->>'blockedMinutes')::int * interval '1 minute' end;
  else
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  return v_out;
end $function$;

revoke all on function public._ebird_key(text), public._ebird_sync_observers(), public._ebird_due_days(int),
  public._ebird_due_lists(int), public._ebird_due_codes(int), public.ebird_lists_tick(),
  public.ebird_lists_claim(int, int), public.ebird_lists_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.ebird_lists_claim(int, int), public.ebird_lists_save(text, jsonb) to service_role;

-- This year's species of the signed-in user, from Elurikkus and eBird, as names the maps use. The names of the
-- observers come only from the user's own profile. state: off, no_name, invalid_name, loading, busy, failed,
-- not_found, ok; sources gives the state of each source, ebirdDays how far a new eBird name has been read.
create or replace function public.get_my_seen_species()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text; v_status text; v_on boolean; v_key text; v_state text := 'no_name';
  v_eb text; v_eb_state text := 'no_name'; v_eb_req timestamptz; v_eb_total int; v_eb_done int;
  f public.elurikkus_observer_fetch%rowtype;
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_complete boolean;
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
    -- Starts the fetch, refreshes it after 6 h and takes in finished pages (as get_my_pesakast does).
    select x.state into v_state from public.get_observer_latest_obs_v2('', null, v_name) x limit 1;
    if v_state = 'invalid' then
      v_state := 'invalid_name'; v_key := null;
    else
      select * into f from public.elurikkus_observer_fetch where observer = v_key;
      v_state := case when f.observer is null then 'busy' when f.completed_at is null then 'loading'
                      when f.total is null then 'failed' when f.total = 0 then 'not_found' else 'ok' end;
      -- A complete fetch lists every record, so older rows were deleted in Elurikkus and no longer count.
      v_complete := f.completed_at is not null and f.total between 1 and 5000
        and f.total = (select count(*) from public.elurikkus_observer_obs o where o.observer = v_key and o.fetched_at >= f.requested_at);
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
    from public.elurikkus_observer_obs o
    where o.observer = v_key
      and o.observed_at >= make_date(v_year, 1, 1)
      and o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
      and not (coalesce(v_complete, false) and o.fetched_at < f.requested_at)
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
  return jsonb_build_object('state', v_all, 'year', v_year, 'count', v_count, 'names', v_names, 'updatedAt', f.completed_at,
    'sources', jsonb_build_object('elurikkus', v_state, 'ebird', v_eb_state),
    'ebirdDays', case when v_eb is not null then jsonb_build_object('done', v_eb_done, 'total', v_eb_total) end);
end $function$;

revoke all on function public.get_my_seen_species() from public, anon;
grant execute on function public.get_my_seen_species() to authenticated, service_role;
