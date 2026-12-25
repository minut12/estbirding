-- P219f: unread messages and photos on a find. find_reads keeps how far each user has read a chat; nobody else can see it.
create table public.find_reads (
  find_id uuid not null references public.rarity_finds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_id bigint not null,
  primary key (find_id, user_id)
);
create index find_reads_user_idx on public.find_reads (user_id);
alter table public.find_reads enable row level security;
revoke all on public.find_reads from public, anon, authenticated;

create function public.find_read(p_find uuid, p_last bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.find_guard();
  if not public.find_chat_open(p_find) then return; end if;
  -- Never past the newest message, so a wrong number cannot hide later ones. Never backwards.
  insert into public.find_reads (find_id, user_id, last_id)
  select p_find, auth.uid(), least(p_last, max(c.id)) from public.find_messages c where c.find_id = p_find having max(c.id) is not null and p_last is not null
  on conflict (find_id, user_id) do update set last_id = greatest(public.find_reads.last_id, excluded.last_id);
end $$;
revoke all on function public.find_read(uuid, bigint) from public, anon, authenticated;
grant execute on function public.find_read(uuid, bigint) to authenticated;

-- As in P219, plus newTexts and newPhotos.
create or replace function public.find_json(p_find uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id, 'species', f.species_name, 'county', nullif(f.county, ''), 'groups', f.groups,
    'first', f.first_date, 'last', f.last_date, 'src', f.src, 'protected', x.hid,
    'place', case when not x.hid then f.place end, 'lat', case when not x.hid then f.lat end, 'lon', case when not x.hid then f.lon end,
    'open', public.find_chat_open(f.id),
    'observers', nullif(o.observers, 0), 'birds', o.birds, 'time', o.at,
    'like', m.l, 'going', m.g, 'seen', m.s, 'missed', m.x, 'mine', m.mine,
    'messages', (select count(*) from public.find_messages c where c.find_id = f.id and not c.hidden),
    'newTexts', n.texts, 'newPhotos', n.photos,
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
  cross join lateral (
    -- What other people wrote since this user last saw the end of the chat.
    select count(*) filter (where c.photo_path is null) texts, count(c.photo_path) photos
    from public.find_messages c
    where c.find_id = f.id and not c.hidden and c.user_id <> auth.uid() and public.find_chat_open(f.id)
      and c.id > coalesce((select r.last_id from public.find_reads r where r.find_id = f.id and r.user_id = auth.uid()), 0)) n
  where f.id = p_find
$$;