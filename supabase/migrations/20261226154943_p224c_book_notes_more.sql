-- P224c: more notes from "Eesti linnuvaatleja teejuht" (the owner's photos of 26 Dec 2026). Facts in our own words.
-- Notes on protected species are admin_only; get_book_notes() would hide them from others in any case.

with p(name, county, lat, lon) as (values
  ('Mehikoorma', 'Tartumaa', 58.2374, 27.4751),
  ('Kabli linnujaam', 'Pärnumaa', 58.0139, 24.4494),
  ('Kodru raba', 'Järvamaa', 59.1127, 25.5927),
  ('Järvselja', 'Tartumaa', 58.2692, 27.3060),
  ('Emajõe Suursoo', 'Tartumaa', 58.3834, 27.1028),
  ('Kärevere luht', 'Tartumaa', 58.4223, 26.5130),
  ('Soitsjärv', 'Tartumaa', 58.5591, 26.6846),
  ('Oonurme metsad', 'Ida-Virumaa', 59.1203, 26.9575),
  ('Sirtsi looduskaitseala', 'Ida-Virumaa', 59.2644, 26.9042),
  ('Simisalu vaatetorn', 'Järvamaa', 59.1058, 25.5627),
  ('Lahemaa metsad', 'Lääne-Virumaa', 59.5649, 26.0997),
  ('Soomaa', 'Viljandimaa', 58.4311, 25.0320),
  ('Nigula raba', 'Pärnumaa', 58.0070, 24.7141),
  ('Nõva ja Peraküla metsad', 'Läänemaa', 59.2088, 23.6308),
  ('Pakri neem', 'Harjumaa', 59.3900, 24.0398)
), ins as (
  insert into public.book_note_places (name, county, lat, lon) select * from p returning id, name
), n(place, kind, body, species, amount, seen_on, admin_only, sort) as (values
  ('Mehikoorma', 'record', 'Veetallaja', array['Veetallaja'], 111, date '2003-05-23', false, 1),
  ('Kabli linnujaam', 'record', 'Peoleo', array['Peoleo'], 41, date '2002-05-25', false, 1),
  ('Kodru raba', 'note', 'Kevadhommikutel laulavad rabas väikekoovitajad.', array['Väikekoovitaja'], null, null, false, 1),
  ('Järvselja', 'note', 'Siin on habekakku nähtud kahel korral.', array['Habekakk'], null, null, true, 1),
  ('Emajõe Suursoo', 'note', 'Karvasjalg-kakk pesitseb siin. Parim aeg on varakevadest mai lõpuni.', array['Karvasjalg-kakk'], null, null, true, 1),
  ('Kärevere luht', 'note', 'Ainus luht Eestis, kus tohib rohunepi mängu vaatamas käia. Vaata teelt, luhale minna ei tohi.', array['Rohunepp'], null, null, true, 1),
  ('Soitsjärv', 'note', 'Väikehuik pesitseb siin ilmselt igal aastal.', array['Väikehuik'], null, null, true, 1),
  ('Oonurme metsad', 'note', 'Siinsetes metsades on nähtud habekakku.', array['Habekakk'], null, null, true, 1),
  ('Sirtsi looduskaitseala', 'note', 'Siin elab karvasjalg-kakk ja nähtud on ka habekakku. Kakke kuula veebruarist aprillini.', array['Karvasjalg-kakk', 'Habekakk'], null, null, true, 1),
  ('Simisalu vaatetorn', 'note', 'Hea õnne korral näeb tornist must-toonekurge.', array['Must-toonekurg'], null, null, true, 1),
  ('Lahemaa metsad', 'note', 'Siin elavad kassikakk ja habekakk.', array['Kassikakk', 'Habekakk'], null, null, true, 1),
  ('Soomaa', 'note', 'Siin elab karvasjalg-kakk. Kakke kuula veebruarist aprillini.', array['Karvasjalg-kakk'], null, null, true, 1),
  ('Nigula raba', 'note', 'Öösel võib kuulda karvasjalg-kakku.', array['Karvasjalg-kakk'], null, null, true, 1),
  ('Nõva ja Peraküla metsad', 'note', 'Märtsis ja aprillis võib öösel kuulda karvasjalg-kakku.', array['Karvasjalg-kakk'], null, null, true, 1),
  ('Pakri neem', 'note', 'Krüüsli ainus püsiv pesitsuskoht Eestis. Mõnel aastal on pangal pesitsenud kuni 20 paari.', array['Krüüsel'], null, null, true, 1)
)
insert into public.book_notes (place_id, kind, body, species, amount, seen_on, admin_only, sort)
select ins.id, n.kind, n.body, n.species, n.amount, n.seen_on, n.admin_only, n.sort from n join ins on ins.name = n.place;
