-- P219: a page for every rarity find, with marks, chat and photos. Premium only (permission alerts.groups).
-- A find = one species in one county, while the sightings are at most 14 days apart.
-- The chat is open for 3 days after the last sighting; find_cleanup() then deletes messages and photos.
-- Protected species: no place, no chat, no photos. All tables are closed; the app uses the functions below.

set local lock_timeout = '5s';

-- 1. Tables ---------------------------------------------------------------------------------------
create table public.rarity_finds (
  id uuid primary key default gen_random_uuid(),
  species_name text not null, county text not null default '', groups text[] not null,
  first_date date not null, last_date date not null,
  place text, lat double precision, lon double precision, src text not null,
  created_at timestamptz not null default now()
);
create index rarity_finds_species_idx on public.rarity_finds (species_name, county, last_date desc);
create index rarity_finds_last_idx on public.rarity_finds (last_date desc);

create table public.find_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null, blocked boolean not null default false,
  updated_at timestamptz not null default now()
);
create unique index find_users_nickname_idx on public.find_users (lower(nickname));

create table public.find_marks (
  find_id uuid not null references public.rarity_finds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('like', 'going', 'seen', 'missed')),
  created_at timestamptz not null default now(),
  primary key (find_id, user_id, kind)
);
create index find_marks_user_idx on public.find_marks (user_id);

create table public.find_messages (
  id bigint generated always as identity primary key,
  find_id uuid not null references public.rarity_finds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 500),
  photo_path text unique, created_at timestamptz not null default now(),
  hidden boolean not null default false, -- a reported message its author deleted: admins still see it until the cleanup
  check (body <> '' or photo_path is not null)
);
create index find_messages_find_idx on public.find_messages (find_id, id desc);
create index find_messages_user_idx on public.find_messages (user_id, created_at desc);

create table public.find_reports (
  message_id bigint not null references public.find_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index find_reports_user_idx on public.find_reports (user_id);

alter table public.rarity_finds enable row level security;
alter table public.find_users enable row level security;
alter table public.find_marks enable row level security;
alter table public.find_messages enable row level security;
alter table public.find_reports enable row level security;
revoke all on public.rarity_finds, public.find_users, public.find_marks, public.find_messages, public.find_reports
  from public, anon, authenticated;

-- 2. Helpers (not callable from the app) ------------------------------------------------------------
create function public.find_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.has_permission(auth.uid(), 'alerts.groups')
    and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'disabled')
$$;
create function public.find_guard()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.find_access() then raise exception 'premium required' using errcode = '42501'; end if;
end $$;
create function public.find_is_blocked()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.find_users u where u.user_id = auth.uid() and u.blocked)
$$;
create function public.find_is_protected(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.protected_species p where lower(normalize(p.name_et, NFC)) = lower(normalize(p_name, NFC)))
$$;
create function public.find_chat_open(p_find uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rarity_finds f where f.id = p_find
                 and f.last_date >= (now() at time zone 'Europe/Tallinn')::date - 3 and not public.find_is_protected(f.species_name))
$$;

-- 3. Reading ----------------------------------------------------------------------------------------
create function public.find_json(p_find uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id, 'species', f.species_name, 'county', nullif(f.county, ''), 'groups', f.groups,
    'first', f.first_date, 'last', f.last_date, 'src', f.src, 'protected', x.hid,
    'place', case when not x.hid then f.place end, 'lat', case when not x.hid then f.lat end, 'lon', case when not x.hid then f.lon end,
    'open', public.find_chat_open(f.id),
    'observers', nullif(o.observers, 0), 'birds', o.birds, 'time', o.at,
    'like', m.l, 'going', m.g, 'seen', m.s, 'missed', m.x, 'mine', m.mine,
    'messages', (select count(*) from public.find_messages c where c.find_id = f.id and not c.hidden),
    'reports', case when public.has_role(auth.uid(), 'admin') then
      (select count(*) from public.find_reports r join public.find_messages c on c.id = r.message_id where c.find_id = f.id) end)
  from public.rarity_finds f
  cross join lateral (select public.find_is_protected(f.species_name) hid) x
  cross join lateral (
    select count(distinct e.observer) observers, max(e.individual_count) filter (where e.observed_at = f.last_date) birds,
           max(e.observed_dt) filter (where e.observed_at = f.last_date) at
    from public.elurikkus_observations e
    where e.species_name = f.species_name and e.observed_at between f.first_date and f.last_date
      and (f.county = '' or public.alert_county(e.county) = f.county)) o
  cross join lateral (
    -- "On my way" counts for 3 hours.
    select count(*) filter (where k.kind = 'like') l, count(*) filter (where k.kind = 'going') g,
           count(*) filter (where k.kind = 'seen') s, count(*) filter (where k.kind = 'missed') x,
           coalesce(jsonb_agg(k.kind) filter (where k.user_id = auth.uid()), '[]') mine
    from public.find_marks k
    where k.find_id = f.id and (k.kind <> 'going' or k.created_at > now() - interval '3 hours')) m
  where f.id = p_find
$$;

create function public.find_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.find_guard();
  return coalesce((select jsonb_agg(public.find_json(q.id) order by q.last_date desc, q.species_name, q.county) from (
    select f.id, f.last_date, f.species_name, f.county from public.rarity_finds f
    where f.last_date >= (now() at time zone 'Europe/Tallinn')::date - 60
    order by f.last_date desc, f.species_name, f.county limit 100) q), '[]');
end $$;

-- One find, plus who I am in the chat. null when the find does not exist.
create function public.find_get(p_find uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.find_guard();
  return public.find_json(p_find) || jsonb_build_object(
    'nickname', (select u.nickname from public.find_users u where u.user_id = auth.uid()),
    'blocked', public.find_is_blocked(),
    'admin', public.has_role(auth.uid(), 'admin'));
end $$;

-- The newest 200 messages, oldest first. Other people's user ids never leave the database.
create function public.find_messages_get(p_find uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_admin boolean := public.has_role(auth.uid(), 'admin');
begin
  perform public.find_guard();
  if not public.find_chat_open(p_find) then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', q.id, 'name', coalesce(u.nickname, '?'), 'mine', q.user_id = auth.uid(), 'body', q.body, 'photo', q.photo_path, 'at', q.created_at,
      'reported', exists (select 1 from public.find_reports r where r.message_id = q.id and r.user_id = auth.uid()),
      'reports', case when v_admin then (select count(*) from public.find_reports r where r.message_id = q.id) end,
      'hidden', case when v_admin then q.hidden end, 'blocked', case when v_admin then coalesce(u.blocked, false) end) order by q.id)
    from (select * from public.find_messages c where c.find_id = p_find and (v_admin or not c.hidden) order by c.id desc limit 200) q
    left join public.find_users u on u.user_id = q.user_id), '[]');
end $$;

-- 4. Writing ----------------------------------------------------------------------------------------
create function public.find_set_nickname(p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare v text := regexp_replace(btrim(normalize(coalesce(p_name, ''), NFC)), '\s+', ' ', 'g');
begin
  perform public.find_guard();
  if v !~ '^[A-Za-z0-9ÄÖÕÜŠŽäöõüšž][A-Za-z0-9ÄÖÕÜŠŽäöõüšž ._-]{1,19}$' then raise exception 'nickname_invalid' using errcode = '22023'; end if;
  if lower(v) ~ '(admin|moderaator|estbirds)' and not public.has_role(auth.uid(), 'admin') then
    raise exception 'nickname_taken' using errcode = '23505';
  end if;
  if public.find_is_blocked() then raise exception 'blocked' using errcode = '42501'; end if;
  insert into public.find_users as u (user_id, nickname) values (auth.uid(), v)
  on conflict (user_id) do update set nickname = excluded.nickname, updated_at = now();
  return v;
exception when unique_violation then raise exception 'nickname_taken' using errcode = '23505';
end $$;

create function public.find_mark(p_find uuid, p_kind text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.find_guard();
  if public.find_is_blocked() then raise exception 'blocked' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('like', 'going', 'seen', 'missed') then raise exception 'bad kind' using errcode = '22023'; end if;
  if not exists (select 1 from public.rarity_finds f where f.id = p_find) then raise exception 'no find' using errcode = 'P0002'; end if;
  if not coalesce(p_on, false) then
    delete from public.find_marks k where k.find_id = p_find and k.user_id = auth.uid() and k.kind = p_kind;
  else
    if p_kind <> 'like' and not public.find_chat_open(p_find) then raise exception 'chat_closed' using errcode = '55000'; end if;
    -- Seen and not found exclude each other; having seen it or not ends "on my way".
    if p_kind in ('seen', 'missed') then
      delete from public.find_marks k where k.find_id = p_find and k.user_id = auth.uid() and k.kind in ('going', 'seen', 'missed');
    end if;
    insert into public.find_marks (find_id, user_id, kind) values (p_find, auth.uid(), p_kind)
    on conflict (find_id, user_id, kind) do update set created_at = now();
  end if;
  return public.find_json(p_find);
end $$;

create function public.find_send(p_find uuid, p_body text, p_photo text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_body text := btrim(coalesce(p_body, '')); v_id bigint;
begin
  perform public.find_guard();
  perform pg_advisory_xact_lock(hashtext('find_send:' || auth.uid()::text));
  if not exists (select 1 from public.find_users u where u.user_id = auth.uid()) then raise exception 'nickname_missing' using errcode = '55000'; end if;
  if public.find_is_blocked() then raise exception 'blocked' using errcode = '42501'; end if;
  if not public.find_chat_open(p_find) then raise exception 'chat_closed' using errcode = '55000'; end if;
  if char_length(v_body) > 500 or (v_body = '' and p_photo is null) then raise exception 'bad message' using errcode = '22023'; end if;
  if (select count(*) from public.find_messages c where c.user_id = auth.uid() and c.created_at > now() - interval '1 minute') >= 6
     or (select count(*) from public.find_messages c where c.user_id = auth.uid() and c.created_at > now() - interval '1 day') >= 100 then
    raise exception 'too_fast' using errcode = '55000';
  end if;
  if p_photo is not null and (p_photo not like p_find::text || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'find-photos' and o.name = p_photo and o.owner_id = auth.uid()::text
                     and o.created_at > now() - interval '50 minutes')) then -- the cleanup may take older unused files
    raise exception 'bad photo' using errcode = '22023';
  end if;
  insert into public.find_messages (find_id, user_id, body, photo_path) values (p_find, auth.uid(), v_body, p_photo) returning id into v_id;
  return v_id;
end $$;

create function public.find_report(p_message bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.find_guard();
  insert into public.find_reports (message_id, user_id)
  select c.id, auth.uid() from public.find_messages c where c.id = p_message and c.user_id <> auth.uid()
  on conflict do nothing;
end $$;

-- Own message, or any message for an admin. The photo file goes with the next find_cleanup().
create function public.find_delete_message(p_message bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.find_guard();
  if not public.has_role(auth.uid(), 'admin') and exists (select 1 from public.find_reports r where r.message_id = p_message) then
    update public.find_messages c set hidden = true where c.id = p_message and c.user_id = auth.uid();
  else
    delete from public.find_messages c where c.id = p_message and (c.user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
  end if;
  return found;
end $$;

create function public.find_block(p_message bigint, p_blocked boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then raise exception 'admin only' using errcode = '42501'; end if;
  update public.find_users u set blocked = coalesce(p_blocked, true), updated_at = now()
   where u.user_id = (select c.user_id from public.find_messages c where c.id = p_message) and u.user_id <> auth.uid();
  return found;
end $$;

-- Blocks outlive the messages, so an admin can see and lift them by nickname.
create function public.find_blocked()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(u.nickname order by u.updated_at desc) from public.find_users u where u.blocked), '[]');
end $$;
create function public.find_unblock(p_nickname text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then raise exception 'admin only' using errcode = '42501'; end if;
  update public.find_users u set blocked = false, updated_at = now() where lower(u.nickname) = lower(p_nickname) and u.blocked;
  return found;
end $$;

-- 5. Photos: private bucket, path <find>/<random>.jpg. The owner is known only to the database. ------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('find-photos', 'find-photos', false, 1572864, array['image/jpeg', 'image/webp']);

create function public.find_photo_upload_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.(jpg|webp)$' then return false; end if;
  return public.find_access() and public.find_chat_open(split_part(p_name, '/', 1)::uuid)
    and exists (select 1 from public.find_users u where u.user_id = auth.uid() and not u.blocked)
    and (select count(*) from storage.objects o where o.bucket_id = 'find-photos' and o.owner_id = auth.uid()::text
         and o.created_at > now() - interval '1 day') < 30;
end $$;
create function public.find_photo_read_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.find_access() and exists (select 1 from public.find_messages c where c.photo_path = p_name and public.find_chat_open(c.find_id)
    and (not c.hidden or public.has_role(auth.uid(), 'admin')))
$$;
create policy "Premium can add find photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'find-photos' and public.find_photo_upload_ok(name));
create policy "Premium can see find photos" on storage.objects for select to authenticated
  using (bucket_id = 'find-photos' and public.find_photo_read_ok(name));

-- 6. Cleanup, called by the server: deletes the messages of closed chats and returns the photo files to remove.
create function public.find_cleanup()
returns text[] language plpgsql security definer set search_path = '' as $$
begin
  delete from public.find_messages c where not public.find_chat_open(c.find_id);
  return coalesce((select array_agg(q.name) from (
    select o.name from storage.objects o
    where o.bucket_id = 'find-photos' and o.created_at < now() - interval '1 hour'
      and not exists (select 1 from public.find_messages c where c.photo_path = o.name)
    order by random() limit 100) q), '{}');
end $$;

-- 7. The alert step also keeps the finds, and returns the find for the push link. ----------------------
drop function public.rarity_alert_commit(jsonb, jsonb);
create function public.rarity_alert_commit(p_species jsonb, p_extra jsonb default '[]')
returns table(species_name text, groups text[], county text, place text, obs_date date, src text, slot int, find_id uuid)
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
           coalesce(public.alert_county(o.county), case when o.lat between 57 and 60.5 and o.lon between 20 and 29.5 then public.alert_county_at(o.lat, o.lon) end) c, nullif(btrim(o.locality), '') pl,
           o.lat la, o.lon lo
    from sp join public.elurikkus_observations o on o.species_name = sp.n
    where o.observed_at >= v_today - 3 and o.observed_at < v_today + 1
    union all
    select e.src, e.id, e.n, coalesce(e.s, sp.s), sp.l, e.d,
           coalesce(public.alert_county(e.county), case when e.lat between 57 and 60.5 and e.lon between 20 and 29.5 then public.alert_county_at(e.lat, e.lon) end),
           nullif(btrim(e.place), ''), e.lat, e.lon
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
  ), grp as (
    -- P219: every record of a mega, super or new species belongs to a find: one species in one county.
    -- A species that is no longer "new" keeps its open find going.
    select r.n, coalesce(r.c, '') c,
           string_to_array((array_agg(array_to_string(case when cardinality(k.g) > 0 then k.g else x.groups end, ',') order by cardinality(k.g) desc))[1], ',') g,
           min(r.d) d0, max(r.d) d1, (array_agg(r.src order by r.d desc, r.src desc))[1] src,
           (array_agg(r.pl order by (r.pl is null), r.d desc, r.rec_id desc))[1] pl,
           (array_agg(r.la order by (r.pl is null), r.d desc, r.rec_id desc))[1] la,
           (array_agg(r.lo order by (r.pl is null), r.d desc, r.rec_id desc))[1] lo,
           public.find_is_protected(r.n) hid
    from raw r join kind k on k.n = r.n and k.s is not distinct from r.s and k.l is not distinct from r.l
    left join lateral (select f.groups from public.rarity_finds f where f.species_name = r.n and f.county = coalesce(r.c, '')
                       and f.last_date >= r.d - 14 order by f.last_date desc limit 1) x on true
    where cardinality(k.g) > 0 or x.groups is not null
    group by r.n, coalesce(r.c, '')
  ), upd as (
    update public.rarity_finds f
       set first_date = least(f.first_date, g.d0), last_date = greatest(f.last_date, g.d1), groups = g.g,
           place = case when g.hid then null when g.d1 >= f.last_date then coalesce(g.pl, f.place) else f.place end,
           lat = case when g.hid then null when g.d1 >= f.last_date and g.pl is not null then g.la else f.lat end,
           lon = case when g.hid then null when g.d1 >= f.last_date and g.pl is not null then g.lo else f.lon end,
           src = case when g.d1 >= f.last_date then g.src else f.src end
      from grp g
     where f.species_name = g.n and f.county = g.c and f.last_date >= g.d0 - 14
       and (g.d0 < f.first_date or g.d1 > f.last_date or (f.place is null and g.pl is not null and not g.hid))
    returning 1
  ), ins2 as (
    insert into public.rarity_finds as f (species_name, county, groups, first_date, last_date, place, lat, lon, src)
    select g.n, g.c, g.g, g.d0, g.d1, case when not g.hid then g.pl end,
           case when not g.hid then g.la end, case when not g.hid then g.lo end, g.src
    from grp g
    where not exists (select 1 from public.rarity_finds x
                      where x.species_name = g.n and (x.county = g.c or g.c = '') and x.last_date >= g.d0 - 14)
      and (g.c <> '' or not exists (select 1 from grp g2 where g2.n = g.n and g2.c <> ''))
    returning f.id, f.species_name sn, f.county co
  )
  select due.n, due.g, nullif(due.c, ''),
         case when exists (select 1 from public.protected_species p where lower(normalize(p.name_et, NFC)) = lower(due.n)) then null else due.pl end,
         due.d, due.src, due.today_n + 1,
         coalesce((select i.id from ins2 i where i.sn = due.n and (i.co = due.c or due.c = '') order by i.co limit 1),
                  (select f.id from public.rarity_finds f where f.species_name = due.n and (f.county = due.c or due.c = '')
                   order by f.last_date desc limit 1))
  from due order by due.n, due.c;

  delete from public.rarity_alert_seen where seen_at < now() - interval '30 days';
  delete from public.rarity_alert_sent where sent_at < now() - interval '400 days';
end $$;

-- Once: mega and super finds of the last 60 days for the list, without pushes. Does nothing when older finds exist.
create function public.rarity_finds_backfill(p_species jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Europe/Tallinn')::date; v_n int;
begin
  if exists (select 1 from public.rarity_finds f where f.last_date < v_today - 3) then return 0; end if;
  with sp as (
    select distinct on (n) n, l from (select normalize(btrim(x->>'n'), NFC) n, x->>'l' l from jsonb_array_elements(p_species) x) q
    where l in ('mega', 'super') order by n
  ), rec as (
    select sp.n, sp.l, o.observed_at::date d, coalesce(o.sub_id, o.id::text) id, nullif(btrim(o.locality), '') pl, o.lat la, o.lon lo,
           coalesce(public.alert_county(o.county), case when o.lat between 57 and 60.5 and o.lon between 20 and 29.5 then public.alert_county_at(o.lat, o.lon) end) c
    from sp join public.elurikkus_observations o on o.species_name = sp.n
    where o.observed_at between v_today - 60 and v_today
  ), gap as (
    select *, case when d - lag(d) over (partition by n, c order by d, id) <= 14 then 0 else 1 end g from rec where c is not null
  ), isl as (
    select *, sum(g) over (partition by n, c order by d, id) i from gap
  ), one as (
    select n, c, l, i, min(d) d0, max(d) d1, public.find_is_protected(n) hid,
           (array_agg(pl order by (pl is null), d desc, id desc))[1] pl,
           (array_agg(la order by (pl is null), d desc, id desc))[1] la,
           (array_agg(lo order by (pl is null), d desc, id desc))[1] lo
    from isl group by n, c, l, i
  )
  insert into public.rarity_finds (species_name, county, groups, first_date, last_date, place, lat, lon, src)
  select n, c, array[l], d0, d1, case when not hid then pl end, case when not hid then la end, case when not hid then lo end, 'elurikkus'
  from one where not exists (select 1 from public.rarity_finds f where f.species_name = one.n and f.county = one.c and f.last_date >= one.d0 - 14 and f.first_date <= one.d1 + 14);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 8. Who may call what --------------------------------------------------------------------------------
revoke all on function public.find_access(), public.find_guard(), public.find_is_blocked(), public.find_is_protected(text), public.find_chat_open(uuid),
  public.find_json(uuid), public.find_list(), public.find_get(uuid), public.find_messages_get(uuid), public.find_set_nickname(text),
  public.find_mark(uuid, text, boolean), public.find_send(uuid, text, text), public.find_report(bigint), public.find_delete_message(bigint),
  public.find_block(bigint, boolean), public.find_blocked(), public.find_unblock(text), public.find_photo_upload_ok(text), public.find_photo_read_ok(text), public.find_cleanup(),
  public.rarity_alert_commit(jsonb, jsonb), public.rarity_finds_backfill(jsonb)
  from public, anon, authenticated;
grant execute on function public.find_list(), public.find_get(uuid), public.find_messages_get(uuid), public.find_set_nickname(text),
  public.find_mark(uuid, text, boolean), public.find_send(uuid, text, text), public.find_report(bigint), public.find_delete_message(bigint),
  public.find_block(bigint, boolean), public.find_blocked(), public.find_unblock(text), public.find_photo_upload_ok(text), public.find_photo_read_ok(text) to authenticated;
grant execute on function public.find_cleanup(), public.rarity_alert_commit(jsonb, jsonb), public.rarity_finds_backfill(jsonb) to service_role;
