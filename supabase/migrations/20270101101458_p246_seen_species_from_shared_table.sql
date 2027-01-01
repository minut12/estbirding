-- P246: get_my_seen_species also takes the newest own sightings from the shared table (read every half hour).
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
    union
    -- P246: the own history is read at most every 6 hours, the shared table every half hour: take the newest sightings from there.
    select distinct coalesce(nullif(btrim(e.species_lat), ''), h.species_sci), lower(btrim(e.species_name)), false
    from public.elurikkus_observations e
    left join lateral (select s.species_sci from public.hk_species s
                       where lower(btrim(e.species_name)) in (lower(s.et_name), lower(s.et_alt_name)) and s.species_sci !~ 'sp\.$'
                       order by s.is_subspecies limit 1) h on true
    where v_key is not null
      and e.observed_at >= greatest(make_date(v_year, 1, 1), (now() at time zone 'Europe/Tallinn')::date - 14)
      and e.observed_at <= (now() at time zone 'Europe/Tallinn')::date
      and e.fetched_at > now() - interval '2 days'
      and e.individual_count is distinct from 0
      and exists (select 1 from regexp_split_to_table(e.observer, ',') w(n)
                  where lower(btrim(w.n)) in (select k from public._observer_keys(v_key) k))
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
