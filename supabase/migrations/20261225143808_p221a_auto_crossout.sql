-- P221a: cross out the user's own species of this year automatically (Premium, setting in Seaded).
-- Automatic crossouts are worked out on load and never written to map_species_preferences.

alter table public.profiles add column if not exists auto_crossout boolean not null default false;
grant update (auto_crossout) on public.profiles to authenticated;

insert into public.role_permissions (role, permission_key)
values ('user_level_2', 'maps.auto_crossout'), ('admin', 'maps.auto_crossout')
on conflict do nothing;

-- This year's species of the signed-in user, as names the maps use. The observer name comes only from the
-- user's own profile. state: off, no_name, invalid_name, loading, busy, failed, not_found, ok.
create or replace function public.get_my_seen_species()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text; v_status text; v_on boolean; v_key text; v_state text;
  f public.elurikkus_observer_fetch%rowtype;
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_complete boolean;
  v_names jsonb; v_count int;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.auto_crossout') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select nullif(btrim(coalesce(p.elurikkus_observer, '')), ''), p.status, p.auto_crossout
    into v_name, v_status, v_on from public.profiles p where p.id = auth.uid();
  if v_status = 'disabled' then raise exception 'account disabled' using errcode = '42501'; end if;
  if not coalesce(v_on, false) then return jsonb_build_object('state', 'off', 'year', v_year); end if;
  if v_name is null then return jsonb_build_object('state', 'no_name', 'year', v_year); end if;
  v_key := lower(v_name);

  -- Starts the fetch, refreshes it after 6 h and takes in finished pages (as get_my_pesakast does).
  select x.state into v_state from public.get_observer_latest_obs_v2('', null, v_name) x limit 1;
  if v_state = 'invalid' then return jsonb_build_object('state', 'invalid_name', 'year', v_year); end if;
  select * into f from public.elurikkus_observer_fetch where observer = v_key;
  v_state := case when f.observer is null then 'busy' when f.completed_at is null then 'loading'
                  when f.total is null then 'failed' when f.total = 0 then 'not_found' else 'ok' end;

  -- A complete fetch lists every record, so older rows were deleted in Elurikkus and no longer count.
  v_complete := f.completed_at is not null and f.total between 1 and 5000
    and f.total = (select count(*) from public.elurikkus_observer_obs o where o.observer = v_key and o.fetched_at >= f.requested_at);

  with t as (
    select distinct o.taxon_name as sci, lower(btrim(coalesce(o.common_name_est, ''))) as et
    from public.elurikkus_observer_obs o
    where o.observer = v_key
      and o.observed_at >= make_date(v_year, 1, 1)
      and o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
      and not (coalesce(v_complete, false) and o.fetched_at < f.requested_at)
  ), m as (
    -- Same name rules as _pesakast_data: the Estonian name decides, then the scientific name.
    select t.et, coalesce(h1.species_sci, h2.species_sci) as sp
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

  return jsonb_build_object('state', v_state, 'year', v_year, 'count', v_count, 'names', v_names, 'updatedAt', f.completed_at);
end $function$;

revoke all on function public.get_my_seen_species() from public, anon;
grant execute on function public.get_my_seen_species() to authenticated;
