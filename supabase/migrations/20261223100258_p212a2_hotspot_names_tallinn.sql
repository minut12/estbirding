-- P212a2: "Kesklinna" is a district name in the genitive. Three cells are central Tallinn; the fourth is Aegna island (same district).
insert into public.hotspot_names (gi, gj, name) values
  (1188,494,'Tallinna kesklinn'),(1188,495,'Tallinna kesklinn'),(1188,496,'Tallinna kesklinn'),(1191,495,'Aegna')
on conflict (gi, gj) do update set name = excluded.name;