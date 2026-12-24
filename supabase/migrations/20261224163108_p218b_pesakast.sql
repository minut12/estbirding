-- P218b: Pesakast (achievements), Premium only.
-- The server reads the observer name from the signed-in user's own profile; the app never sends a name.
-- Values come from the user's Elurikkus history (elurikkus_observer_obs). Claimed levels are kept per user and observer.
-- Names only, never a place: the smallest area returned is the county.

set local lock_timeout = '5s';

-- 1. Permission -----------------------------------------------------------------------------------
insert into public.role_permissions (role, permission_key)
select r, 'pesakast.view' from unnest(array['user_level_2', 'admin']::public.app_role[]) r
where not exists (select 1 from public.role_permissions p where p.role = r and p.permission_key = 'pesakast.view');

-- 2. Claimed levels -------------------------------------------------------------------------------
-- period 0 = career, otherwise the year. One row per level.
create table public.achievement_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  observer text not null,
  achievement text not null,
  period smallint not null,
  level smallint not null check (level between 1 and 4),
  claimed_at timestamptz not null default now(),
  primary key (user_id, observer, achievement, period, level)
);
alter table public.achievement_claims enable row level security;
revoke all on public.achievement_claims from public, anon, authenticated;

-- 3. The 25 achievements: the only place where the levels are written -------------------------------
create function public._pesakast_defs()
returns table(ord int, id text, yearly boolean, levels int[])
language sql immutable set search_path = '' as $$
  values
    (1, 'liigid', false, array[50, 100, 200, 300]),
    (2, 'vaatlused', false, array[100, 500, 1000, 2500]),
    (3, 'paevad', false, array[25, 100, 250, 500]),
    (4, 'yhelpaeval', false, array[10, 25, 50, 100]),
    (5, 'maakonnas', false, array[50, 100, 150, 200]),
    (6, 'ringreis', false, array[3, 7, 11, 15]),
    (7, 'aastad', false, array[2, 4, 7, 10]),
    (8, 'talv', false, array[10, 25, 50, 75]),
    (9, 'saared', false, array[10, 25, 75, 150]),
    (10, 'parv', false, array[50, 250, 1000, 5000]),
    (11, 'lemmik', false, array[5, 15, 30, 100]),
    (12, 'rahnid', false, array[3, 5, 7, 9]),
    (13, 'kakud', false, array[1, 3, 5, 8]),
    (14, 'roov', false, array[5, 10, 15, 20]),
    (15, 'hanelised', false, array[10, 20, 30, 38]),
    (16, 'kahlajad', false, array[5, 15, 25, 40]),
    (17, 'rastad', false, array[3, 4, 5, 6]),
    (18, 'kaitse', false, array[5, 15, 30, 45]),
    (19, 'aastaliigid', true, array[50, 100, 150, 200]),
    (20, 'aastapaevad', true, array[10, 30, 75, 150]),
    (21, 'uued', true, array[1, 5, 15, 25]),
    (22, 'mai', true, array[25, 50, 100, 150]),
    (23, 'kuud', true, array[3, 6, 9, 12]),
    (24, 'haruldused', false, array[1, 5, 15, 30]),
    (25, 'harulaastas', true, array[1, 3, 6, 10])
$$;

-- 4. Everything counted from one observer's saved history ------------------------------------------
create function public._pesakast_data(p_observer text)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with f as (
    -- A complete fetch lists every record, so older rows were deleted in Elurikkus and no longer count.
    select x.requested_at,
           x.completed_at is not null and x.total <= 5000
           and x.total = (select count(*) from public.elurikkus_observer_obs o
                          where o.observer = p_observer and o.fetched_at >= x.requested_at) as complete
    from public.elurikkus_observer_fetch x where x.observer = p_observer
  ), rec as materialized (
    select o.taxon_name as sci, lower(btrim(coalesce(o.common_name_est, ''))) as et, o.observed_at as d,
           extract(year from o.observed_at)::int as y, extract(month from o.observed_at)::int as m,
           public.alert_county(o.county) as county, o.individual_count as cnt
    from public.elurikkus_observer_obs o left join f on true
    where o.observer = p_observer
      and o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
      and not (coalesce(f.complete, false) and o.fetched_at < f.requested_at)
  ), tax as materialized (
    -- One row per name used in the records. The Estonian name decides, then the scientific name;
    -- subspecies become their species, "vares" and "hallvares" are one species, group names give no species.
    select t.sci, t.et, coalesce(h1.species_sci, h2.species_sci, r.name_et) as sp,
           coalesce(hs.et_name, r.name_et, h1.species_sci, h2.species_sci) as name,
           split_part(coalesce(h1.species_sci, h2.species_sci, ''), ' ', 1) as genus,
           coalesce(r.name_et, rs.name_et) as rarity, coalesce(ps.name_et, p.name_et) as prot,
           coalesce(h1.species_sci, h2.species_sci, r.name_et) is not null
             or exists (select 1 from public.hk_species g where split_part(g.species_sci, ' ', 1) = split_part(t.sci, ' ', 1)) as bird
    from (select distinct sci, et from rec) t
    left join lateral (select h.species_sci from public.hk_species h
                       where t.et <> '' and lower(h.et_name) = t.et and h.species_sci !~ 'sp\.$'
                         and t.sci !~ '( x |×|/| sp\.)' and t.sci like '% %'
                       order by h.is_subspecies limit 1) h1 on true
    left join lateral (select h.species_sci from public.hk_species h
                       where h.species_sci = split_part(t.sci, ' ', 1) || ' ' || split_part(t.sci, ' ', 2)
                         and h.species_sci !~ 'sp\.$' and t.sci !~ '( x |×|/| sp\.)'
                       limit 1) h2 on h1.species_sci is null
    left join lateral (select h.et_name from public.hk_species h
                       where h.species_sci = coalesce(h1.species_sci, h2.species_sci) and not h.is_subspecies limit 1) hs on true
    left join public.rarity_species r on lower(r.name_et) = t.et and t.et <> ''
    left join public.rarity_species rs on lower(rs.name_et) = lower(hs.et_name)
    left join public.protected_species p on lower(p.name_et) = t.et and t.et <> ''
    left join public.protected_species ps on lower(ps.name_et) = lower(hs.et_name)
  ), b as materialized (
    select rec.d, rec.y, rec.m, rec.county, rec.cnt, tax.sp, tax.name, tax.rarity, tax.prot,
           case
             when tax.genus in ('Jynx', 'Picus', 'Dryocopus', 'Picoides', 'Dendrocoptes', 'Dendrocopos', 'Dryobates') then 'rahnid'
             when tax.genus in ('Tyto', 'Otus', 'Aegolius', 'Athene', 'Surnia', 'Glaucidium', 'Asio', 'Bubo', 'Strix') then 'kakud'
             when tax.genus in ('Pandion', 'Elanus', 'Neophron', 'Pernis', 'Aegypius', 'Gyps', 'Circaetus', 'Clanga', 'Hieraaetus',
                                'Aquila', 'Haliaeetus', 'Accipiter', 'Astur', 'Circus', 'Milvus', 'Buteo', 'Falco') then 'roov'
             when tax.genus in ('Cygnus', 'Branta', 'Anser', 'Aix', 'Alopochen', 'Bucephala', 'Lophodytes', 'Sibirionetta', 'Spatula',
                                'Tadorna', 'Clangula', 'Polysticta', 'Somateria', 'Melanitta', 'Mergellus', 'Mergus', 'Netta',
                                'Aythya', 'Mareca', 'Anas', 'Oxyura') then 'hanelised'
             when tax.genus in ('Burhinus', 'Recurvirostra', 'Himantopus', 'Haematopus', 'Pluvialis', 'Eudromias', 'Charadrius',
                                'Thinornis', 'Vanellus', 'Anarhynchus', 'Numenius', 'Limosa', 'Limnodromus', 'Lymnocryptes',
                                'Scolopax', 'Gallinago', 'Xenus', 'Actitis', 'Phalaropus', 'Tringa', 'Arenaria', 'Calidris',
                                'Glareola', 'Cursorius') then 'kahlajad'
             when tax.genus = 'Turdus' then 'rastad'
           end as grp
    from rec join tax on tax.sci is not distinct from rec.sci and tax.et = rec.et
    where tax.bird
  ), sp as (
    select sp, min(name) as name, min(grp) as grp, min(prot) as prot, min(d) as first_d, min(y) as first_y, count(*)::int as n
    from b where sp is not null group by sp
  ), rar as (
    select rarity as name, min(d) as first_d from b where rarity is not null group by rarity
  ), prot as (
    select prot as name, min(d) as first_d from b where prot is not null group by prot
  ), ct as (
    select 0 as period, county, count(distinct sp)::int as n from b where county is not null and sp is not null group by county
    union all
    select y, county, count(distinct sp)::int from b where county is not null and sp is not null group by y, county
  ), best_day as (
    select d, count(distinct sp)::int as n from b where sp is not null group by d order by 2 desc, 1 limit 1
  ), flock as (
    select name, cnt as n from b where cnt is not null and sp is not null order by cnt desc, d limit 1
  ), fav as (
    select name, n from sp order by n desc, name limit 1
  ), streak as (
    select max(n)::int as n from (select count(*) as n from (select y, y - row_number() over (order by y) as k from (select distinct y from b) a) c group by k) s
  ), yr as (
    select y, count(distinct sp)::int as liigid, count(distinct d)::int as paevad, count(distinct m)::int as kuud,
           count(distinct sp) filter (where m = 5)::int as mai, count(distinct rarity)::int as haru
    from b group by y
  ), vals as (
    select 'liigid' as id, 0 as period, (select count(*) from sp)::int as v
    union all select 'vaatlused', 0, (select count(*) from b)::int
    union all select 'paevad', 0, (select count(distinct d) from b)::int
    union all select 'yhelpaeval', 0, coalesce((select n from best_day), 0)
    union all select 'maakonnas', 0, coalesce((select max(n) from ct where period = 0), 0)
    union all select 'ringreis', 0, (select count(*) from ct where period = 0)::int
    union all select 'aastad', 0, coalesce((select n from streak), 0)
    union all select 'talv', 0, (select count(distinct sp) from b where m in (12, 1, 2))::int
    union all select 'saared', 0, (select count(distinct sp) from b where county in ('Saare maakond', 'Hiiu maakond'))::int
    union all select 'parv', 0, coalesce((select n from flock), 0)
    union all select 'lemmik', 0, coalesce((select n from fav), 0)
    union all select g, 0, (select count(*) from sp where sp.grp = g)::int from unnest(array['rahnid', 'kakud', 'roov', 'hanelised', 'kahlajad', 'rastad']) g
    union all select 'kaitse', 0, (select count(*) from prot)::int
    union all select 'haruldused', 0, (select count(*) from rar)::int
    union all select 'aastaliigid', y, liigid from yr
    union all select 'aastapaevad', y, paevad from yr
    union all select 'kuud', y, kuud from yr
    union all select 'mai', y, mai from yr
    union all select 'harulaastas', y, haru from yr
    union all select 'uued', yr.y, (select count(*) from sp where sp.first_y = yr.y)::int from yr
  )
  select jsonb_build_object(
    'values', (select jsonb_agg(jsonb_build_object('id', id, 'period', period, 'value', v)) from vals),
    'seen', coalesce((select jsonb_object_agg(g, names) from (
        select grp as g, jsonb_agg(name order by first_d, name) as names from sp where grp is not null group by grp
        union all select 'kaitse', jsonb_agg(name order by first_d, name) from prot having count(*) > 0) s), '{}'::jsonb),
    'rarities', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'date', first_d) order by first_d desc, name) from rar), '[]'::jsonb),
    'counties', coalesce((select jsonb_agg(jsonb_build_object('period', period, 'county', county, 'species', n) order by period, n desc, county) from ct), '[]'::jsonb),
    'notes', jsonb_build_object(
        'bestDay', (select d from best_day),
        'topCounty', (select county from ct where period = 0 order by n desc, county limit 1),
        'flock', (select name from flock),
        'favourite', (select name from fav))
  )
$$;

-- partial: the last fetch missed a page, or the observer has more than 5000 records.
create function public._pesakast_fetch(p_observer text)
returns table(done boolean, partial boolean)
language sql stable security definer set search_path = '' as $$
  select x.completed_at is not null,
         x.completed_at is not null and (x.total is null or x.total > 5000
           or x.total - n.c >= least(450, coalesce(nullif(x.total % 500, 0), 500)))
  from public.elurikkus_observer_fetch x
  cross join lateral (select count(*) as c from public.elurikkus_observer_obs o
                      where o.observer = x.observer and o.fetched_at >= x.requested_at) n
  where x.observer = p_observer
$$;

-- 5. Who is asking: returns the observer key, or null without a name. Raises for everyone without Premium. ----
create function public._pesakast_me()
returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_name text; v_status text;
begin
  if auth.uid() is null or not public.has_permission(auth.uid(), 'pesakast.view') then
    raise exception 'premium required' using errcode = '42501';
  end if;
  select p.elurikkus_observer, p.status into v_name, v_status from public.profiles p where p.id = auth.uid();
  if v_status = 'disabled' then raise exception 'account disabled' using errcode = '42501'; end if;
  return nullif(btrim(coalesce(v_name, '')), '');
end $$;

-- 6. The page ---------------------------------------------------------------------------------------
-- state: no_name | invalid_name | loading | busy | failed | ok. Saved results come along in every state that has them.
-- While loading, the app asks again every few seconds: each call also takes in the pages that have arrived.
create function public.get_my_pesakast()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := public._pesakast_me();
  v_key text := lower(v_name);
  v_state text;
  v_rows int := 0;
  f public.elurikkus_observer_fetch%rowtype;
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_out jsonb;
begin
  v_out := jsonb_build_object('year', v_year, 'claimFrom', 2026,
    'defs', (select jsonb_agg(jsonb_build_object('id', d.id, 'yearly', d.yearly, 'levels', to_jsonb(d.levels)) order by d.ord) from public._pesakast_defs() d));
  if v_name is null then return v_out || '{"state":"no_name"}'::jsonb; end if;

  -- Starts the fetch, refreshes it after 6 h and takes in finished pages. The empty species finds no record.
  select x.state into v_state from public.get_observer_latest_obs_v2('', null, v_name) x limit 1;
  if v_state = 'invalid' then return v_out || '{"state":"invalid_name"}'::jsonb; end if;

  select * into f from public.elurikkus_observer_fetch where observer = v_key;
  select count(*) into v_rows from public.elurikkus_observer_obs where observer = v_key;
  v_state := case when f.observer is null then 'busy' when f.completed_at is null then 'loading'
                  when f.total is null then 'failed' else 'ok' end;

  return v_out || public._pesakast_data(v_key) || jsonb_build_object(
    'state', v_state, 'records', v_rows, 'updatedAt', f.completed_at,
    'partial', coalesce((select q.partial from public._pesakast_fetch(v_key) q), false),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                         order by c.period, c.achievement, c.level)
                        from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb));
end $$;

-- 7. Claiming ---------------------------------------------------------------------------------------
-- Without arguments: everything that is waiting. With arguments: one achievement up to the level the user saw.
-- Only levels the server itself counts are saved. Yearly ones can be claimed from 2026 on.
-- Not while the history is loading; "uued" needs the whole history, because missing old records make old species look new.
create function public.claim_pesakast(p_id text default null, p_period int default null, p_level int default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := lower(public._pesakast_me());
  v_year int := extract(year from now() at time zone 'Europe/Tallinn')::int;
  v_done boolean;
  v_partial boolean;
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if num_nonnulls(p_id, p_period, p_level) not in (0, 3) then
    raise exception 'give id, period and level, or nothing' using errcode = '22023';
  end if;
  select q.done, q.partial into v_done, v_partial from public._pesakast_fetch(v_key) q;
  if v_done is not true then raise exception 'history loading' using errcode = 'PT409'; end if;
  insert into public.achievement_claims (user_id, observer, achievement, period, level)
  select auth.uid(), v_key, d.id, v.period, l.n
  from jsonb_to_recordset(public._pesakast_data(v_key) -> 'values') as v(id text, period int, value int)
  join public._pesakast_defs() d on d.id = v.id
  cross join lateral unnest(d.levels) with ordinality as l(need, n)
  where l.need <= v.value
    and (v.period = 0 or v.period between 2026 and v_year)
    and (d.id <> 'uued' or not v_partial)
    and (p_id is null or (d.id = p_id and v.period = p_period and l.n <= p_level))
  on conflict do nothing;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.achievement, 'period', c.period, 'level', c.level, 'at', c.claimed_at)
                                    order by c.period, c.achievement, c.level)
                   from public.achievement_claims c where c.user_id = auth.uid() and c.observer = v_key), '[]'::jsonb);
end $$;

revoke all on function public._pesakast_defs() from public, anon, authenticated;
revoke all on function public._pesakast_data(text) from public, anon, authenticated;
revoke all on function public._pesakast_fetch(text) from public, anon, authenticated;
revoke all on function public._pesakast_me() from public, anon, authenticated;
revoke all on function public.get_my_pesakast() from public, anon;
revoke all on function public.claim_pesakast(text, int, int) from public, anon;
grant execute on function public.get_my_pesakast() to authenticated;
grant execute on function public.claim_pesakast(text, int, int) to authenticated;