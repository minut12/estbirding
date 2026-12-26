-- P224a: Raamatumarkmed, short notes from a printed bird guide shown on Linnukohad.
-- Reading: get_book_notes() only (permission maps.hotspots). Writing: admins, straight to the tables (RLS).
-- A note about a protected species (public.protected_species) reaches admins only. This is decided when it is read,
-- so a species that becomes protected later is covered too.

create table public.book_note_places (
  id         bigint generated always as identity primary key,
  name       text not null unique check (btrim(name) = name and char_length(name) between 2 and 60),
  county     text not null check (char_length(county) between 3 and 40),
  lat        numeric(8,5) not null check (lat between 57.4 and 59.9),
  lon        numeric(8,5) not null check (lon between 21.4 and 28.3),
  gi         int generated always as (floor(lat * 20)::int) stored,
  gj         int generated always as (floor(lon * 20)::int) stored,
  created_at timestamptz not null default now()
);

create table public.book_notes (
  id         bigint generated always as identity primary key,
  place_id   bigint not null references public.book_note_places(id) on delete cascade,
  kind       text not null check (kind in ('note', 'record', 'point')),
  body       text not null check (btrim(body) = body and char_length(body) between 2 and 300),
  species    text[] not null default '{}',
  amount     int check (amount > 0),
  seen_on    date check (seen_on between date '1900-01-01' and date '2100-01-01'),
  lat        numeric(8,5) check (lat between 57.4 and 59.9),
  lon        numeric(8,5) check (lon between 21.4 and 28.3),
  admin_only boolean not null default false,
  source     text not null default 'M. Ots, U. Paal, „Eesti linnuvaatleja teejuht“' check (char_length(source) between 3 and 160),
  sort       int not null default 0,
  created_at timestamptz not null default now(),
  constraint book_notes_record check (kind <> 'record' or (cardinality(species) = 1 and amount is not null and seen_on is not null)),
  constraint book_notes_point check ((kind = 'point') = (lat is not null and lon is not null) and (lat is null) = (lon is null))
);
create index book_notes_place_idx on public.book_notes (place_id, sort, id);

alter table public.book_note_places enable row level security;
alter table public.book_notes enable row level security;
revoke all on public.book_note_places, public.book_notes from public, anon, authenticated;
grant select, insert, update, delete on public.book_note_places, public.book_notes to authenticated;
create policy book_note_places_admin on public.book_note_places for all to authenticated
  using ((select public.has_role(auth.uid(), 'admin'))) with check ((select public.has_role(auth.uid(), 'admin')));
create policy book_notes_admin on public.book_notes for all to authenticated
  using ((select public.has_role(auth.uid(), 'admin'))) with check ((select public.has_role(auth.uid(), 'admin')));

-- True when only admins may see the note: marked so, its species is protected, or its text names a protected species
-- (matched from the start of a word without the last letter, so inflected forms count).
create function public.book_note_hidden(p_admin_only boolean, p_species text[], p_body text)
returns boolean language sql stable set search_path = '' as $$
  select p_admin_only or exists (
    select 1 from public.protected_species p
    where lower(p.name_et) in (select lower(btrim(s)) from unnest(p_species) s)
       or p_body ~* ('\m' || left(p.name_et, greatest(3, char_length(p.name_et) - 1)))
  );
$$;
revoke all on function public.book_note_hidden(boolean, text[], text) from public, anon, authenticated;

create function public.get_book_notes()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_out jsonb;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'maps.hotspots')
     or exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'disabled') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  v_admin := public.has_role(auth.uid(), 'admin');
  with n as (
    select b.*, public.book_note_hidden(b.admin_only, b.species, b.body) as hidden from public.book_notes b
  ), seen as (
    select * from n where v_admin or not hidden
  ), pl as (
    select p.*, bool_and(s.hidden) filter (where s.kind <> 'point') as only_admin,
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', s.kind, 'body', s.body, 'species', to_jsonb(s.species), 'amount', s.amount,
        'date', s.seen_on, 'lat', s.lat, 'lon', s.lon, 'source', s.source, 'admin', case when s.hidden then true end)) order by s.sort, s.id) as notes
    from public.book_note_places p join seen s on s.place_id = p.id
    group by p.id
    having count(*) filter (where s.kind <> 'point') > 0
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'name', name, 'county', county, 'lat', lat, 'lon', lon, 'gi', gi, 'gj', gj,
    'admin', case when only_admin then true end, 'notes', notes)) order by name), '[]'::jsonb) into v_out from pl;
  return v_out;
end;
$$;
revoke all on function public.get_book_notes() from public, anon;
grant execute on function public.get_book_notes() to authenticated, service_role;

insert into public.book_note_places (name, county, lat, lon) values
  ('Ristna neem', 'Hiiumaa', 58.92790, 22.04090),
  ('Haldi nina', 'Hiiumaa', 58.80760, 22.44710),
  ('Sõrve säär', 'Saaremaa', 57.91000, 22.05500),
  ('Kuressaare lossipark', 'Saaremaa', 58.24650, 22.47900),
  ('Puise nina', 'Läänemaa', 58.76690, 23.45450),
  ('Harilaid', 'Saaremaa', 58.48390, 21.87070),
  ('Tuhu soo', 'Pärnumaa', 58.57235, 23.83150);

insert into public.book_notes (place_id, kind, body, species, amount, seen_on, lat, lon, sort)
select p.id, v.kind, v.body, v.species, v.amount, v.seen_on::date, v.lat, v.lon, v.sort
from (values
  ('Ristna neem', 'note', 'Parim kevadine aeg on mai. Mustvaeraste ja aulide suur ränne algab tavaliselt 7.–16. mail.', array['Mustvaeras', 'Aul'], null::int, null, null::numeric, null::numeric, 1),
  ('Ristna neem', 'note', 'Männi-käbilindu tasub otsida neeme ümbruse okasmetsadest.', array['Männi-käbilind'], null, null, null, null, 2),
  ('Ristna neem', 'point', 'Tee Ristna säärele', '{}', null, null, 58.93100, 22.05920, 3),
  ('Ristna neem', 'point', 'Ristna säär', '{}', null, null, 58.92790, 22.04090, 4),
  ('Ristna neem', 'point', 'Kalana sadam', '{}', null, null, 58.92090, 22.05660, 5),
  ('Haldi nina', 'note', 'Siit leiti novembris 2012 Eesti esimene mongoolia kõnnuõgija.', array['Mongoolia kõnnuõgija'], null, null, null, null, 1),
  ('Sõrve säär', 'record', 'Aul, rändel', array['Aul'], 35000, '2002-11-05', null, null, 1),
  ('Sõrve säär', 'record', 'Aul, peatumas', array['Aul'], 73000, '2002-10-30', null, null, 2),
  ('Sõrve säär', 'record', 'Suurrüdi', array['Suurrüdi'], 5078, '2004-05-30', null, null, 3),
  ('Sõrve säär', 'record', 'Alk', array['Alk'], 2821, '2002-11-07', null, null, 4),
  ('Kuressaare lossipark', 'note', 'Kaelus-kärbsenäpp pesitseb pargis mõnel aastal. Otsi teda mai ja juuni varahommikutel.', array['Kaelus-kärbsenäpp'], null, null, null, null, 1),
  ('Puise nina', 'record', 'Lapi tsiitsitaja', array['Lapi tsiitsitaja'], 7, '2011-10-11', null, null, 1),
  ('Harilaid', 'note', 'Nõmmekiur pesitseb luidetel mõnel aastal.', array['Nõmmekiur'], null, null, null, null, 1),
  ('Tuhu soo', 'note', 'Kaljukotkast võib näha vaatetornist, kui jätkub kannatust.', array['Kaljukotkas'], null, null, null, null, 1)
) v(place, kind, body, species, amount, seen_on, lat, lon, sort)
join public.book_note_places p on p.name = v.place;
