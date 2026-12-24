-- P210b: rarity alert groups (new / mega / super / near), Premium only.
-- Devices get an owner, users choose groups, and rarity_alert_commit decides what is pushed:
-- per species and county at most two pushes a Tallinn day, the second at least 6 h after the first.
-- Protected species never leave with a place name, only the county.

set local lock_timeout = '5s';

-- 1. Device owner ---------------------------------------------------------------------------------
alter table public.push_subscriptions add column user_id uuid references auth.users(id) on delete set null;
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id) where user_id is not null;

-- Called at every launch while signed in; another user signing in on the device takes it over.
create function public.push_sub_link(p_endpoint text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  update public.push_subscriptions set user_id = auth.uid()
   where public._push_endpoint_ok(p_endpoint) and endpoint = p_endpoint;
  return found;
end $$;

-- Called at sign-out. Knowing the endpoint is the credential, as for push_sub_delete.
create function public.push_sub_unlink(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  update public.push_subscriptions set user_id = null
   where public._push_endpoint_ok(p_endpoint) and endpoint = p_endpoint
$$;

-- As P181b, plus: the owner moves to the new endpoint.
create or replace function public.push_sub_rotate(
  p_old_endpoint text, p_endpoint text, p_p256dh text, p_auth text, p_device_label text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_species text[]; v_user uuid;
begin
  if p_old_endpoint is not null and public._push_endpoint_ok(p_old_endpoint) then
    select subscribed_species, user_id into v_species, v_user from public.push_subscriptions where endpoint = p_old_endpoint;
  end if;
  perform public.push_sub_upsert(p_endpoint, p_p256dh, p_auth, v_species, p_device_label);
  if v_user is not null then
    update public.push_subscriptions set user_id = v_user where endpoint = p_endpoint;
  end if;
  if p_old_endpoint is not null and p_old_endpoint <> p_endpoint then
    delete from public.push_subscriptions where endpoint = p_old_endpoint;
  end if;
end $$;

-- 2. The user's groups ----------------------------------------------------------------------------
insert into public.role_permissions (role, permission_key)
select r, 'alerts.groups' from unnest(array['user_level_2', 'admin']::public.app_role[]) r
where not exists (select 1 from public.role_permissions p where p.role = r and p.permission_key = 'alerts.groups');

create table public.alert_groups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  groups text[] not null default '{}' check (groups <@ array['new', 'mega', 'super', 'near']),
  updated_at timestamptz not null default now()
);
alter table public.alert_groups enable row level security;
revoke all on public.alert_groups from public, anon, authenticated;

create function public.alert_groups_get()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce((select g.groups from public.alert_groups g where g.user_id = auth.uid()), '{}')
$$;

create function public.alert_groups_set(p_groups text[])
returns text[] language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  if auth.uid() is null or (cardinality(p_groups) > 0 and not public.has_permission(auth.uid(), 'alerts.groups')) then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v from unnest(p_groups) x;
  insert into public.alert_groups as g (user_id, groups) values (auth.uid(), v)
  on conflict (user_id) do update set groups = excluded.groups, updated_at = now();
  return v;
end $$;

-- Sender only. Premium and the account status are checked again at every send.
create function public.get_alert_group_devices()
returns table(endpoint text, key_p256dh text, key_auth text, groups text[])
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.key_p256dh, s.key_auth, g.groups
  from public.push_subscriptions s
  join public.alert_groups g on g.user_id = s.user_id and cardinality(g.groups) > 0
  where public.has_permission(s.user_id, 'alerts.groups')
    and not exists (select 1 from public.profiles p where p.id = s.user_id and p.status = 'disabled')
$$;

-- 3. County helpers -------------------------------------------------------------------------------
-- "Harju County", "Harjumaa", "Harju" -> "Harju maakond"; anything else -> null.
create function public.alert_county(p text)
returns text language sql immutable set search_path = '' as $$
  select c || ' maakond'
  from unnest(array['Harju', 'Hiiu', 'Ida-Viru', 'Jõgeva', 'Järva', 'Lääne', 'Lääne-Viru', 'Põlva', 'Pärnu',
                    'Rapla', 'Saare', 'Tartu', 'Valga', 'Viljandi', 'Võru']) c
  where c = regexp_replace(btrim(split_part(coalesce(p, ''), '/', 1)), '( maakond| County|maa)$', '')
$$;

-- County of an eBird point: the nearest municipality cell (P212g, 0.05 degrees), at most about 40 km away.
create function public.alert_county_at(p_lat double precision, p_lon double precision)
returns text language sql stable security definer set search_path = '' as $$
  with m as (
    select unnest(string_to_array(names, ',')) as name, county from (values
      ('Harju', 'Anija vald,Harku vald,Jõelähtme vald,Keila linn,Kiili vald,Kose vald,Kuusalu vald,Loksa linn,Lääne-Harju vald,Maardu linn,Raasiku vald,Rae vald,Saku vald,Saue vald,Tallinn,Viimsi vald'),
      ('Hiiu', 'Hiiumaa vald'),
      ('Ida-Viru', 'Alutaguse vald,Jõhvi vald,Kohtla-Järve linn,Lüganuse vald,Narva linn,Narva-Jõesuu linn,Sillamäe linn'),
      ('Jõgeva', 'Jõgeva vald,Mustvee vald,Põltsamaa vald'),
      ('Järva', 'Järva vald,Paide linn,Türi vald'),
      ('Lääne', 'Haapsalu linn,Lääne-Nigula vald,Vormsi vald'),
      ('Lääne-Viru', 'Haljala vald,Kadrina vald,Rakvere linn,Rakvere vald,Tapa vald,Vinni vald,Viru-Nigula vald,Väike-Maarja vald'),
      ('Põlva', 'Kanepi vald,Põlva vald,Räpina vald'),
      ('Pärnu', 'Häädemeeste vald,Kihnu vald,Lääneranna vald,Pärnu linn,Põhja-Pärnumaa vald,Saarde vald,Tori vald'),
      ('Rapla', 'Kehtna vald,Kohila vald,Märjamaa vald,Rapla vald'),
      ('Saare', 'Muhu vald,Ruhnu vald,Saaremaa vald'),
      ('Tartu', 'Elva vald,Kambja vald,Kastre vald,Luunja vald,Nõo vald,Peipsiääre vald,Tartu linn,Tartu vald'),
      ('Valga', 'Otepää vald,Tõrva vald,Valga vald'),
      ('Viljandi', 'Mulgi vald,Põhja-Sakala vald,Viljandi linn,Viljandi vald'),
      ('Võru', 'Antsla vald,Rõuge vald,Setomaa vald,Võru linn,Võru vald')
    ) v(county, names)
  )
  select m.county || ' maakond'
  from public.hotspot_municipality h join m on m.name = h.name
  where h.gi between floor(p_lat / 0.05)::int - 7 and floor(p_lat / 0.05)::int + 7
    and h.gj between floor(p_lon / 0.05)::int - 14 and floor(p_lon / 0.05)::int + 14
  order by power(h.gi + 0.5 - p_lat / 0.05, 2) + power((h.gj + 0.5 - p_lon / 0.05) * 0.52, 2)
  limit 1
$$;

-- 4. What has been seen and sent (service role only, never a place) --------------------------------
create table public.rarity_alert_seen (
  src text not null, rec_id text not null, seen_at timestamptz not null default now(),
  primary key (src, rec_id)
);
create table public.rarity_alert_sent (
  id bigint generated always as identity primary key,
  species_name text not null, county text not null default '', obs_date date not null,
  groups text[] not null, sent_at timestamptz not null default now()
);
create index rarity_alert_sent_species_idx on public.rarity_alert_sent (species_name, sent_at desc);
alter table public.rarity_alert_seen enable row level security;
alter table public.rarity_alert_sent enable row level security;
revoke all on public.rarity_alert_seen, public.rarity_alert_sent from public, anon, authenticated;

-- p_species: every species of the app, [{n: Estonian name, s: Latin name, l: level}].
-- p_extra: eBird rows and Elurikkus species outside the server list,
--          [{src, id, n, s, t, county, place, lat, lon}].
create function public.rarity_alert_commit(p_species jsonb, p_extra jsonb default '[]')
returns table(species_name text, groups text[], county text, place text, obs_date date, src text, slot int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Europe/Tallinn')::date;
begin
  if jsonb_typeof(p_species) is distinct from 'array' or jsonb_typeof(p_extra) is distinct from 'array' then
    raise exception 'p_species and p_extra must be json arrays';
  end if;
  perform pg_advisory_xact_lock(hashtext('rarity_alert_commit'));

  return query
  with sp as (
    select distinct on (n) n, s, l from (
      select normalize(btrim(x->>'n'), NFC) n, nullif(btrim(x->>'s'), '') s, x->>'l' l
      from jsonb_array_elements(p_species) x
    ) q where n <> '' order by n
  ), raw as (
    select 'elurikkus' src, coalesce(o.sub_id, o.id::text) rec_id, o.species_name n, sp.s, sp.l, o.observed_at::date d,
           coalesce(public.alert_county(o.county), case when o.lat between 57 and 60.5 and o.lon between 20 and 29.5 then public.alert_county_at(o.lat, o.lon) end) c, nullif(btrim(o.locality), '') pl
    from sp join public.elurikkus_observations o on o.species_name = sp.n
    where o.observed_at >= v_today - 3 and o.observed_at < v_today + 1
    union all
    select e.src, e.id, e.n, coalesce(e.s, sp.s), sp.l, e.d,
           coalesce(public.alert_county(e.county), case when e.lat between 57 and 60.5 and e.lon between 20 and 29.5 then public.alert_county_at(e.lat, e.lon) end),
           nullif(btrim(e.place), '')
    from (
      select x->>'src' src, x->>'id' id, normalize(btrim(x->>'n'), NFC) n, nullif(btrim(x->>'s'), '') s,
             case when pg_input_is_valid(left(x->>'t', 10), 'date') then left(x->>'t', 10)::date end d, x->>'county' county, x->>'place' place,
             case when pg_input_is_valid(x->>'lat', 'float8') then (x->>'lat')::float8 end lat,
             case when pg_input_is_valid(x->>'lon', 'float8') then (x->>'lon')::float8 end lon
      from jsonb_array_elements(p_extra) x
      where x->>'src' in ('elurikkus', 'ebird') and coalesce(x->>'id', '') <> '' and x->>'t' ~ '^\d{4}-\d{2}-\d{2}'
    ) e left join sp on sp.n = e.n
    where e.n <> '' and e.d between v_today - 3 and v_today
  ), kind as (
    -- New for Estonia: neither name is on the Estonian list (hk_species) and Elurikkus has no record older than two weeks.
    select k.n, k.s, k.l, array_remove(array[
        case when k.s ~ '^[A-Z][a-z]+ [a-z-]{3,}( |$)' and k.s !~ '( x |×| spp?\M)' and not exists (
               select 1 from public.hk_species h
               where lower(k.n) in (lower(h.et_name), lower(h.et_alt_name))
                  or split_part(k.s, ' ', 1) || ' ' || split_part(k.s, ' ', 2) in (h.taxon_sci, h.species_sci))
             and not exists (select 1 from public.elurikkus_observations o where o.species_name = k.n and o.observed_at < v_today - 14)
             then 'new' end,
        case when k.l in ('mega', 'super') then k.l end], null) g
    from (select distinct n, s, l from raw) k
  ), fresh as (
    insert into public.rarity_alert_seen (src, rec_id)
    select distinct r.src, r.rec_id from raw r join kind k on k.n = r.n and cardinality(k.g) > 0
    on conflict do nothing
    returning rarity_alert_seen.src, rarity_alert_seen.rec_id
  ), one as (
    select distinct on (r.n, coalesce(r.c, '')) r.n, coalesce(r.c, '') c, r.pl, r.d, r.src, k.g
    from fresh f join raw r on r.src = f.src and r.rec_id = f.rec_id
    join kind k on k.n = r.n and k.s is not distinct from r.s and k.l is not distinct from r.l and cardinality(k.g) > 0
    order by r.n, coalesce(r.c, ''), r.d desc, (r.pl is null), r.src desc
  ), due as (
    select o.*, h.today_n
    from one o cross join lateral (
      select count(*) filter (where (t.sent_at at time zone 'Europe/Tallinn')::date = v_today)::int today_n,
             max(t.sent_at) last_at, max(t.obs_date) last_d
      from public.rarity_alert_sent t where t.species_name = o.n and t.county = o.c
    ) h
    where case when o.c = '' then
            -- Unknown county is never a new county: only when nothing went out for the species in 24 h.
            not exists (select 1 from public.rarity_alert_sent t where t.species_name = o.n and t.sent_at > now() - interval '24 hours')
            and not exists (select 1 from one o2 where o2.n = o.n and o2.c <> '')
          else h.today_n < 2 and (h.last_at is null or (h.last_at <= now() - interval '6 hours'
               and (o.d > h.last_d or (h.today_n > 0 and o.d = h.last_d)))) end
  ), ins as (
    insert into public.rarity_alert_sent (species_name, county, obs_date, groups)
    select n, c, d, g from due
    returning 1
  )
  select due.n, due.g, nullif(due.c, ''),
         case when exists (select 1 from public.protected_species p where lower(normalize(p.name_et, NFC)) = lower(due.n)) then null else due.pl end,
         due.d, due.src, due.today_n + 1
  from due order by due.n, due.c;

  delete from public.rarity_alert_seen where seen_at < now() - interval '30 days';
  delete from public.rarity_alert_sent where sent_at < now() - interval '400 days';
end $$;

-- 5. Who may call what ----------------------------------------------------------------------------
revoke all on function public.push_sub_link(text), public.push_sub_unlink(text), public.alert_groups_get(),
  public.alert_groups_set(text[]), public.get_alert_group_devices(), public.alert_county(text),
  public.alert_county_at(double precision, double precision), public.rarity_alert_commit(jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.push_sub_link(text), public.alert_groups_get(), public.alert_groups_set(text[]) to authenticated;
grant execute on function public.push_sub_unlink(text) to anon, authenticated;
grant execute on function public.get_alert_group_devices(), public.rarity_alert_commit(jsonb, jsonb) to service_role;
