-- P227c: sightings that are not from Elurikkus or eBird. First source: a social media link added by an admin.
-- Only admins can read or write them, through the functions below. No alert, count or other feature may read this table.
-- P237 (users' own sightings) can add its own source later.
set local lock_timeout = '5s';

create table public.app_sightings (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'link' check (source in ('link')),
  created_by uuid references auth.users (id) on delete set null,
  species_et text not null,                 -- the name EstBirds uses
  species_sci text,
  seen_on date not null,
  bird_count int check (bird_count between 1 and 100000),
  place_kind text not null check (place_kind in ('exact', 'village', 'municipality', 'county', 'none')),
  place_text text check (length(place_text) <= 120),
  county text check (length(county) <= 60),
  lat double precision check (lat between 57.4 and 60.0),
  lon double precision check (lon between 21.3 and 28.3),
  radius_m int check (radius_m between 300 and 90000),
  note text check (length(note) <= 300),    -- the admin's own words, never the post
  link_key text unique,                     -- the same post in another form of link has the same key
  link_url text,                            -- cleaned: no tracking parts
  hidden boolean not null default false,    -- taken off the map because Elurikkus or eBird has the bird too
  keep boolean not null default false,      -- the admin has answered that question
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lon is null)),
  check ((lat is null) = (place_kind = 'none')),
  -- A rough place always has a circle, so it can never look like an exact point.
  check ((radius_m is null) = (place_kind in ('exact', 'none'))),
  check (source <> 'link' or (link_key is not null and link_url is not null))
);
alter table public.app_sightings enable row level security;
revoke all on public.app_sightings from public, anon, authenticated;

-- A pasted link without tracking parts, and a key that is the same for every form of it. Raises for anything but a post on Facebook or Instagram.
create function public._sighting_link(p_url text, out key text, out url text)
language plpgsql immutable set search_path = '' as $$
declare m text[]; h text; p text; q text; a text; b text;
begin
  m := regexp_match(btrim(p_url), '^https?://([^/?#@:\s\\]+)(/[^?#\s\\]*)?(?:\?([^#\s]*))?(?:#\S*)?$', 'i');
  if m is null or length(p_url) > 1000 then raise exception 'unknown link' using errcode = '22023'; end if;
  h := regexp_replace(lower(m[1]), '^(www|m|web|mbasic|touch|[a-z]{2}-[a-z]{2})\.', '');
  p := regexp_replace(coalesce(m[2], ''), '/+$', '');
  q := '&' || coalesce(m[3], '');
  if h in ('facebook.com', 'fb.com') then
    if p ~ '^/reels?/[0-9]+$' then
      a := substring(p from '[0-9]+$'); key := 'fb:video:' || a; url := 'https://www.facebook.com/reel/' || a;
    elsif p = '/watch' and q ~ '&v=[0-9]+' then
      a := substring(q from '&v=([0-9]+)'); key := 'fb:video:' || a; url := 'https://www.facebook.com/watch/?v=' || a;
    elsif p ~ '^/[^/]+/videos/([^/]+/)*[0-9]+$' then
      a := substring(p from '[0-9]+$'); key := 'fb:video:' || a; url := 'https://www.facebook.com/watch/?v=' || a;
    elsif p in ('/photo', '/photo.php') and q ~ '&fbid=[0-9]+' then
      a := substring(q from '&fbid=([0-9]+)'); key := 'fb:photo:' || a;
      -- set and idorvanity say which group the photo is in; without them the link may not open for its members
      url := 'https://www.facebook.com/photo/?fbid=' || a
        || coalesce('&set=' || substring(q from '&set=((?:gm|pcb)\.[0-9]+)(?:&|$)'), '')
        || coalesce('&idorvanity=' || substring(q from '&idorvanity=([0-9]+)(?:&|$)'), '');
    elsif p ~ '^/[^/]+/photos/([^/]+/)*[0-9]+$' then
      a := substring(p from '[0-9]+$'); key := 'fb:photo:' || a; url := 'https://www.facebook.com/photo/?fbid=' || a;
    elsif p ~ '^/groups/[A-Za-z0-9.]+/(posts|permalink)/[A-Za-z0-9]+$' then
      a := substring(p from '[A-Za-z0-9]+$'); key := 'fb:post:' || a;
      url := 'https://www.facebook.com/groups/' || split_part(p, '/', 3) || '/posts/' || a;
    elsif p in ('/permalink.php', '/story.php') and q ~ '&story_fbid=[A-Za-z0-9]+' and q ~ '&id=[0-9]+' then
      a := substring(q from '&story_fbid=([A-Za-z0-9]+)'); b := substring(q from '&id=([0-9]+)'); key := 'fb:post:' || a;
      url := 'https://www.facebook.com/permalink.php?story_fbid=' || a || '&id=' || b;
    elsif p ~ '^/share/([prv]/)?[A-Za-z0-9_-]+$' then
      key := 'fb:share:' || substring(p from '[A-Za-z0-9_-]+$'); url := 'https://www.facebook.com' || p || '/';
    elsif p ~ '^/[A-Za-z0-9.]+/posts/([^/]+/)*(pfbid[A-Za-z0-9]+|[0-9]+)$' then
      a := substring(p from '[A-Za-z0-9]+$'); key := 'fb:post:' || a;
      url := 'https://www.facebook.com/' || split_part(p, '/', 2) || '/posts/' || a;
    end if;
  elsif h = 'fb.watch' and p ~ '^/[A-Za-z0-9_-]+$' then
    key := 'fb:watch:' || substr(p, 2); url := 'https://fb.watch' || p || '/';
  elsif h = 'instagram.com' and p ~ '^/([^/]+/)?(p|reels?|tv)/[A-Za-z0-9_-]+$' then
    a := substring(p from '[A-Za-z0-9_-]+$'); key := 'ig:' || a; url := 'https://www.instagram.com/p/' || a || '/';
  end if;
  if key is null then raise exception 'unknown link' using errcode = '22023'; end if;
end $$;

-- "Lepalind" or "aed-lepalind" -> Aed-lepalind, Phoenicurus phoenicurus. No row for a name that is not a species we know.
create function public._sighting_species(p_name text) returns table (name text, sci text)
language sql stable set search_path = '' as $$
  with n as (select lower(btrim(p_name)) as v),
  h as (select s.et_name, s.et_alt_name, s.species_sci from public.hk_species s, n
        where not s.is_subspecies and n.v in (lower(s.et_name), lower(s.et_alt_name)) limit 1),
  c as (select e.species_name, 1 as o from public.elurikkus_cache e, n where lower(e.species_name) = n.v
        union all
        select e.species_name, 2 from public.elurikkus_cache e, h where lower(e.species_name) in (lower(h.et_name), lower(h.et_alt_name))
        union all
        select h.et_name, 3 from h)
  select c.species_name, coalesce((select g.species_lat from public.gbif_taxon_keys g where g.species_name = c.species_name limit 1), (select species_sci from h))
  from c order by c.o limit 1
$$;

create function public._sighting_admin() returns void
language plpgsql stable set search_path = '' as $$
begin
  if public.has_role(auth.uid(), 'admin') is not true then raise exception 'admins only' using errcode = '42501'; end if;
end $$;

-- Before reading a post: the cleaned link, and the id when it is already here.
create function public.check_sighting_link(p_url text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l record;
begin
  perform public._sighting_admin();
  select * into l from public._sighting_link(p_url);
  return jsonb_build_object('url', l.url, 'key', l.key, 'id', (select s.id from public.app_sightings s where s.link_key = l.key));
end $$;

-- Is the bird likely at that time of year? Elurikkus records in the same month, and in the months before and after it, since July 2023.
create function public.check_sighting_species(p_names text[], p_on date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._sighting_admin();
  if p_on is null or coalesce(cardinality(p_names), 0) not between 1 and 6 then raise exception 'give 1 to 6 names and a date' using errcode = '22023'; end if;
  return (select jsonb_agg(jsonb_build_object('asked', a.n, 'name', s.name, 'sci', s.sci, 'month', r.m, 'near', r.near, 'total', r.total,
      'protected', exists (select 1 from public.protected_species p where p.name_et = s.name)) order by a.o)
    from unnest(p_names) with ordinality a(n, o)
    left join lateral public._sighting_species(a.n) s on true
    left join lateral (
      select count(*) filter (where d.off = 0) as m, count(*) filter (where d.off in (1, 11)) as near, count(*) as total
      from (select (extract(month from e.observed_at)::int - extract(month from p_on)::int + 12) % 12 as off
            from public.elurikkus_observations e where e.species_name = s.name and e.observed_at >= date '2023-07-01') d
    ) r on s.name is not null);
end $$;

-- p: {id?, link, species, date, count, place_kind, place, county, lat, lon, radius, note}. With id it changes that row; the link stays.
-- A link that is already here changes nothing and gives back {id, duplicate: true}.
create function public.save_app_sighting(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p->>'id')::uuid; v_old uuid; l record; s record;
  v_on date := (p->>'date')::date; v_kind text := p->>'place_kind';
  v_lat float8; v_lon float8; v_radius int;
begin
  perform public._sighting_admin();
  select * into s from public._sighting_species(p->>'species');
  if s.name is null then raise exception 'unknown species' using errcode = '22023'; end if;
  if v_on is null or v_on > (now() at time zone 'Europe/Tallinn')::date or v_on < date '2000-01-01' then
    raise exception 'bad date' using errcode = '22023';
  end if;
  if v_kind is distinct from 'none' then
    v_lat := round((p->>'lat')::numeric, case when v_kind = 'exact' then 5 else 3 end);
    v_lon := round((p->>'lon')::numeric, case when v_kind = 'exact' then 5 else 3 end);
    if v_kind <> 'exact' then v_radius := round((p->>'radius')::numeric)::int; end if;
  end if;

  if v_id is null then
    select * into l from public._sighting_link(p->>'link');
    insert into public.app_sightings (created_by, species_et, species_sci, seen_on, bird_count, place_kind, place_text, county, lat, lon, radius_m, note, link_key, link_url)
    values (auth.uid(), s.name, s.sci, v_on, (p->>'count')::int, v_kind, nullif(btrim(p->>'place'), ''), nullif(btrim(p->>'county'), ''),
            v_lat, v_lon, v_radius, nullif(btrim(p->>'note'), ''), l.key, l.url)
    on conflict (link_key) do nothing returning id into v_id;
    if v_id is null then
      select t.id into v_old from public.app_sightings t where t.link_key = l.key;
      return jsonb_build_object('id', v_old, 'duplicate', true);
    end if;
  else
    update public.app_sightings t set
      species_et = s.name, species_sci = s.sci, seen_on = v_on, bird_count = (p->>'count')::int, place_kind = v_kind,
      place_text = nullif(btrim(p->>'place'), ''), county = nullif(btrim(p->>'county'), ''), lat = v_lat, lon = v_lon, radius_m = v_radius,
      note = nullif(btrim(p->>'note'), ''), updated_at = now(),
      -- another bird, day or place: the question about Elurikkus must be asked again
      hidden = t.hidden and (t.species_et, t.seen_on, t.lat, t.lon) is not distinct from (s.name, v_on, v_lat, v_lon),
      keep = t.keep and (t.species_et, t.seen_on, t.lat, t.lon) is not distinct from (s.name, v_on, v_lat, v_lon)
    where t.id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  return jsonb_build_object('id', v_id, 'duplicate', false);
end $$;

create function public.delete_app_sighting(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._sighting_admin();
  delete from public.app_sightings where id = p_id;
end $$;

-- "Elurikkuses on sama lind": hide this marker, or keep it (also brings back a hidden one).
create function public.hide_app_sighting(p_id uuid, p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._sighting_admin();
  update public.app_sightings set hidden = p_hide, keep = not p_hide, updated_at = now() where id = p_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;

-- null for everyone but admins. Before anyone else gets these markers: the 50 protected species must be rounded here
-- (protected_area_lat/lon) without place, note and link, and rows that are not on the map must stay out.
-- status: map, hidden, old (over 30 days) or no_place. match: the same bird on Elurikkus or eBird, a day apart at most.
create function public.get_app_sightings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.has_role(auth.uid(), 'admin') then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.species_et, 'sci', s.species_sci, 'date', s.seen_on, 'count', s.bird_count,
        'place_kind', s.place_kind, 'place', s.place_text, 'county', s.county, 'lat', s.lat, 'lon', s.lon, 'radius', s.radius_m,
        'note', s.note, 'url', s.link_url, 'until', s.seen_on + 30, 'status', s.status, 'match', m.j,
        'protected', exists (select 1 from public.protected_species p where p.name_et = s.species_et)) order by s.seen_on desc, s.created_at desc)
    from (
      select t.*, case when t.place_kind = 'none' then 'no_place' when t.hidden then 'hidden'
                       when t.seen_on + 30 < (now() at time zone 'Europe/Tallinn')::date then 'old' else 'map' end as status
      from public.app_sightings t where t.source = 'link'
    ) s
    left join lateral (
      select jsonb_build_object('source', c.src, 'date', c.d, 'place', c.place) as j
      from (
        select 'Elurikkus' as src, e.observed_at as d, e.locality as place, e.lat, e.lon, e.county
        from public.elurikkus_observations e
        where e.species_name = s.species_et and e.observed_at between s.seen_on - 1 and s.seen_on + 1
        union all
        select 'eBird', left(b.t, 10)::date, b.location_name, b.lat, b.lon, null
        from public.ebird_cache b
        where b.species_name = s.species_et and b.t ~ '^\d{4}-\d{2}-\d{2}' and left(b.t, 10) between (s.seen_on - 1)::text and (s.seen_on + 1)::text
      ) c
      where case when c.lat is not null and c.lon is not null
          then sqrt(power((c.lat - s.lat) * 111.2, 2) + power((c.lon - s.lon) * 111.2 * cos(radians(s.lat)), 2)) <= 10 + coalesce(s.radius_m, 0) / 1000.0
          else lower(regexp_replace(btrim(c.county), '\s*(maakond|county|maa)$', '', 'i')) = lower(regexp_replace(btrim(s.county), '\s*(maakond|county|maa)$', '', 'i')) end
      order by abs(c.d - s.seen_on), c.src = 'eBird' limit 1
    ) m on s.status = 'map' and not s.keep
  ), '[]'::jsonb) end
$$;

revoke all on function public._sighting_link(text), public._sighting_species(text), public._sighting_admin(), public.check_sighting_link(text),
  public.check_sighting_species(text[], date), public.save_app_sighting(jsonb), public.delete_app_sighting(uuid),
  public.hide_app_sighting(uuid, boolean), public.get_app_sightings() from public, anon, authenticated;
grant execute on function public.check_sighting_link(text), public.check_sighting_species(text[], date), public.save_app_sighting(jsonb),
  public.delete_app_sighting(uuid), public.hide_app_sighting(uuid, boolean), public.get_app_sightings() to authenticated;
