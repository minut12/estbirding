-- P231: Pesakast counts as Estonian species only birds of the categories A-C of the Estonian list (as estbirding.ee does),
-- two more levels for career and yearly achievements and one more for most bird groups, and a saved story for long histories.
-- The minute job must not run with half of this.
select pg_advisory_xact_lock(230230);
alter table public.pesakast_cache add column story jsonb;
alter table public.achievement_claims drop constraint achievement_claims_level_check;
alter table public.achievement_claims add constraint achievement_claims_level_check check (level between 1 and 6);

CREATE OR REPLACE FUNCTION public._pesakast_defs()
 RETURNS TABLE(ord integer, id text, yearly boolean, levels integer[])
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  values
    (1, 'liigid', false, array[50, 100, 200, 300, 330, 350]),
    (2, 'vaatlused', false, array[100, 500, 1000, 2500, 25000, 100000]),
    (3, 'paevad', false, array[25, 100, 250, 500, 1500, 4000]),
    (4, 'yhelpaeval', false, array[10, 25, 50, 100, 120, 150]),
    (5, 'maakonnas', false, array[50, 100, 150, 200, 240, 280]),
    (6, 'ringreis', false, array[3, 7, 11, 15]),
    (7, 'aastad', false, array[2, 4, 7, 10, 20, 35]),
    (8, 'talv', false, array[10, 25, 50, 75, 130, 200]),
    (9, 'saared', false, array[10, 25, 75, 150, 220, 280]),
    (10, 'parv', false, array[50, 250, 1000, 5000, 50000, 250000]),
    (11, 'lemmik', false, array[5, 15, 30, 100, 500, 2500]),
    (12, 'hanelised', false, array[10, 20, 30, 38, 42]),
    (13, 'kanalised', false, array[1, 2, 4, 6]),
    (14, 'putid', false, array[2, 4, 6, 8, 9]),
    (15, 'merelinnud', false, array[1, 3, 5, 7, 10]),
    (16, 'haigrud', false, array[1, 3, 5, 8, 12]),
    (17, 'roov', false, array[5, 10, 15, 20, 26]),
    (18, 'ruiklased', false, array[1, 3, 5, 6]),
    (19, 'kahlajad', false, array[5, 15, 25, 40, 47]),
    (20, 'kajakad', false, array[2, 4, 6, 8, 11]),
    (21, 'tiirud', false, array[2, 4, 6, 8]),
    (22, 'tuvid', false, array[1, 3, 5, 6, 7]),
    (23, 'kakud', false, array[1, 3, 5, 8, 10]),
    (24, 'paasud', false, array[1, 2, 4, 5, 6]),
    (25, 'jaalind', false, array[1, 2, 3, 4]),
    (26, 'rahnid', false, array[3, 5, 7, 9]),
    (27, 'lookesed', false, array[1, 2, 3, 4, 6]),
    (28, 'vastrikud', false, array[2, 4, 7, 9, 12]),
    (29, 'kablik', false, array[1, 2, 4, 5, 7]),
    (30, 'karbsenaplased', false, array[4, 7, 10, 12, 16]),
    (31, 'rastad', false, array[3, 4, 5, 6, 7]),
    (32, 'roolinnud', false, array[2, 4, 7, 9, 12]),
    (33, 'lehelinnud', false, array[3, 6, 9, 12, 15]),
    (34, 'tihased', false, array[3, 5, 7, 9]),
    (35, 'ogijad', false, array[1, 2, 3, 4, 5]),
    (36, 'vareslased', false, array[2, 4, 6, 7]),
    (37, 'kuldnokad', false, array[1, 2, 3, 4]),
    (38, 'vindid', false, array[5, 10, 14, 18]),
    (39, 'tsiitsitajad', false, array[1, 3, 5, 7, 9]),
    (40, 'kaitse', false, array[5, 15, 30, 45, 48]),
    (41, 'aastaliigid', true, array[50, 100, 150, 200, 230, 260]),
    (42, 'aastapaevad', true, array[10, 30, 75, 150, 225, 300]),
    (43, 'uued', true, array[1, 5, 15, 25]),
    (44, 'mai', true, array[25, 50, 100, 150, 180, 210]),
    (45, 'kuud', true, array[3, 6, 9, 12]),
    (46, 'haruldused', false, array[1, 5, 15, 30, 75, 125]),
    (47, 'harulaastas', true, array[1, 5, 15, 25, 35, 50]),
    (48, 'isendid', false, array[1000, 10000, 50000, 200000, 2000000, 10000000]),
    (49, 'isendipaev', false, array[100, 500, 2500, 10000, 100000, 500000]),
    (50, 'aastaisendid', true, array[500, 2500, 10000, 50000, 250000, 1000000])
$function$;

CREATE OR REPLACE FUNCTION public._pesakast_records(p_observer text)
 RETURNS TABLE(d date, y integer, m integer, county text, cnt integer, sp text, name text, rarity text, prot text, grp text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with rec as materialized (
    select o.taxon_name as sci, lower(btrim(coalesce(o.common_name_est, ''))) as et, o.observed_at as d,
           extract(year from o.observed_at)::int as y, extract(month from o.observed_at)::int as m,
           o.county as raw, o.individual_count as cnt
    from public._observer_rows(p_observer) o
    where o.observed_at <= (now() at time zone 'Europe/Tallinn')::date
  ), ct as materialized (
    -- One row per spelling of a county, because looking it up for every record is slow.
    select c.raw, public.alert_county(c.raw) as county from (select distinct raw from rec) c
  ), tax as materialized (
    -- One row per name used in the records. The Estonian name decides, then the scientific name;
    -- subspecies become their species, "vares" and "hallvares" are one species, group names give no species.
    -- A species only of the categories A-C: escapes (D, E) and names of a genus stay records and rarities, but are no species.
    select t.sci, t.et, case when hs.category ~ '^[ABC]' then coalesce(h1.species_sci, h2.species_sci) end as sp,
           coalesce(hs.et_name, r.name_et, h1.species_sci, h2.species_sci) as name,
           public._pesakast_group(split_part(coalesce(h1.species_sci, h2.species_sci, ''), ' ', 1)) as grp,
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
    left join lateral (select h.et_name, h.category from public.hk_species h
                       where h.species_sci = coalesce(h1.species_sci, h2.species_sci) and not h.is_subspecies limit 1) hs on true
    left join public.rarity_species r on lower(r.name_et) = t.et and t.et <> ''
    left join public.rarity_species rs on lower(rs.name_et) = lower(hs.et_name)
    left join public.protected_species p on lower(p.name_et) = t.et and t.et <> ''
    left join public.protected_species ps on lower(ps.name_et) = lower(hs.et_name)
  )
    select rec.d, rec.y, rec.m, ct.county, rec.cnt, tax.sp, tax.name, tax.rarity, tax.prot, tax.grp
    from rec join tax on coalesce(tax.sci, '') = coalesce(rec.sci, '') and tax.et = rec.et
    left join ct on ct.raw = rec.raw
    where tax.bird
$function$;

CREATE OR REPLACE FUNCTION public.get_pesakast_species()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._pesakast_me(); -- raises for everyone without Premium
  return (
    with c as (
      select lower(species_name) as et, count(*)::int as n from public.elurikkus_observations where individual_count is distinct from 0 group by 1
    ), s as (
      select h.species_sci as sci, sum(c.n)::int as n
      from (select distinct species_sci, lower(et_name) as et from public.hk_species where et_name is not null and species_sci !~ 'sp\.$') h
      left join c on c.et = h.et group by h.species_sci
    ), p as (
      select h.et_name as name, public._pesakast_group(split_part(s.sci, ' ', 1)) as grp, s.n,
             exists (select 1 from public.protected_species x where lower(x.name_et) = lower(h.et_name)) as prot,
             exists (select 1 from public.rarity_species x where lower(x.name_et) = lower(h.et_name)) as rare,
             h.category
      from s cross join lateral (select h.et_name, h.category from public.hk_species h
                                 where h.species_sci = s.sci and not h.is_subspecies and h.et_name is not null limit 1) h
    )
    -- Never recorded here means left out, but a few common birds are only missing from this table: they get a middle place.
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'group', grp, 'protected', prot) order by coalesce(n, 1000) desc, name), '[]'::jsonb)
    from p where category ~ '^[ABC]' and (n > 0 or (category = 'A' and not rare and name <> 'Suurtrapp')));
end $function$;

CREATE OR REPLACE FUNCTION public.get_pesakast_county(p_county text, p_period integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
  v_county text := public.alert_county(p_county);
  v_base text := left(v_county, -length(' maakond'));
begin
  if v_key is null then raise exception 'no observer name' using errcode = '22023'; end if;
  if v_county is null or p_period is null then raise exception 'unknown county or period' using errcode = '22023'; end if;
  return (
    with c as (
      -- Every spelling that alert_county reads as this county; a change there belongs here too. The list lets the index work.
      select lower(o.species_name) as et, count(*) as n from public.elurikkus_observations o
      where o.individual_count is distinct from 0 and o.county = any (array[v_base, v_county, v_base || 'maa', v_base || ' County', v_county || '/' || v_base || ' County', v_base || ' County/' || v_county])
      group by 1
    ), s as (
      select h.species_sci as sci, sum(c.n) as n
      from (select distinct species_sci, lower(et_name) as et from public.hk_species where et_name is not null and species_sci !~ 'sp\.$') h
      join c on c.et = h.et group by h.species_sci
    )
    -- A record without a county may be from here, so its species is not called missing.
    select coalesce(jsonb_agg(x.et_name order by s.n desc, x.et_name), '[]'::jsonb)
    from s cross join lateral (select h.et_name from public.hk_species h
                               where h.species_sci = s.sci and not h.is_subspecies and h.et_name is not null and h.category ~ '^[ABC]' limit 1) x
    where s.sci not in (select r.sp from public._pesakast_records(v_key) r
                        where r.sp is not null and (r.county = v_county or r.county is null) and (p_period = 0 or r.y = p_period)));
end $function$;

-- The story of a long history is counted by the background job, together with the rest.
alter function public.get_pesakast_story() rename to _pesakast_story;
create function public.get_pesakast_story() returns jsonb
language plpgsql stable security definer set search_path to ''
as $function$
declare v_key text := lower(public._pesakast_me()); -- raises for everyone without Premium
begin
  return coalesce((select c.story from public.pesakast_cache c
                   where c.user_id = auth.uid() and c.names = (select string_agg(k, '|') from public._observer_keys(v_key) k)
                     and (select sum(f.total) from public.elurikkus_observer_fetch f where f.observer in (select public._observer_keys(v_key))) > 20000),
                  public._pesakast_story());
end $function$;
revoke all on function public._pesakast_story(), public.get_pesakast_story() from public, anon, authenticated;
grant execute on function public.get_pesakast_story() to authenticated;

CREATE OR REPLACE FUNCTION public.observer_history_tick()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_who text; u record; v_names text; v_stamp timestamptz; v_began timestamptz := clock_timestamp(); v_story jsonb;
begin
  if not pg_try_advisory_xact_lock(230230) then return; end if;
  for v_who in select f.observer from public.elurikkus_observer_fetch f where f.completed_at is null order by f.requested_at loop
    exit when clock_timestamp() > v_began + interval '35 seconds';
    begin
      perform public._observer_advance(v_who, true);
    exception when others then
      -- An answer that cannot be taken in must not stop the others, nor come back every minute.
      raise warning 'observer history %: %', v_who, sqlerrm;
      update public.elurikkus_observer_steps set rid = null, tries = tries + 1 where observer = v_who and rid is not null;
      update public.elurikkus_observer_fetch set rid = null, completed_at = now() where observer = v_who and rid is not null;
    end;
  end loop;
  for u in
    select p.id, lower(btrim(p.elurikkus_observer)) as key from public.profiles p
    where exists (select 1 from public.elurikkus_observer_fetch f where f.wanted and f.total > 5000 and f.completed_at is not null
                  and f.observer in (lower(btrim(p.elurikkus_observer)), lower(btrim(p.elurikkus_observer_alias))))
  loop
    exit when clock_timestamp() > v_began + interval '35 seconds';
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u.id)::text, true);
    select string_agg(k, '|') into v_names from public._observer_keys(u.key) k;
    select max(f.completed_at) into v_stamp from public.elurikkus_observer_fetch f
    where f.observer in (select public._observer_keys(u.key))
    having sum(f.total) > 20000 and bool_and(f.completed_at is not null);
    if v_stamp is not null and not exists (select 1 from public.pesakast_cache c where c.user_id = u.id and c.names = v_names and c.stamp >= v_stamp) then
      begin
        v_story := null;
        begin
          v_story := public._pesakast_story();
        exception when others then raise warning 'pesakast story %: %', u.id, sqlerrm; -- also for a user without Premium
        end;
        insert into public.pesakast_cache (user_id, names, stamp, data, story) values (u.id, v_names, v_stamp, public._pesakast_data(u.key), v_story)
        on conflict (user_id) do update set names = excluded.names, stamp = excluded.stamp, data = excluded.data, story = excluded.story;
      exception when others then raise warning 'pesakast cache %: %', u.id, sqlerrm;
      end;
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $function$;

-- Saved answers still count the old way, and a level claimed from them would stay; the job makes new ones within a minute.
delete from public.pesakast_cache;