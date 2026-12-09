create table if not exists public.species_alert_state (
  species_key text primary key,
  last_t date not null,
  last_src text not null check (last_src in ('elurikkus','ebird')),
  updated_at timestamptz not null default now()
);
alter table public.species_alert_state enable row level security;
revoke all on table public.species_alert_state from anon, authenticated;

create or replace function public.species_alert_commit(p_candidates jsonb, p_max_age_days integer default 3)
returns table(species_name text, obs_date date, src text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_today date := (now() at time zone 'Europe/Tallinn')::date;
begin
  if jsonb_typeof(p_candidates) is distinct from 'array' then
    raise exception 'p_candidates must be a json array';
  end if;
  return query
  with cand as (
    select distinct on (k) k, d, s
    from (
      select normalize(btrim(c->>'species_name'), NFC) as k,
             left(c->>'t', 10)::date as d,
             c->>'src' as s
      from jsonb_array_elements(p_candidates) c
      where coalesce(btrim(c->>'species_name'), '') <> ''
        and c->>'t' ~ '^\d{4}-\d{2}-\d{2}'
        and c->>'src' in ('elurikkus','ebird')
    ) x
    order by k, d desc, s
  ),
  up as (
    insert into public.species_alert_state as st (species_key, last_t, last_src, updated_at)
    select k, d, s, now() from cand
    on conflict (species_key) do update
      set last_t = excluded.last_t, last_src = excluded.last_src, updated_at = now()
      where excluded.last_t > st.last_t
    returning st.species_key, st.last_t, st.last_src
  )
  select up.species_key, up.last_t, up.last_src from up
  where up.last_t >= v_today - p_max_age_days
    and up.last_t <= v_today + 1;
end
$function$;

revoke all on function public.species_alert_commit(jsonb, integer) from public, anon, authenticated;
grant execute on function public.species_alert_commit(jsonb, integer) to service_role;
