-- P228: a second Elurikkus observer name. The same person can be written in two ways in Elurikkus.
-- Both names count as one everywhere; a record with both names counts once. The first name stays the key of the claims.
alter table public.profiles add column elurikkus_observer_alias text
  constraint profiles_elurikkus_observer_alias_len check (char_length(elurikkus_observer_alias) <= 120);
grant update (elurikkus_observer_alias) on public.profiles to authenticated;

-- The signed-in user's second name as typed (Elurikkus is case-sensitive), only next to the first name p_key.
create function public._observer_alias(p_key text) returns text
language sql stable security definer set search_path to ''
as $function$
  select btrim(p.elurikkus_observer_alias) from public.profiles p
  where p.id = auth.uid() and lower(btrim(p.elurikkus_observer)) = p_key
    and lower(btrim(p.elurikkus_observer_alias)) <> p_key
    and btrim(p.elurikkus_observer_alias) ~ '^[[:alpha:]][[:alpha:] .''-]{3,78}[[:alpha:].]$'
$function$;

-- The records of the first name and the second one, each record once.
create function public._observer_rows(p_key text) returns setof public.elurikkus_observer_obs
language sql stable security definer set search_path to ''
as $function$
  with k as (
    select p_key as observer union all
    select lower(a.name) from public._observer_alias(p_key) a(name) where a.name is not null
  ), f as (
    -- A complete fetch lists every record, so older rows were deleted in Elurikkus and no longer count.
    select k.observer, x.requested_at,
           x.completed_at is not null and x.total between 1 and 5000
           and x.total = (select count(*) from public.elurikkus_observer_obs o
                          where o.observer = k.observer and o.fetched_at >= x.requested_at) as complete
    from k left join public.elurikkus_observer_fetch x on x.observer = k.observer
  )
  select distinct on (o.sub_id) o.*
  from f join public.elurikkus_observer_obs o on o.observer = f.observer
  where not (coalesce(f.complete, false) and o.fetched_at < f.requested_at)
  order by o.sub_id, o.fetched_at desc, o.observer
$function$;

-- Starts the fetch of both names, refreshes it after 6 h and takes in finished pages. One state for both.
create function public._observer_refresh(p_name text) returns table (state text, updated_at timestamptz)
language plpgsql security definer set search_path to ''
as $function$
declare
  v_key text := lower(p_name);
  v_alias text := public._observer_alias(v_key);
  v_state text; v_second text;
  f public.elurikkus_observer_fetch%rowtype;
  s public.elurikkus_observer_fetch%rowtype;
begin
  -- The empty species finds no record.
  select x.state into v_state from public.get_observer_latest_obs_v2('', null, p_name) x limit 1;
  if v_state = 'invalid' then return query select 'invalid_name'::text, null::timestamptz; return; end if;
  select * into f from public.elurikkus_observer_fetch q where q.observer = v_key;
  v_state := case when f.observer is null then 'busy' when f.completed_at is null then 'loading'
                  when f.total is null then 'failed' when f.total = 0 then 'not_found' else 'ok' end;
  if v_alias is not null then
    perform public.get_observer_latest_obs_v2('', null, v_alias);
    select * into s from public.elurikkus_observer_fetch q where q.observer = lower(v_alias);
    v_second := case when s.observer is null then 'busy' when s.completed_at is null then 'loading'
                     when s.total is null then 'failed' when s.total = 0 then 'not_found' else 'ok' end;
    -- The first name decides; the second one can only be waited for, or stand in when the first has no records.
    v_state := case when v_state = 'busy' then 'busy'
                    when 'loading' in (v_state, v_second) then 'loading'
                    when v_state = 'not_found' and v_second in ('ok', 'failed') then v_second else v_state end;
  end if;
  return query select v_state, case when v_state <> 'loading' then greatest(f.completed_at, s.completed_at) end;
end $function$;

-- For Seaded: how many records the saved second name has. p_retry asks Elurikkus again after an empty answer,
-- because the name may have been corrected only in its capital letters, which share one key.
create function public.get_my_observer_alias(p_retry boolean default false) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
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
    set pages = jsonb_build_array(jsonb_build_object('offset', 0, 'rid', public._elu_observer_page(v_alias, 0), 'done', false)),
        total = null, requested_at = now(), completed_at = null
    where q.observer = v_key and q.completed_at is not null and coalesce(q.total, 0) = 0
      and q.requested_at < now() - interval '10 seconds'
      and (select count(*) from public.elurikkus_observer_fetch x where x.requested_at > now() - interval '1 hour') < 30;
  end if;
  perform public.get_observer_latest_obs_v2('', null, v_alias);
  select * into f from public.elurikkus_observer_fetch q where q.observer = v_key;
  return jsonb_build_object(
    'state', case when f.observer is null then 'busy' when f.completed_at is null then 'loading'
                  when f.total is null then 'failed' when f.total = 0 then 'not_found' else 'ok' end,
    'records', (select count(*) from public.elurikkus_observer_obs o where o.observer = v_key));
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
           public.alert_county(o.county) as county, o.individual_count as cnt
    from public._observer_rows(p_observer) o
    where o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
  ), tax as materialized (
    -- One row per name used in the records. The Estonian name decides, then the scientific name;
    -- subspecies become their species, "vares" and "hallvares" are one species, group names give no species.
    select t.sci, t.et, coalesce(h1.species_sci, h2.species_sci, r.name_et) as sp,
           coalesce(hs.et_name, r.name_et, h1.species_sci, h2.species_sci) as name,
           split_part(coalesce(h1.species_sci, h2.species_sci, ''), ' ', 1) as genus,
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
    select rec.d, rec.y, rec.m, rec.county, rec.cnt, tax.sp, tax.name, tax.rarity, tax.prot,
           public._pesakast_group(tax.genus) as grp
    from rec join tax on tax.sci is not distinct from rec.sci and tax.et = rec.et
    where tax.bird
$function$;

CREATE OR REPLACE FUNCTION public._pesakast_fetch(p_observer text)
 RETURNS TABLE(done boolean, partial boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  -- Both names of the user together. A second name that is not asked for yet only makes the history partial.
  select bool_and(q.done), bool_and(q.done) and bool_or(q.partial)
  from (
    select x.completed_at is not null as done,
           x.completed_at is not null and (x.total is null or x.total > 5000
             or x.total - n.c >= least(450, coalesce(nullif(x.total % 500, 0), 500))) as partial
    from public.elurikkus_observer_fetch x
    cross join lateral (select count(*) as c from public.elurikkus_observer_obs o
                        where o.observer = x.observer and o.fetched_at >= x.requested_at) n
    where x.observer = p_observer or x.observer = lower(public._observer_alias(p_observer))
    union all
    select true, true where public._observer_alias(p_observer) is not null
      and not exists (select 1 from public.elurikkus_observer_fetch x where x.observer = lower(public._observer_alias(p_observer)))
  ) q
  where exists (select 1 from public.elurikkus_observer_fetch x where x.observer = p_observer)
$function$;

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
  v_out jsonb;
begin
  v_out := jsonb_build_object('year', v_year, 'claimFrom', 2026,
    'defs', (select jsonb_agg(jsonb_build_object('id', d.id, 'yearly', d.yearly, 'levels', to_jsonb(d.levels)) order by d.ord) from public._pesakast_defs() d));
  if v_name is null then return v_out || '{"state":"no_name"}'::jsonb; end if;

  -- Both names of the user: starts the fetch, refreshes it after 6 h and takes in finished pages.
  select x.state, x.updated_at into v_state, v_at from public._observer_refresh(v_name) x;
  if v_state = 'invalid_name' then return v_out || '{"state":"invalid_name"}'::jsonb; end if;
  select count(*) into v_rows from public._observer_rows(v_key);

  return v_out || public._pesakast_data(v_key) || jsonb_build_object(
    'state', v_state, 'records', v_rows, 'updatedAt', v_at,
    'partial', coalesce((select q.partial from public._pesakast_fetch(v_key) q), false),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                         order by c.period, c.achievement, c.level)
                        from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb));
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

revoke all on function public._observer_alias(text), public._observer_rows(text), public._observer_refresh(text),
  public.get_my_observer_alias(boolean) from public, anon, authenticated;
grant execute on function public.get_my_observer_alias(boolean) to authenticated;
