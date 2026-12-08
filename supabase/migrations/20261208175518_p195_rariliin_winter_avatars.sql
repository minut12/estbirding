-- P195: Rariliin Talverarid avatars. Reuse the Linnuliigid avatar (prefer 'linnuliigid:<name>', else the bare
-- legacy '<name>' row) as 'rariliin:<name>' for the 48 winter-report species. Existing rariliin rows are kept.
with w(n) as (
  select unnest(array[
    'Punakael-lagle','Mandariinpart','Luitsnokk-part','Põldvutt','Turteltuvi','Merisk','Plüü','Rüüt',
    'Liivatüll','Väikekoovitaja','Suurkoovitaja','Vöötsaba-vigle','Vihitaja','Metstilder','Punajalg-tilder','Heletilder',
    'Kivirullija','Suurrüdi','Soorüdi','Söödikänn','Räusktiir','Tutt-tiir','Koldjalg-hõbekajakas','Tõmmukajakas',
    'Valge-toonekurg','Hüüp','Sooräts','Habekakk','Roo-loorkull','Puna-harksaba','Must-harksaba','Vaenukägu',
    'Tuuletallaja','Rabapistrik','Kukkurtihane','Suitsupääsuke','Väike-lehelind','Mustpea-põõsalind','Väike-põõsalind','Lääne-pöialpoiss',
    'Must-lepalind','Lepalind','Kivitäks','Võsaraat','Jõgivästrik','Randkiur','Koldvint','Lapi tsiitsitaja'
  ])
), src as (
  select distinct on (w.n) w.n, a.file_path, a.public_url, a.credit
  from w
  join public.bird_avatar_map a on a.species_key in ('linnuliigid:' || w.n, w.n)
  order by w.n, (a.species_key = 'linnuliigid:' || w.n) desc
)
insert into public.bird_avatar_map (species_key, file_path, public_url, credit)
select 'rariliin:' || n, file_path, public_url, credit from src
on conflict (species_key) do nothing;
