-- P224d: day records at Pitkana nina, Kihnu, from "Eesti linnuvaatleja teejuht". Six of the 15 for everyone with Linnukohad,
-- the rest for admins only, so that the book's whole table is not republished to users.

with ins as (
  insert into public.book_note_places (name, county, lat, lon) values ('Kihnu, Pitkänä nina', 'Pärnumaa', 58.0972, 23.9717) returning id
)
insert into public.book_notes (place_id, kind, body, species, amount, seen_on, admin_only, sort)
select ins.id, 'record', n.body, array[n.species], n.amount, n.seen_on, n.admin_only, n.sort from ins cross join (values
  ('Metsvint', 'Metsvint', 331745, date '1960-09-23', false, 1),
  ('Haned, liik määramata', 'Haned', 76000, date '2012-10-22', false, 2),
  ('Kaelustuvi', 'Kaelustuvi', 15100, date '2012-10-07', false, 3),
  ('Sookurg', 'Sookurg', 9615, date '2012-10-06', false, 4),
  ('Vöötsaba-vigle', 'Vöötsaba-vigle', 1270, date '2012-05-31', false, 5),
  ('Raudkull', 'Raudkull', 954, date '2012-10-02', false, 6),
  ('Metsvint', 'Metsvint', 191470, date '2013-09-19', true, 7),
  ('Kaelustuvi', 'Kaelustuvi', 13680, date '2012-10-06', true, 8),
  ('Suitsupääsuke', 'Suitsupääsuke', 5470, date '2013-09-05', true, 9),
  ('Metskiur', 'Metskiur', 3210, date '2013-09-02', true, 10),
  ('Urvalind', 'Urvalind', 2985, date '2013-10-31', true, 11),
  ('Hallvares', 'Hallvares', 2620, date '2013-10-16', true, 12),
  ('Hänilane', 'Hänilane', 1934, date '2013-08-19', true, 13),
  ('Suur-kirjurähn', 'Suur-kirjurähn', 394, date '2013-08-20', true, 14),
  ('Hiireviu', 'Hiireviu', 224, date '2012-10-22', true, 15)
) n(body, species, amount, seen_on, admin_only, sort);
