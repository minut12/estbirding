-- P222a3: finish did not release the run: Supabase API sessions load safeupdate, which refuses an
-- UPDATE without a WHERE clause. Only that WHERE is added.
create or replace function public.ebird_lists_save(p_kind text, p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_day date; v_codes text[]; v_out jsonb := '{}'::jsonb;
begin
  if p_kind = 'day' then
    v_day := (p->>'day')::date;
    delete from public.ebird_observer_lists l using public.ebird_observers o
    where l.observer = o.observer and o.active and l.day = v_day and not coalesce((p->>'capped')::boolean, false)
      and not exists (select 1 from jsonb_array_elements(p->'lists') x where x->>'subId' = l.sub_id);
    insert into public.ebird_observer_lists as l (observer, sub_id, day, num_species)
    select distinct on (o.observer, x->>'subId') o.observer, x->>'subId', v_day, (x->>'n')::int
    from jsonb_array_elements(p->'lists') x
    join public.ebird_observers o on o.observer = public._ebird_key(x->>'name') and o.active
    where x->>'subId' ~ '^S\d{4,12}$'
    on conflict (observer, sub_id) do update set day = excluded.day, num_species = excluded.num_species,
      stale = l.stale or l.num_species is distinct from excluded.num_species
        or coalesce(l.fetched_at < now() - interval '30 days', false);
    insert into public.ebird_day_scans as s (day, scanned_at, attempted_at, capped)
    values (v_day, (p->>'startedAt')::timestamptz, now(), coalesce((p->>'capped')::boolean, false))
    on conflict (day) do update set scanned_at = excluded.scanned_at, attempted_at = excluded.attempted_at,
      capped = excluded.capped, fails = 0, retry_at = null, last_error = null;
    select jsonb_build_object('lists', coalesce(jsonb_agg(distinct l.sub_id), '[]'::jsonb)) into v_out
    from public.ebird_observer_lists l where l.day = v_day and (l.codes is null or l.stale)
      and coalesce(l.retry_at, '-infinity') <= now();
  elsif p_kind = 'checklist' then
    v_codes := array(select distinct jsonb_array_elements_text(p->'codes'));
    update public.ebird_observer_lists set codes = v_codes, fetched_at = now(), stale = false, fails = 0, retry_at = null
    where sub_id = p->>'subId';
    select jsonb_build_object('codes', coalesce(jsonb_agg(c), '[]'::jsonb)) into v_out
    from unnest(v_codes) c where not exists (select 1 from public.ebird_taxa t where t.code = c);
  elsif p_kind = 'taxa' then
    insert into public.ebird_taxa (code, species_code, sci_name, names)
    select x->>'code', nullif(x->>'speciesCode', ''), nullif(x->>'sciName', ''),
           array(select jsonb_array_elements_text(coalesce(x->'names', '[]'::jsonb)))
    from jsonb_array_elements(p->'taxa') x where coalesce(x->>'code', '') <> ''
    on conflict (code) do update set species_code = excluded.species_code, sci_name = excluded.sci_name,
      names = excluded.names, updated_at = now();
  elsif p_kind = 'fail' and p ? 'subId' then
    update public.ebird_observer_lists set fails = fails + 1, retry_at = now() + least(fails + 1, 24) * interval '1 hour'
    where sub_id = p->>'subId';
  elsif p_kind = 'fail' then
    insert into public.ebird_day_scans as s (day, attempted_at, fails, retry_at, last_error)
    values ((p->>'day')::date, now(), 1, now() + interval '1 hour', left(p->>'error', 300))
    on conflict (day) do update set attempted_at = now(), fails = s.fails + 1,
      retry_at = now() + least(s.fails + 1, 24) * interval '1 hour', last_error = excluded.last_error;
  elsif p_kind = 'finish' then
    update public.ebird_scan_state set lease_until = null, last_error = left(p->>'error', 300),
      blocked_until = case when (p->>'blockedMinutes')::int > 0 then now() + (p->>'blockedMinutes')::int * interval '1 minute' end
    where id;
  else
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  return v_out;
end $function$;
