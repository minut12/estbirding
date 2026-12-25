-- P218i: Pesakast bird groups in the order of a field guide: 28 groups instead of 6, every species of hk_species in exactly one.
-- The levels of the old groups stay, so every claimed level stays valid.
-- 1. _pesakast_group: genus -> group, now in one place for the results and the species list.
-- 2. _pesakast_defs: the 22 new groups.
-- 3. _pesakast_data: the new groups; the county cards name protected species too (Kristian, 25 Dec 2026). The county stays the smallest place.
-- 4. get_pesakast_species(): the species of each group for "Veel nagemata", the most recorded ones first. No places, no observers.

set local lock_timeout = '5s';

create or replace function public._pesakast_group(p_genus text) returns text
language sql immutable set search_path to '' as $f$
  select g from (values
    ('hanelised', array['Cygnus', 'Branta', 'Anser', 'Aix', 'Alopochen', 'Bucephala', 'Lophodytes', 'Sibirionetta', 'Spatula', 'Tadorna', 'Clangula',
                        'Polysticta', 'Somateria', 'Melanitta', 'Mergellus', 'Mergus', 'Netta', 'Aythya', 'Mareca', 'Anas', 'Oxyura']),
    ('kanalised', array['Tetrastes', 'Lagopus', 'Tetrao', 'Lyrurus', 'Perdix', 'Coturnix', 'Phasianus']),
    ('putid', array['Tachybaptus', 'Podiceps', 'Gavia']),
    ('merelinnud', array['Stercorarius', 'Cepphus', 'Alca', 'Alle', 'Uria', 'Hydrobates', 'Ardenna', 'Puffinus', 'Fulmarus', 'Morus', 'Phalacrocorax', 'Pelecanus']),
    ('haigrud', array['Phoenicopterus', 'Ciconia', 'Plegadis', 'Platalea', 'Botaurus', 'Egretta', 'Nycticorax', 'Ardea', 'Grus', 'Antigone', 'Otis', 'Tetrax']),
    ('roov', array['Pandion', 'Elanus', 'Neophron', 'Pernis', 'Aegypius', 'Gyps', 'Circaetus', 'Clanga', 'Hieraaetus', 'Aquila', 'Haliaeetus', 'Accipiter',
                   'Astur', 'Circus', 'Milvus', 'Buteo', 'Falco', 'Caracara']),
    ('ruiklased', array['Rallus', 'Crex', 'Porzana', 'Gallinula', 'Fulica', 'Zapornia']),
    ('kahlajad', array['Burhinus', 'Recurvirostra', 'Himantopus', 'Haematopus', 'Pluvialis', 'Eudromias', 'Charadrius', 'Thinornis', 'Vanellus', 'Anarhynchus',
                       'Numenius', 'Limosa', 'Limnodromus', 'Lymnocryptes', 'Scolopax', 'Gallinago', 'Xenus', 'Actitis', 'Phalaropus', 'Tringa', 'Arenaria',
                       'Calidris', 'Glareola', 'Cursorius']),
    ('kajakad', array['Hydrocoloeus', 'Rhodostethia', 'Rissa', 'Xema', 'Pagophila', 'Chroicocephalus', 'Ichthyaetus', 'Larus']),
    ('tiirud', array['Sternula', 'Hydroprogne', 'Gelochelidon', 'Chlidonias', 'Thalasseus', 'Sterna']),
    ('tuvid', array['Syrrhaptes', 'Columba', 'Streptopelia', 'Cuculus']),
    ('kakud', array['Tyto', 'Otus', 'Aegolius', 'Athene', 'Surnia', 'Glaucidium', 'Asio', 'Bubo', 'Strix']),
    ('paasud', array['Caprimulgus', 'Tachymarptis', 'Apus', 'Riparia', 'Ptyonoprogne', 'Hirundo', 'Delichon', 'Cecropis']),
    ('jaalind', array['Alcedo', 'Upupa', 'Merops', 'Coracias']),
    ('rahnid', array['Jynx', 'Picus', 'Dryocopus', 'Picoides', 'Dendrocoptes', 'Dendrocopos', 'Dryobates']),
    ('lookesed', array['Lullula', 'Alauda', 'Galerida', 'Eremophila', 'Calandrella', 'Melanocorypha']),
    ('vastrikud', array['Motacilla', 'Anthus']),
    ('kablik', array['Troglodytes', 'Prunella', 'Cinclus', 'Sitta', 'Certhia']),
    ('karbsenaplased', array['Muscicapa', 'Erithacus', 'Luscinia', 'Calliope', 'Ficedula', 'Tarsiger', 'Phoenicurus', 'Monticola', 'Saxicola', 'Oenanthe']),
    ('rastad', array['Turdus']),
    ('roolinnud', array['Hippolais', 'Iduna', 'Acrocephalus', 'Locustella']),
    ('lehelinnud', array['Phylloscopus', 'Sylvia', 'Curruca', 'Regulus']),
    ('tihased', array['Remiz', 'Cyanistes', 'Parus', 'Periparus', 'Lophophanes', 'Poecile', 'Panurus', 'Aegithalos']),
    ('ogijad', array['Lanius']),
    ('vareslased', array['Perisoreus', 'Garrulus', 'Pica', 'Nucifraga', 'Coloeus', 'Corvus']),
    ('kuldnokad', array['Sturnus', 'Pastor', 'Oriolus', 'Bombycilla']),
    ('vindid', array['Passer', 'Fringilla', 'Coccothraustes', 'Carpodacus', 'Pinicola', 'Pyrrhula', 'Bucanetes', 'Chloris', 'Linaria', 'Acanthis', 'Loxia',
                     'Carduelis', 'Serinus', 'Spinus']),
    ('tsiitsitajad', array['Plectrophenax', 'Calcarius', 'Emberiza', 'Passerella'])
  ) v(g, genera) where p_genus = any (genera)
$f$;
revoke all on function public._pesakast_group(text) from public, anon, authenticated;

create or replace function public._pesakast_defs() returns table(ord integer, id text, yearly boolean, levels integer[])
language sql immutable set search_path to '' as $f$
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
    (12, 'hanelised', false, array[10, 20, 30, 38]),
    (13, 'kanalised', false, array[1, 2, 4, 6]),
    (14, 'putid', false, array[2, 4, 6, 8]),
    (15, 'merelinnud', false, array[1, 3, 5, 7]),
    (16, 'haigrud', false, array[1, 3, 5, 8]),
    (17, 'roov', false, array[5, 10, 15, 20]),
    (18, 'ruiklased', false, array[1, 3, 5, 6]),
    (19, 'kahlajad', false, array[5, 15, 25, 40]),
    (20, 'kajakad', false, array[2, 4, 6, 8]),
    (21, 'tiirud', false, array[2, 4, 6, 8]),
    (22, 'tuvid', false, array[1, 3, 5, 6]),
    (23, 'kakud', false, array[1, 3, 5, 8]),
    (24, 'paasud', false, array[1, 2, 4, 5]),
    (25, 'jaalind', false, array[1, 2, 3, 4]),
    (26, 'rahnid', false, array[3, 5, 7, 9]),
    (27, 'lookesed', false, array[1, 2, 3, 4]),
    (28, 'vastrikud', false, array[2, 4, 7, 9]),
    (29, 'kablik', false, array[1, 2, 4, 5]),
    (30, 'karbsenaplased', false, array[4, 7, 10, 12]),
    (31, 'rastad', false, array[3, 4, 5, 6]),
    (32, 'roolinnud', false, array[2, 4, 7, 9]),
    (33, 'lehelinnud', false, array[3, 6, 9, 12]),
    (34, 'tihased', false, array[3, 5, 7, 9]),
    (35, 'ogijad', false, array[1, 2, 3, 4]),
    (36, 'vareslased', false, array[2, 4, 6, 7]),
    (37, 'kuldnokad', false, array[1, 2, 3, 4]),
    (38, 'vindid', false, array[5, 10, 14, 18]),
    (39, 'tsiitsitajad', false, array[1, 3, 5, 7]),
    (40, 'kaitse', false, array[5, 15, 30, 45]),
    (41, 'aastaliigid', true, array[50, 100, 150, 200]),
    (42, 'aastapaevad', true, array[10, 30, 75, 150]),
    (43, 'uued', true, array[1, 5, 15, 25]),
    (44, 'mai', true, array[25, 50, 100, 150]),
    (45, 'kuud', true, array[3, 6, 9, 12]),
    (46, 'haruldused', false, array[1, 5, 15, 30]),
    (47, 'harulaastas', true, array[1, 3, 6, 10])
$f$;

do $x$
declare
  d text := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  a text := substring(d from E'           case\n             when tax\\.genus in \\(''Jynx''.*?           end as grp\n');
  r text[];
begin
  if a is null then raise exception 'P218i: the group list in _pesakast_data'; end if;
  d := replace(d, a, E'           public._pesakast_group(tax.genus) as grp\n');
  foreach r slice 1 in array array[
    array['unnest(array[''rahnid'', ''kakud'', ''roov'', ''hanelised'', ''kahlajad'', ''rastad''])', 'unnest(array[''hanelised'', ''kanalised'', ''putid'', ''merelinnud'', ''haigrud'', ''roov'', ''ruiklased'', ''kahlajad'', ''kajakad'', ''tiirud'', ''tuvid'', ''kakud'', ''paasud'', ''jaalind'', ''rahnid'', ''lookesed'', ''vastrikud'', ''kablik'', ''karbsenaplased'', ''rastad'', ''roolinnud'', ''lehelinnud'', ''tihased'', ''ogijad'', ''vareslased'', ''kuldnokad'', ''vindid'', ''tsiitsitajad''])'],
    array['least often, never a protected one.', 'least often.'],
    array[' where b.d = q.d and sp.prot is null order by sp.n', ' where b.d = q.d order by sp.n'],
    array[' order by cs.days desc, cs.n desc, sp.name) filter (where sp.prot is null))[1] as top,', ' order by cs.days desc, cs.n desc, sp.name))[1] as top,'],
    array[E'           coalesce(max(cs.days) filter (where sp.prot is not null) > coalesce(max(cs.days) filter (where sp.prot is null), 0), false) as top_hidden,\n', ''],
    array[E' filter (where cs.only_here and sp.prot is null), ''[]''::jsonb) as only_names,\n           count(*) filter (where cs.only_here and sp.prot is not null)::int as only_hidden\n', E' filter (where cs.only_here), ''[]''::jsonb) as only_names\n'],
    array['''top'', cc.top, ''topHidden'', cc.top_hidden, ''only'', cc.only_names, ''onlyHidden'', cc.only_hidden)', '''top'', cc.top, ''only'', cc.only_names)']
  ] loop
    if length(d) - length(replace(d, r[1], '')) <> length(r[1]) then raise exception 'P218i: anchor in _pesakast_data: %', r[1]; end if;
    d := replace(d, r[1], r[2]);
  end loop;
  execute d;
end $x$;

create or replace function public.get_pesakast_species() returns jsonb
language plpgsql stable security definer set search_path to '' as $f$
begin
  perform public._pesakast_me(); -- raises for everyone without Premium
  return (
    with c as (
      select lower(species_name) as et, count(*)::int as n from public.elurikkus_observations group by 1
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
    from p where n > 0 or (category = 'A' and not rare and name <> 'Suurtrapp'));
end $f$;
revoke all on function public.get_pesakast_species() from public, anon;
grant execute on function public.get_pesakast_species() to authenticated;