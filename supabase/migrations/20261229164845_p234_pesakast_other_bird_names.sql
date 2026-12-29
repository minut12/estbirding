-- P234: Elurikkus and the committee say Rabahani and Lepalind, the maps Taiga-rabahani and Aed-lepalind.
-- Pesakast now finds the saved records under the other name too.
update public.hk_species set et_alt_name = 'taiga-rabahani' where species_sci = 'Anser fabalis' and et_alt_name is null;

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
      from (select distinct k.species_sci, lower(x.et) as et from public.hk_species k cross join lateral (values (k.et_name), (k.et_alt_name)) x(et) where x.et is not null and k.species_sci !~ 'sp\.$') h
      join c on c.et = h.et group by h.species_sci
    )
    -- A record without a county may be from here, so its species is not called missing.
    select coalesce(jsonb_agg(x.et_name order by s.n desc, x.et_name), '[]'::jsonb)
    from s cross join lateral (select h.et_name from public.hk_species h
                               where h.species_sci = s.sci and not h.is_subspecies and h.et_name is not null and h.category ~ '^[ABC]' limit 1) x
    where s.sci not in (select r.sp from public._pesakast_records(v_key) r
                        where r.sp is not null and (r.county = v_county or r.county is null) and (p_period = 0 or r.y = p_period)));
end $function$;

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
      from (select distinct k.species_sci, lower(x.et) as et from public.hk_species k cross join lateral (values (k.et_name), (k.et_alt_name)) x(et) where x.et is not null and k.species_sci !~ 'sp\.$') h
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