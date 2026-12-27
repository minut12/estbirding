-- P226c: Ideed ja vead. Users send ideas and bug reports, vote and comment; admins set the status, answer, merge, hide and block.
-- Everyone signed in (permission board.view). The chat name and the block are the ones of the find chat (find_users).
-- All tables are closed; the app uses the functions below. Other people's user ids never leave the database.
-- Pictures and app details of a bug: only its author and admins.

set local lock_timeout = '5s';

-- 1. Tables ---------------------------------------------------------------------------------------
create table public.board_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('idea', 'bug')),
  user_id uuid references auth.users(id) on delete set null, -- the item stays without a name when the account goes
  title text not null check (char_length(title) between 3 and 100),
  body text not null default '' check (char_length(body) <= 2000),
  expected text not null default '' check (char_length(expected) <= 1000),
  topic text not null check (topic in ('kaart', 'linnuliigid', 'rariliin', 'euroopa', 'ulevaade', 'uudised', 'uritused', 'teavitused', 'pesa', 'muu')),
  -- One set for both kinds; the app has the words. not_needed = Juba olemas / Ei ole viga.
  status text not null default 'new' check (status in ('new', 'review', 'planned', 'doing', 'done', 'not_needed', 'declined')),
  answer text not null default '' check (char_length(answer) <= 2000),
  answer_by uuid references auth.users(id) on delete set null,
  answer_at timestamptz,
  admin_by uuid references auth.users(id) on delete set null, -- the last change of status or answer
  admin_at timestamptz,
  hidden text check (hidden in ('admin', 'author')), -- author = deleted by its author after someone reported it
  merged_into uuid references public.board_items(id) on delete set null,
  created_at timestamptz not null default now(),
  check (merged_into <> id)
);
create index board_items_created_idx on public.board_items (created_at desc);
create index board_items_user_idx on public.board_items (user_id, created_at desc);
create index board_items_merged_idx on public.board_items (merged_into) where merged_into is not null;
create index board_items_answer_by_idx on public.board_items (answer_by);
create index board_items_admin_by_idx on public.board_items (admin_by);

-- What the app adds to a bug report. Goes with the account.
create table public.board_bug_info (
  item_id uuid primary key references public.board_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null, page text not null, device text not null, tier text not null
);
create index board_bug_info_user_idx on public.board_bug_info (user_id);

create table public.board_photos (
  path text primary key,
  item_id uuid not null references public.board_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade
);
create index board_photos_item_idx on public.board_photos (item_id);
create index board_photos_user_idx on public.board_photos (user_id);

create table public.board_votes (
  item_id uuid not null references public.board_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id)
);
create index board_votes_user_idx on public.board_votes (user_id);

create table public.board_comments (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.board_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  hidden boolean not null default false, -- a reported comment its author deleted: admins still see it
  created_at timestamptz not null default now()
);
create index board_comments_item_idx on public.board_comments (item_id, id desc);
create index board_comments_user_idx on public.board_comments (user_id, created_at desc);

create table public.board_reports (
  id bigint generated always as identity primary key,
  item_id uuid references public.board_items(id) on delete cascade,
  comment_id bigint references public.board_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(item_id, comment_id) = 1)
);
create unique index board_reports_item_idx on public.board_reports (item_id, user_id) where item_id is not null;
create unique index board_reports_comment_idx on public.board_reports (comment_id, user_id) where comment_id is not null;
create index board_reports_user_idx on public.board_reports (user_id);

-- When a user last opened the list, and each item.
create table public.board_visits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  seen_at timestamptz not null
);
create table public.board_reads (
  item_id uuid not null references public.board_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null,
  primary key (item_id, user_id)
);
create index board_reads_user_idx on public.board_reads (user_id);

alter table public.board_items enable row level security;
alter table public.board_bug_info enable row level security;
alter table public.board_photos enable row level security;
alter table public.board_votes enable row level security;
alter table public.board_comments enable row level security;
alter table public.board_reports enable row level security;
alter table public.board_visits enable row level security;
alter table public.board_reads enable row level security;
revoke all on public.board_items, public.board_bug_info, public.board_photos, public.board_votes, public.board_comments,
  public.board_reports, public.board_visits, public.board_reads from public, anon, authenticated;

insert into public.role_permissions (role, permission_key) values
  ('user_level_1', 'board.view'), ('user_level_2', 'board.view'), ('admin', 'board.view');

-- 2. Helpers (not callable from the app) ------------------------------------------------------------
create function public.board_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.has_permission(auth.uid(), 'board.view')
    and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'disabled')
$$;
create function public.board_guard()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.board_access() then raise exception 'sign in required' using errcode = '42501'; end if;
end $$;
create function public.board_admin_guard()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.board_access() or not public.has_role(auth.uid(), 'admin') then raise exception 'admin only' using errcode = '42501'; end if;
end $$;
-- For sending, voting and commenting: a chat name and no block. One write of a user at a time, so the limits hold.
create function public.board_write_guard()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_guard();
  perform pg_advisory_xact_lock(hashtext('board_write:' || auth.uid()::text));
  if public.find_is_blocked() then raise exception 'blocked' using errcode = '42501'; end if;
  if not exists (select 1 from public.find_users u where u.user_id = auth.uid()) then raise exception 'nickname_missing' using errcode = '55000'; end if;
end $$;
-- Text of a user: NFC, no control or invisible direction characters, trimmed.
create function public.board_clean(p_text text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(translate(normalize(coalesce(p_text, ''), NFC), E'\t\r', ' '),
    '[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g'), E' \n')
$$;
create function public.board_open(p_item uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.board_items i where i.id = p_item and i.hidden is null and i.merged_into is null)
$$;

-- p_full: the whole text, the comments, and for the author and admins the pictures and app details.
create function public.board_json(p_item uuid, p_full boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', i.id, 'kind', i.kind, 'title', i.title, 'body', case when p_full then i.body else left(i.body, 200) end,
    'topic', i.topic, 'status', i.status, 'at', i.created_at, 'mine', x.mine, 'name', u.nickname, 'mergedInto', i.merged_into,
    'votes', (select count(*) from public.board_votes v where v.item_id = i.id),
    'voted', exists (select 1 from public.board_votes v where v.item_id = i.id and v.user_id = auth.uid()),
    'comments', (select count(*) from public.board_comments c where c.item_id = i.id and not c.hidden),
    'isNew', not x.mine and r.read_at is null and i.created_at > coalesce((select w.seen_at from public.board_visits w where w.user_id = auth.uid()), now() - interval '30 days'),
    -- News: another person's comment, status or answer since I last opened an item I sent or commented on.
    'news', (x.mine
        or exists (select 1 from public.board_items m where m.merged_into = i.id and m.user_id = auth.uid())
        or exists (select 1 from public.board_comments c where c.item_id = i.id and c.user_id = auth.uid()))
      and ((i.admin_by is distinct from auth.uid() and coalesce(i.admin_at > coalesce(r.read_at, '-infinity'), false))
        or exists (select 1 from public.board_comments c where c.item_id = i.id and not c.hidden and c.user_id <> auth.uid() and c.created_at > coalesce(r.read_at, '-infinity'))))
  || case when x.admin then jsonb_build_object('hidden', i.hidden, 'blocked', coalesce(u.blocked, false),
      'reports', (select count(*) from public.board_reports q where q.item_id in (select m.id from public.board_items m where m.id = i.id or m.merged_into = i.id)
        or q.comment_id in (select c.id from public.board_comments c where c.item_id = i.id))) else '{}' end
  || case when not p_full then '{}' else jsonb_build_object(
      'expected', i.expected, 'answer', nullif(i.answer, ''), 'answerAt', i.answer_at,
      'answerName', (select a.nickname from public.find_users a where a.user_id = i.answer_by),
      'reported', exists (select 1 from public.board_reports q where q.item_id = i.id and q.user_id = auth.uid()),
      'merged', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'body', m.body, 'name', mu.nickname)
          || case when x.admin then jsonb_build_object('hidden', m.hidden, 'reports', (select count(*) from public.board_reports q where q.item_id = m.id)) else '{}' end order by m.created_at)
        from public.board_items m left join public.find_users mu on mu.user_id = m.user_id where m.merged_into = i.id and (x.admin or m.hidden is null)), '[]'),
      'thread', coalesce((select jsonb_agg(jsonb_build_object(
          'id', c.id, 'name', cu.nickname, 'mine', c.user_id = auth.uid(), 'admin', public.has_role(c.user_id, 'admin'), 'body', c.body, 'at', c.created_at,
          'reported', exists (select 1 from public.board_reports q where q.comment_id = c.id and q.user_id = auth.uid()))
          || case when x.admin then jsonb_build_object('hidden', c.hidden, 'blocked', coalesce(cu.blocked, false),
            'reports', (select count(*) from public.board_reports q where q.comment_id = c.id)) else '{}' end order by c.created_at, c.id)
        from (select * from public.board_comments c0 where c0.item_id = i.id and (x.admin or not c0.hidden) order by c0.created_at desc, c0.id desc limit 300) c
        left join public.find_users cu on cu.user_id = c.user_id), '[]')) end
  || case when not (p_full and i.kind = 'bug' and (x.mine or x.admin)) then '{}' else jsonb_build_object(
      'photos', coalesce((select jsonb_agg(p.path order by p.path) from public.board_photos p where p.item_id = i.id), '[]'),
      'info', (select jsonb_build_object('version', b.version, 'page', b.page, 'device', b.device, 'tier', b.tier) from public.board_bug_info b where b.item_id = i.id)) end
  from public.board_items i
  cross join lateral (select i.user_id is not distinct from auth.uid() mine, public.has_role(auth.uid(), 'admin') admin) x
  left join public.find_users u on u.user_id = i.user_id
  left join public.board_reads r on r.item_id = i.id and r.user_id = auth.uid()
  where i.id = p_item
$$;

-- 3. Reading ----------------------------------------------------------------------------------------
-- The newest 500, ideas and bugs together, plus who I am.
create function public.board_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.board_guard();
  return jsonb_build_object(
    'nickname', (select u.nickname from public.find_users u where u.user_id = auth.uid()),
    'blocked', public.find_is_blocked(), 'admin', public.has_role(auth.uid(), 'admin'),
    'items', coalesce((select jsonb_agg(public.board_json(q.id, false) order by q.created_at desc) from (
      select i.id, i.created_at from public.board_items i
      where i.merged_into is null and (i.hidden is null or public.has_role(auth.uid(), 'admin'))
      order by i.created_at desc limit 500) q), '[]'));
end $$;

-- One item. null when it does not exist or is hidden. A merged item has mergedInto: the app opens that one.
create function public.board_get(p_item uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.board_guard();
  if not exists (select 1 from public.board_items i where i.id = p_item and (i.hidden is null or public.has_role(auth.uid(), 'admin'))) then return null; end if;
  return public.board_json(p_item, true);
end $$;

-- The number on the row in Pesa.
create function public.board_news()
returns int language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.board_guard();
  return (select count(*) from public.board_items i cross join lateral (select public.board_json(i.id, false) j) x
          where i.merged_into is null and i.hidden is null and ((x.j->>'isNew')::boolean or (x.j->>'news')::boolean));
end $$;

create function public.board_seen()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_guard();
  insert into public.board_visits (user_id, seen_at) values (auth.uid(), now()) on conflict (user_id) do update set seen_at = excluded.seen_at;
end $$;
create function public.board_read(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_guard();
  insert into public.board_reads (item_id, user_id, read_at) select i.id, auth.uid(), now() from public.board_items i where i.id = p_item and i.hidden is null
  on conflict (item_id, user_id) do update set read_at = excluded.read_at;
end $$;

-- 4. Writing ----------------------------------------------------------------------------------------
-- Same rules as find_set_nickname, which is Premium only. Keep the two alike.
create function public.board_set_nickname(p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare v text := regexp_replace(btrim(normalize(coalesce(p_name, ''), NFC)), '\s+', ' ', 'g');
begin
  perform public.board_guard();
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

-- p_info: version, page and device from the app. The tier comes from the database. The author's own vote is added.
create function public.board_add(p_kind text, p_title text, p_body text, p_expected text, p_topic text, p_info jsonb default '{}', p_photos text[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_title text := regexp_replace(public.board_clean(p_title), '\s+', ' ', 'g');
  v_body text := public.board_clean(p_body);
  v_expected text := public.board_clean(p_expected);
  v_photos text[] := coalesce((select array_agg(distinct x) from unnest(p_photos) x where x is not null), '{}');
  v_id uuid;
begin
  perform public.board_write_guard();
  if p_kind is null or p_kind not in ('idea', 'bug') or p_topic is null
     or p_topic not in ('kaart', 'linnuliigid', 'rariliin', 'euroopa', 'ulevaade', 'uudised', 'uritused', 'teavitused', 'pesa', 'muu') or char_length(v_title) not between 3 and 100
     or char_length(v_body) > 2000 or char_length(v_expected) > 1000
     or (p_kind = 'bug' and v_body = '') or (p_kind = 'idea' and (v_expected <> '' or cardinality(v_photos) > 0)) or cardinality(v_photos) > 3 then
    raise exception 'bad item' using errcode = '22023';
  end if;
  if (select count(*) from public.board_items i where i.user_id = auth.uid() and i.created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.board_items i where i.user_id = auth.uid() and i.created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_fast' using errcode = '55000';
  end if;
  if exists (select 1 from unnest(v_photos) x where exists (select 1 from public.board_photos p where p.path = x)
     or not exists (select 1 from storage.objects o where o.bucket_id = 'board-photos' and o.name = x and o.owner_id = auth.uid()::text
                    and o.created_at > now() - interval '50 minutes')) then -- the cleanup may take older unused files
    raise exception 'bad photo' using errcode = '22023';
  end if;
  insert into public.board_items (kind, user_id, title, body, expected, topic) values (p_kind, auth.uid(), v_title, v_body, v_expected, p_topic) returning id into v_id;
  if p_kind = 'bug' then
    insert into public.board_bug_info (item_id, user_id, version, page, device, tier) values (v_id, auth.uid(),
      left(public.board_clean(p_info->>'version'), 40), left(public.board_clean(p_info->>'page'), 60), left(public.board_clean(p_info->>'device'), 120),
      coalesce((select r.role::text from public.user_roles r where r.user_id = auth.uid() order by r.role = 'admin' desc, r.role::text desc limit 1), ''));
    insert into public.board_photos (path, item_id, user_id) select x, v_id, auth.uid() from unnest(v_photos) x;
  end if;
  insert into public.board_votes (item_id, user_id) values (v_id, auth.uid());
  insert into public.board_reads (item_id, user_id, read_at) values (v_id, auth.uid(), now());
  return v_id;
end $$;

-- Returns the new number of votes.
create function public.board_vote(p_item uuid, p_on boolean)
returns int language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_write_guard();
  perform 1 from public.board_items i where i.id = p_item for key share; -- waits for a merge
  if not public.board_open(p_item) then raise exception 'no item' using errcode = 'P0002'; end if;
  if coalesce(p_on, false) then
    insert into public.board_votes (item_id, user_id) values (p_item, auth.uid()) on conflict do nothing;
  else
    delete from public.board_votes v where v.item_id = p_item and v.user_id = auth.uid();
  end if;
  return (select count(*) from public.board_votes v where v.item_id = p_item);
end $$;

create function public.board_comment(p_item uuid, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_body text := public.board_clean(p_body); v_id bigint;
begin
  perform public.board_write_guard();
  perform 1 from public.board_items i where i.id = p_item for key share;
  if not public.board_open(p_item) then raise exception 'no item' using errcode = 'P0002'; end if;
  if char_length(v_body) not between 1 and 1000 then raise exception 'bad comment' using errcode = '22023'; end if;
  if (select count(*) from public.board_comments c where c.user_id = auth.uid() and c.created_at > now() - interval '1 minute') >= 6
     or (select count(*) from public.board_comments c where c.user_id = auth.uid() and c.created_at > now() - interval '1 day') >= 100 then
    raise exception 'too_fast' using errcode = '55000';
  end if;
  insert into public.board_comments (item_id, user_id, body) values (p_item, auth.uid(), v_body) returning id into v_id;
  insert into public.board_reads (item_id, user_id, read_at) values (p_item, auth.uid(), now()) on conflict (item_id, user_id) do update set read_at = excluded.read_at;
  return v_id;
end $$;

-- Reports an item, or a comment when p_comment is given. Not your own.
create function public.board_report(p_item uuid, p_comment bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_guard();
  if p_comment is null then
    insert into public.board_reports (item_id, user_id)
    select i.id, auth.uid() from public.board_items i where i.id = p_item and i.hidden is null and i.user_id is distinct from auth.uid() on conflict do nothing;
  else
    insert into public.board_reports (comment_id, user_id)
    select c.id, auth.uid() from public.board_comments c where c.id = p_comment and c.item_id = p_item and not c.hidden and c.user_id <> auth.uid() on conflict do nothing;
  end if;
end $$;

-- Own item or comment, or any for an admin. An item takes its votes and comments with it. What was reported stays visible to admins.
create function public.board_delete(p_item uuid, p_comment bigint default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_admin boolean := public.has_role(auth.uid(), 'admin');
begin
  perform public.board_guard();
  if p_comment is null and not v_admin then
    perform 1 from public.board_items i where i.id = p_item and i.user_id = auth.uid() for update; -- waits for a merge
    if not found then return false; end if;
    -- Other people's votes and comments were moved here: only an admin can remove it.
    if exists (select 1 from public.board_items m where m.merged_into = p_item) then raise exception 'has_merged' using errcode = '55000'; end if;
  end if;
  if p_comment is not null then
    if not v_admin and exists (select 1 from public.board_reports r where r.comment_id = p_comment) then
      update public.board_comments c set hidden = true where c.id = p_comment and c.item_id = p_item and c.user_id = auth.uid();
    else
      delete from public.board_comments c where c.id = p_comment and c.item_id = p_item and (v_admin or c.user_id = auth.uid());
    end if;
  elsif not v_admin and (exists (select 1 from public.board_items i where i.id = p_item and i.hidden is not null)
      or exists (select 1 from public.board_reports r where r.item_id = p_item or r.comment_id in (select c.id from public.board_comments c where c.item_id = p_item))) then
    update public.board_items i set hidden = 'author' where i.id = p_item and i.user_id = auth.uid();
  else
    delete from public.board_items i where i.id = p_item and (v_admin or i.user_id = auth.uid());
  end if;
  return found;
end $$;

-- 5. Admins -----------------------------------------------------------------------------------------
create function public.board_answer(p_item uuid, p_status text, p_answer text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_answer text := public.board_clean(p_answer);
begin
  perform public.board_admin_guard();
  -- Checked here too: the error of a table check would show the whole row.
  if p_status is null or p_status not in ('new', 'review', 'planned', 'doing', 'done', 'not_needed', 'declined') or char_length(v_answer) > 2000 then raise exception 'bad answer' using errcode = '22023'; end if;
  update public.board_items i set status = p_status, answer = v_answer, admin_by = auth.uid(), admin_at = now(),
    answer_by = case when v_answer = '' then null when v_answer <> i.answer then auth.uid() else i.answer_by end,
    answer_at = case when v_answer = '' then null when v_answer <> i.answer then now() else i.answer_at end
  where i.id = p_item and i.merged_into is null and (i.status, i.answer) is distinct from (p_status, v_answer);
  return found;
end $$;

create function public.board_hide(p_item uuid, p_hidden boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_admin_guard();
  -- What its author deleted does not come back.
  update public.board_items i set hidden = case when coalesce(p_hidden, true) then 'admin' end where i.id = p_item and i.hidden is distinct from 'author';
  return found;
end $$;

-- p_from goes into p_to with its votes and comments; one person counts once. Can't be undone.
create function public.board_merge(p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_admin_guard();
  perform 1 from public.board_items i where i.id in (p_from, p_to) order by i.id for update;
  if p_from = p_to or not public.board_open(p_from) or not public.board_open(p_to)
     or (select count(distinct i.kind) from public.board_items i where i.id in (p_from, p_to)) <> 1 then
    raise exception 'bad merge' using errcode = '22023';
  end if;
  insert into public.board_votes (item_id, user_id, created_at) select p_to, v.user_id, v.created_at from public.board_votes v where v.item_id = p_from on conflict do nothing;
  delete from public.board_votes v where v.item_id = p_from;
  update public.board_comments c set item_id = p_to where c.item_id = p_from;
  update public.board_items i set merged_into = p_to where i.id = p_from or i.merged_into = p_from;
  return true;
end $$;

-- Blocks the author of an item, or of a comment, in the find chat too. Lifted with find_unblock(nickname).
create function public.board_block(p_item uuid, p_comment bigint default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_admin_guard();
  update public.find_users u set blocked = true, updated_at = now()
   where u.user_id <> auth.uid() and u.user_id = case when p_comment is null then (select i.user_id from public.board_items i where i.id = p_item)
     else (select c.user_id from public.board_comments c where c.id = p_comment and c.item_id = p_item) end;
  return found;
end $$;

-- The reports of an item and its comments were looked at.
create function public.board_reports_clear(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.board_admin_guard();
  delete from public.board_reports r where r.item_id in (select m.id from public.board_items m where m.id = p_item or m.merged_into = p_item)
    or r.comment_id in (select c.id from public.board_comments c where c.item_id = p_item);
end $$;

-- 6. Pictures of bugs: private bucket, random names ---------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board-photos', 'board-photos', false, 1572864, array['image/jpeg', 'image/webp']);

create function public.board_photo_upload_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|webp)$' and public.board_access()
    and exists (select 1 from public.find_users u where u.user_id = auth.uid() and not u.blocked)
    and (select count(*) from storage.objects o where o.bucket_id = 'board-photos' and o.owner_id = auth.uid()::text
         and o.created_at > now() - interval '1 day') < 30
$$;
create function public.board_photo_read_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.board_access() and exists (select 1 from public.board_photos p join public.board_items i on i.id = p.item_id
    where p.path = p_name and (public.has_role(auth.uid(), 'admin') or (p.user_id = auth.uid() and i.hidden is null)))
$$;
create policy "Users can add board photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'board-photos' and public.board_photo_upload_ok(name));
create policy "Author and admins can see board photos" on storage.objects for select to authenticated
  using (bucket_id = 'board-photos' and public.board_photo_read_ok(name));

-- Called by the server: picture files that no report uses any more.
create function public.board_cleanup()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(q.name), '{}') from (
    select o.name from storage.objects o
    where o.bucket_id = 'board-photos' and o.created_at < now() - interval '1 hour'
      and not exists (select 1 from public.board_photos p where p.path = o.name)
    order by random() limit 100) q
$$;

-- 7. Who may call what --------------------------------------------------------------------------------
revoke all on function public.board_access(), public.board_guard(), public.board_admin_guard(), public.board_write_guard(), public.board_clean(text),
  public.board_open(uuid), public.board_json(uuid, boolean), public.board_list(), public.board_get(uuid), public.board_news(), public.board_seen(), public.board_read(uuid),
  public.board_set_nickname(text), public.board_add(text, text, text, text, text, jsonb, text[]), public.board_vote(uuid, boolean), public.board_comment(uuid, text),
  public.board_report(uuid, bigint), public.board_delete(uuid, bigint), public.board_answer(uuid, text, text), public.board_hide(uuid, boolean),
  public.board_merge(uuid, uuid), public.board_block(uuid, bigint), public.board_reports_clear(uuid),
  public.board_photo_upload_ok(text), public.board_photo_read_ok(text), public.board_cleanup()
  from public, anon, authenticated;
grant execute on function public.board_list(), public.board_get(uuid), public.board_news(), public.board_seen(), public.board_read(uuid),
  public.board_set_nickname(text), public.board_add(text, text, text, text, text, jsonb, text[]), public.board_vote(uuid, boolean), public.board_comment(uuid, text),
  public.board_report(uuid, bigint), public.board_delete(uuid, bigint), public.board_answer(uuid, text, text), public.board_hide(uuid, boolean),
  public.board_merge(uuid, uuid), public.board_block(uuid, bigint), public.board_reports_clear(uuid),
  public.board_photo_upload_ok(text), public.board_photo_read_ok(text) to authenticated;
grant execute on function public.board_cleanup() to service_role;
