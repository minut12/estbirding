-- P219e: who tapped "Meeldib", "Olen teel", "Nagin" or "Ei leidnud" on a find, by chat name and only while its chat is open.
-- Protected species and closed finds keep the numbers only. Other people's user ids never leave the database.
create function public.find_marks_get(p_find uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.find_guard();
  if not public.find_chat_open(p_find) then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', q.kind, 'name', q.nickname, 'mine', q.user_id = auth.uid(), 'at', q.created_at)
                                    order by q.created_at desc, q.nickname)
    from (select k.kind, k.user_id, k.created_at, u.nickname
          from public.find_marks k join public.find_users u on u.user_id = k.user_id and not u.blocked
          where k.find_id = p_find and (k.kind <> 'going' or k.created_at > now() - interval '3 hours')
          order by k.created_at desc limit 500) q), '[]');
end $$;
revoke all on function public.find_marks_get(uuid) from public, anon, authenticated;
grant execute on function public.find_marks_get(uuid) to authenticated;

-- A mark on an open find shows the name, so the name has to exist first. The rest is as in P219.
create or replace function public.find_mark(p_find uuid, p_kind text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.find_guard();
  if public.find_is_blocked() then raise exception 'blocked' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('like', 'going', 'seen', 'missed') then raise exception 'bad kind' using errcode = '22023'; end if;
  if not exists (select 1 from public.rarity_finds f where f.id = p_find) then raise exception 'no find' using errcode = 'P0002'; end if;
  if not coalesce(p_on, false) then
    delete from public.find_marks k where k.find_id = p_find and k.user_id = auth.uid() and k.kind = p_kind;
  else
    if public.find_chat_open(p_find) then
      if not exists (select 1 from public.find_users u where u.user_id = auth.uid()) then raise exception 'nickname_missing' using errcode = '55000'; end if;
    elsif p_kind <> 'like' then
      raise exception 'chat_closed' using errcode = '55000';
    end if;
    -- Seen and not found exclude each other; having seen it or not ends "on my way".
    if p_kind in ('seen', 'missed') then
      delete from public.find_marks k where k.find_id = p_find and k.user_id = auth.uid() and k.kind in ('going', 'seen', 'missed');
    end if;
    insert into public.find_marks (find_id, user_id, kind) values (p_find, auth.uid(), p_kind)
    on conflict (find_id, user_id, kind) do update set created_at = now();
  end if;
  return public.find_json(p_find);
end $$;