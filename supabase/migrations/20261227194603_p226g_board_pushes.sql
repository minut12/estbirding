-- P226g: Ideed ja vead, phone pushes. Admins: a new idea or bug. The author (and the authors of merged items): status, answer, comment.
-- Never the person who did it. The rows wait in board_pushes; the Edge Function board-push takes them and writes the texts.
-- Also: the same item can't be sent twice, an admin can't be blocked, and new reports aren't cleared unseen.

set local lock_timeout = '5s';

create table public.board_pushes (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.board_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, -- who gets it
  kind text not null check (kind in ('new', 'status', 'answer', 'comment')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index board_pushes_item_idx on public.board_pushes (item_id, user_id);
create index board_pushes_user_idx on public.board_pushes (user_id);
create index board_pushes_due_idx on public.board_pushes (id) where sent_at is null;
alter table public.board_pushes enable row level security;
revoke all on public.board_pushes from public, anon, authenticated;

-- Only people with a phone or browser that takes pushes. Comments: one push an hour, unless the item was opened in between.
create function public.board_notify(p_item uuid, p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.board_pushes (item_id, user_id, kind)
  select p_item, t.user_id, p_kind from (
    select r.user_id from public.user_roles r where p_kind = 'new' and r.role = 'admin'
    union
    select i.user_id from public.board_items i where p_kind <> 'new' and (i.id = p_item or i.merged_into = p_item)
  ) t
  where t.user_id <> auth.uid() and public.has_permission(t.user_id, 'board.view')
    and exists (select 1 from public.board_items i where i.id = p_item and i.hidden is null)
    and exists (select 1 from public.push_subscriptions s where s.user_id = t.user_id)
    and not exists (select 1 from public.profiles p where p.id = t.user_id and p.status = 'disabled')
    and not (p_kind = 'comment' and exists (select 1 from public.board_pushes b where b.item_id = p_item and b.user_id = t.user_id and b.kind = 'comment'
      and b.created_at >= greatest(now() - interval '1 hour', (select d.read_at from public.board_reads d where d.item_id = p_item and d.user_id = t.user_id))));
  if found then perform public.m7_call_ef('board-push', '{}'); end if; -- goes out when this transaction is saved
exception when others then
  raise warning 'board_notify: %', sqlerrm; -- a push must never stop the idea, comment or answer itself
end $$;

-- For the Edge Function: what is due, one entry per device, marked as sent. A lost push is better than two.
-- One value and not rows: the API cuts long lists of rows.
create function public.board_push_take()
returns jsonb language sql volatile security definer set search_path = '' as $$
  with old as (delete from public.board_pushes b where b.created_at < now() - interval '7 days'),
  due as (update public.board_pushes b set sent_at = now() where b.sent_at is null and b.created_at >= now() - interval '7 days' returning b.id, b.item_id, b.user_id, b.kind, b.created_at)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'key_p256dh', s.key_p256dh, 'key_auth', s.key_auth,
    'push_kind', d.kind, 'item_id', i.id, 'item_kind', i.kind, 'title', i.title, 'status', i.status) order by d.id), '[]')
  from due d join public.board_items i on i.id = d.item_id and i.hidden is null and i.merged_into is null
    join public.push_subscriptions s on s.user_id = d.user_id
  where d.created_at > now() - interval '1 hour'
$$;

drop function public.board_add(text, text, text, text, text, jsonb, text[]);
-- p_info: version, page and device from the app. The tier comes from the database. The author's own vote is added.
create function public.board_add(p_kind text, p_title text, p_body text, p_expected text, p_topic text, p_info jsonb default '{}', p_photos text[] default '{}', p_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_title text := regexp_replace(public.board_clean(p_title), '\s+', ' ', 'g');
  v_body text := public.board_clean(p_body);
  v_expected text := public.board_clean(p_expected);
  v_photos text[] := coalesce((select array_agg(distinct x) from unnest(p_photos) x where x is not null), '{}');
  v_id uuid;
begin
  perform public.board_write_guard();
  -- The app sends the same id again when it got no answer: the item is already here.
  if p_id is not null then
    select i.id into v_id from public.board_items i where i.id = p_id and i.user_id = auth.uid();
    if found then return v_id; end if;
  end if;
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
  if exists (select 1 from public.board_items i where i.id = p_id) then raise exception 'bad item' using errcode = '22023'; end if;
  insert into public.board_items (id, kind, user_id, title, body, expected, topic) values (coalesce(p_id, gen_random_uuid()), p_kind, auth.uid(), v_title, v_body, v_expected, p_topic) returning id into v_id;
  if p_kind = 'bug' then
    insert into public.board_bug_info (item_id, user_id, version, page, device, tier) values (v_id, auth.uid(),
      left(public.board_clean(p_info->>'version'), 40), left(public.board_clean(p_info->>'page'), 60), left(public.board_clean(p_info->>'device'), 120),
      coalesce((select r.role::text from public.user_roles r where r.user_id = auth.uid() order by r.role = 'admin' desc, r.role::text desc limit 1), ''));
    insert into public.board_photos (path, item_id, user_id) select x, v_id, auth.uid() from unnest(v_photos) x;
  end if;
  insert into public.board_votes (item_id, user_id) values (v_id, auth.uid());
  insert into public.board_reads (item_id, user_id, read_at) values (v_id, auth.uid(), now());
  perform public.board_notify(v_id, 'new');
  return v_id;
end $$;

create or replace function public.board_comment(p_item uuid, p_body text)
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
  perform public.board_notify(p_item, 'comment');
  return v_id;
end $$;

create or replace function public.board_answer(p_item uuid, p_status text, p_answer text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_answer text := public.board_clean(p_answer); v_old record;
begin
  perform public.board_admin_guard();
  -- Checked here too: the error of a table check would show the whole row.
  if p_status is null or p_status not in ('new', 'review', 'planned', 'doing', 'done', 'not_needed', 'declined') or char_length(v_answer) > 2000 then raise exception 'bad answer' using errcode = '22023'; end if;
  select i.status, i.answer into v_old from public.board_items i where i.id = p_item for update;
  update public.board_items i set status = p_status, answer = v_answer, admin_by = auth.uid(), admin_at = now(),
    answer_by = case when v_answer = '' then null when v_answer <> i.answer then auth.uid() else i.answer_by end,
    answer_at = case when v_answer = '' then null when v_answer <> i.answer then now() else i.answer_at end
  where i.id = p_item and i.merged_into is null and (i.status, i.answer) is distinct from (p_status, v_answer);
  if not found then return false; end if;
  -- Correcting an answer that is already there sends no push.
  if v_answer <> '' and v_old.answer = '' then perform public.board_notify(p_item, 'answer');
  elsif p_status <> v_old.status then perform public.board_notify(p_item, 'status');
  end if;
  return true;
end $$;

-- Blocks the author of an item, or of a comment, in the find chat too. Lifted with find_unblock(nickname).
create or replace function public.board_block(p_item uuid, p_comment bigint default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform public.board_admin_guard();
  if p_comment is null then select i.user_id into v_user from public.board_items i where i.id = p_item;
  else select c.user_id into v_user from public.board_comments c where c.id = p_comment and c.item_id = p_item;
  end if;
  if public.has_role(v_user, 'admin') then raise exception 'is admin' using errcode = '22023'; end if;
  update public.find_users u set blocked = true, updated_at = now() where u.user_id = v_user;
  return found;
end $$;

drop function public.board_reports_clear(uuid);
-- The reports of an item and its comments were looked at. p_count: how many the admin saw; false when there are others by now.
create function public.board_reports_clear(p_item uuid, p_count int default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ids bigint[];
begin
  perform public.board_admin_guard();
  select coalesce(array_agg(r.id), '{}') into v_ids from public.board_reports r
   where r.item_id in (select m.id from public.board_items m where m.id = p_item or m.merged_into = p_item)
      or r.comment_id in (select c.id from public.board_comments c where c.item_id = p_item);
  if cardinality(v_ids) <> p_count then return false; end if;
  delete from public.board_reports r where r.id = any(v_ids);
  return true;
end $$;

revoke all on function public.board_notify(uuid, text), public.board_push_take(), public.board_add(text, text, text, text, text, jsonb, text[], uuid),
  public.board_reports_clear(uuid, int) from public, anon, authenticated;
grant execute on function public.board_add(text, text, text, text, text, jsonb, text[], uuid), public.board_reports_clear(uuid, int) to authenticated;
grant execute on function public.board_push_take() to service_role;
