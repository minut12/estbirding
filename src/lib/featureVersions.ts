// src/lib/featureVersions.ts
// Per-feature versions and changelog. Versions are DERIVED from the change list:
// the first change is 1.0.0; each later 'major' / 'minor' / 'patch' bumps that part.
// To bump a feature: append ONE change (oldest -> newest order) with today's date
// (Europe/Tallinn), the P-number as ref, the kind and a short Estonian text.
// Keep this file ASCII: write Estonian letters as \u escapes (\u00e4 = a-umlaut,
// \u00f5 = o-tilde, \u00f6 = o-umlaut, \u00fc = u-umlaut, \u00c4 \u00d5 \u00d6 \u00dc).
// featureVersions.test.ts enforces order, kinds and ASCII.

export type FeatureArea = 'kaart' | 'ulevaade' | 'uudised' | 'uritused' | 'seaded' | 'rakendus';
export type FeatureId =
  | 'linnuliigid'
  | 'euroopa'
  | 'rariliin'
  | 'ebird-ee'
  | 'tuulekaart'
  | 'kevadranne'
  | 'toenaosus'
  | 'toenaosus-ruudud'
  | 'randeajad'
  | 'oodatavad-randajad'
  | 'ennustus'
  | 'trektellen'
  | 'linnukohad'
  | 'juhend'
  | 'ulevaade'
  | 'ulevaade-eesti'
  | 'ulevaade-euroopa'
  | 'ulevaade-saabujad'
  | 'ulevaade-toenaosus'
  | 'ulevaade-naabermaad'
  | 'harulduste-leiud'
  | 'uudised'
  | 'uudised-tolge'
  | 'uritused'
  | 'uritused-lisamine'
  | 'seaded'
  | 'seaded-kasutajad'
  | 'seaded-liigid'
  | 'seaded-uudiste-allikad'
  | 'seaded-diagnostika'
  | 'navigeerimine'
  | 'pesa'
  | 'ideed-vead'
  | 'teavitused'
  | 'offline';
export type ChangeKind = 'major' | 'minor' | 'patch';

export type FeatureChange = {
  readonly date: string;
  readonly ref: string;
  readonly kind: ChangeKind;
  readonly text: string;
};

export type Feature = {
  readonly id: FeatureId;
  readonly area: FeatureArea;
  readonly name: string;
  /** Oldest first. */
  readonly changes: readonly FeatureChange[];
};

export type VersionedChange = FeatureChange & { readonly version: string };

export const FEATURE_AREAS: readonly { readonly id: FeatureArea; readonly name: string }[] = [
  { id: 'kaart', name: 'Kaart' },
  { id: 'ulevaade', name: '\u00dclevaade' },
  { id: 'uudised', name: 'Uudised' },
  { id: 'uritused', name: '\u00dcritused' },
  { id: 'seaded', name: 'Seaded' },
  { id: 'rakendus', name: 'Rakendus' },
];

export const FEATURES: readonly Feature[] = [
  {
    id: 'linnuliigid',
    area: 'kaart',
    name: 'Linnuliigid (EE)',
    changes: [
      { date: '2026-02-19', ref: 'ee15a21', kind: 'major', text: 'Linnuliigid kaart rakenduses: 7 p\u00e4eva filter ja liigiavatarid' },
      { date: '2026-02-20', ref: 'c6750ef', kind: 'minor', text: 'Serveri hetkt\u00f5mmis ja kaardi automaatne v\u00e4rskendus' },
      { date: '2026-03-04', ref: '873d4a5', kind: 'minor', text: 'Elurikkuse v\u00e4rsked vaatlused koos koordinaatidega' },
      { date: '2026-03-08', ref: '30d59e7', kind: 'minor', text: 'Kasutajap\u00f5hised filtrid ja liikide valik' },
      { date: '2026-09-18', ref: 'P37a', kind: 'major', text: 'Uus k\u00fclgriba: kompaktsed read, Filtrid ja mobiili t\u00e4isekraaniloend' },
      { date: '2026-09-18', ref: 'P38a', kind: 'minor', text: 'Elurikkuse andmekaart laiendatud reas' },
      { date: '2026-09-21', ref: 'P55', kind: 'patch', text: 'Elurikkuse silt n\u00e4itab kohalikku uuendusaega' },
      { date: '2026-09-21', ref: 'P56', kind: 'patch', text: 'Topeltliik J\u00f5gitilder eemaldatud (= Vihitaja)' },
      { date: '2026-09-22', ref: 'P58c', kind: 'minor', text: 'Liigipinnid ja vaatluskaart v2' },
      { date: '2026-09-22', ref: 'P58b', kind: 'minor', text: 'Vaatluse kellaaeg kaardil ja h\u00fcpikaknas' },
      { date: '2026-09-22', ref: 'P59', kind: 'patch', text: 'Puhtam asukoht ja vaatlusaeg, kaardi read kahel real' },
      { date: '2026-09-22', ref: 'P60b', kind: 'minor', text: 'Kompaktsed kaardid Elurikkuse, eBirdi ja GBIF-i vaatlustele ning harulduse sildid' },
      { date: '2026-09-22', ref: 'P61', kind: 'minor', text: 'Allikakaardid liigikaardi \u00fclesehitusega' },
      { date: '2026-09-22', ref: 'P63', kind: 'patch', text: 'Kaardid sulguvad kaugemale suumides' },
      { date: '2026-09-22', ref: 'P68', kind: 'patch', text: 'Markerite kattumine ja kaardi vilkumine parandatud' },
      { date: '2026-09-23', ref: 'P71', kind: 'minor', text: 'Filtrid: l\u00fcliti \u201ePeida n\u00e4htud liigid\u201c' },
      { date: '2026-09-24', ref: 'P80b', kind: 'minor', text: 'Elurikkuse kaardil m\u00e4rkus ja fotod' },
      { date: '2026-09-25', ref: 'P82', kind: 'minor', text: 'Meediariba sildiga \u201eFotoga vaatlus\u201c' },
      { date: '2026-09-25', ref: 'P83', kind: 'patch', text: 'Telefonis v\u00e4iksemad kaardid, mis ei j\u00e4\u00e4 valiku ega doki alla' },
      { date: '2026-09-30', ref: 'P87a+b', kind: 'patch', text: 'T\u00e4psed koordinaadid ei kao hetkt\u00f5mmise uuendamisel' },
      { date: '2026-09-30', ref: 'P88c+d', kind: 'minor', text: 'Elurikkuse andmed tuuakse andmebaasi kaudu (pg_net)' },
      { date: '2026-09-30', ref: 'P89c', kind: 'minor', text: 'Elurikkuse uute vaatluste kontroll iga 30 minuti j\u00e4rel' },
      { date: '2026-09-30', ref: 'P91a', kind: 'patch', text: 'Vanem hetkt\u00f5mmis ei kirjuta uuemat vaatlust \u00fcle' },
      { date: '2026-10-07', ref: 'P96', kind: 'patch', text: 'Elurikkuse t\u00e4isuuendus neli korda p\u00e4evas' },
      { date: '2026-10-07', ref: 'P97c4b', kind: 'minor', text: 'Foto autori rida kaartidel' },
      { date: '2026-10-07', ref: 'P100', kind: 'patch', text: 'V\u00e4ikeste markerite nihutus ainult sama koha markeritele' },
      { date: '2026-10-08', ref: 'P103', kind: 'patch', text: 'Filtrid n\u00e4itab Elurikkuse serveri p\u00e4ringu aega' },
      { date: '2026-10-09', ref: 'P111', kind: 'minor', text: 'eBirdi kinnitamata vaatlused kaardil m\u00e4rkega \u201ekinnitamata\u201c' },
      { date: '2026-10-09', ref: 'P111b', kind: 'patch', text: 'Liik on loendis ka siis, kui v\u00e4rske vaatlus on ainult eBirdis' },
      { date: '2026-10-10', ref: 'P115', kind: 'patch', text: 'Aegunud eBirdi n\u00f5el kaob kaardilt j\u00e4rgmisel v\u00e4rskendusel' },
      { date: '2026-10-10', ref: 'P120', kind: 'minor', text: 'Vaatluskaardil i-nupp: liigi tunnused eBirdist eesti keeles' },
      { date: '2026-10-11', ref: 'P121', kind: 'minor', text: 'Haruldusel Eesti vaatluse number, liigiinfos linnuh\u00e4\u00e4led (xeno-canto)' },
      { date: '2026-10-11', ref: 'P122', kind: 'patch', text: 'Liigiinfos ka liigi teine eestikeelne nimi (nt keltsalind)' },
      { date: '2026-10-11', ref: 'P123', kind: 'patch', text: 'Liiginimi parandatud: \u00e4lver\u00fcdi (oli alver\u00fcdi)' },
      { date: '2026-10-12', ref: 'P124', kind: 'minor', text: 'Liigiinfo nupp ka k\u00fclgriba avatud liigireal' },
      { date: '2026-10-12', ref: 'P125', kind: 'patch', text: 'Liigiinfo nupp ka liikidele, mille eBirdi kood oli vaid vaikimisi loendis' },
      { date: '2026-10-12', ref: 'P126', kind: 'patch', text: 'Harulduse vaatlused ka enne 2023. aastat (Elurikkuse ajalugu teadusliku nime j\u00e4rgi)' },
      { date: '2026-10-12', ref: 'P127', kind: 'minor', text: 'Liigiinfos PUC-jaama viimane salvestus (BirdWeather)' },
      { date: '2026-10-12', ref: 'P129', kind: 'patch', text: 'Elurikkuse vaatlus l\u00e4heb \u00f5ige liigi alla (nt nunn-kivit\u00e4ks ei l\u00e4he kivit\u00e4ksi alla)' },
      { date: '2026-10-12', ref: 'P128', kind: 'minor', text: 'Liigiinfos sinu viimane Elurikkuse vaatlus; "1 vaatlus" \u00f5iges vormis' },
      { date: '2026-10-12', ref: 'P130', kind: 'patch', text: 'Liigiinfo j\u00e4rjekord: taksonoomia, haruldus, sinu viimane vaatlus' },
      { date: '2026-10-12', ref: 'P131', kind: 'minor', text: 'Sinu viimane vaatlus k\u00f5igil liikidel (kogu Elurikkuse ajalugu)' },
      { date: '2026-10-12', ref: 'P131b', kind: 'patch', text: 'Sinu viimane vaatlus: ainult t\u00e4pne vaatleja nimi ja liigi eestikeelne nimi' },
      { date: '2026-10-15', ref: 'P133', kind: 'patch', text: 'PUC-salvestus m\u00e4ngib tuvastusest kuni l\u00f5puni' },
      { date: '2026-10-15', ref: 'P135', kind: 'patch', text: 'Liigiinfo telefonis kompaktsem' },
      { date: '2026-10-15', ref: 'P136', kind: 'minor', text: 'Liigiinfos vaatlused n\u00e4dalate kaupa (histogramm)' },
      { date: '2026-10-15', ref: 'P137', kind: 'minor', text: 'Haruldustel naabermaade viimased vaatlused ja t\u00f5en\u00e4osus Eestis' },
      { date: '2026-10-15', ref: 'P136b', kind: 'patch', text: 'Liigiinfo histogrammil t\u00e4nase p\u00e4eva joon' },
      { date: '2026-10-15', ref: 'P140', kind: 'minor', text: 'Harulduses ka dateerimata vaatlused ja "vaatlusi pole" rida; sama ladina nimega liigid koos' },
      { date: '2026-10-15', ref: 'P141', kind: 'patch', text: 'Elurikkuses eestikeelse nimeta liikide vaatlused leitakse ladina nime j\u00e4rgi' },
      { date: '2026-10-15', ref: 'P142', kind: 'minor', text: 'Peidetud asukohaga SR/MR liigid kaardil valla v\u00f5i maakonna keskpunktis' },
      { date: '2026-10-15', ref: 'P143', kind: 'patch', text: 'Kaart ei sega enam kahe vaatluse andmeid; sama ladina nimega liigi uusim vaatlus kehtib m\u00f5lemale nimele' },
      { date: '2026-10-15', ref: 'P144', kind: 'patch', text: 'PUC-salvestus m\u00e4ngib algusest; kirjas, mis sekunditel lind k\u00f5lab' },
      { date: '2026-10-15', ref: 'P145', kind: 'patch', text: 'Liigiinfo telefonis ei j\u00e4\u00e4 enam vahelehtede ja men\u00fc\u00fc alla' },
      { date: '2026-10-15', ref: 'P146', kind: 'patch', text: 'Naabermaade vaatlused viimase 14 p\u00e4eva kohta (oli 30)' },
      { date: '2026-10-16', ref: 'P149', kind: 'patch', text: 'Otsing filtreerib kaardi markerid kohe, ka otsingu t\u00fchjendamisel' },
      { date: '2026-10-16', ref: 'P150', kind: 'patch', text: '\u00dclevaade uueneb kord p\u00e4evas kell 18' },
      { date: '2026-10-19', ref: 'P153', kind: 'minor', text: 'K\u00f5ik liigid: k\u00f5igi liikide pildiruudustik, n\u00e4htud liigid hallid' },
      { date: '2026-10-24', ref: 'P159', kind: 'minor', text: 'K\u00f5ik liigid: filter SR + MR' },
      { date: '2026-10-26', ref: 'P163', kind: 'minor', text: 'Elurikkuse kaardil fotod ja viimased vaatlused' },
      { date: '2026-10-26', ref: 'P163b', kind: 'patch', text: 'Fotod ja viimased vaatlused j\u00e4\u00e4vad kaardile ka p\u00e4rast v\u00e4rskendust' },
      { date: '2026-10-26', ref: 'P166', kind: 'patch', text: 'Foto avaneb kaardil suurelt, mitte uues aknas' },
      { date: '2026-10-26', ref: 'P167', kind: 'patch', text: '\u00dcks foto on sama suur kui mitme foto reas' },
      { date: '2026-10-28', ref: 'P170a', kind: 'minor', text: 'Liigiinfo: linnuharulduste komisjoni (HK) leiud, p\u00e4ritolu ja kuude graafik' },
      { date: '2026-10-28', ref: 'P170b', kind: 'patch', text: 'Liigiinfo: harulduskomisjoni andmed eraldi vahelehel' },
      { date: '2026-10-28', ref: 'P170c', kind: 'minor', text: 'Liigiinfo: kategooriate selgitus ja vanemate HK aruannete tekstid' },
      { date: '2026-10-28', ref: 'P172a', kind: 'patch', text: 'K\u00f5ik liigid: sama ladinakeelse nimega liik on \u00fcks kord' },
      { date: '2026-10-28', ref: 'P172b', kind: 'patch', text: 'Liigiinfo: naabermaade vaatlustes ka Euroopa kaardi andmed' },
      { date: '2026-10-28', ref: 'P174', kind: 'patch', text: 'Liigiinfo: HK andmed eestikeelse nime j\u00e4rgi, kiibil HK k\u00e4sitlusala' },
      { date: '2026-10-30', ref: 'P179', kind: 'patch', text: 'Liigiinfo: haruldus, naabermaade vaatlused ja n\u00e4dalagraafik laaditakse kohe' },
      { date: '2026-11-13', ref: 'P182b', kind: 'patch', text: '\u00dchtsed v\u00e4rvid, tekst v\u00e4hemalt 12 px' },
      { date: '2026-11-21', ref: 'P185', kind: 'minor', text: 'Pinnid n\u00e4itavad vaatluse v\u00e4rskust: t\u00e4nased ja eilsed r\u00f5ngaga, vanemad tuhmimad; v\u00e4rskemad pinnid on pealmised' },
      { date: '2026-11-21', ref: 'P185b', kind: 'patch', text: 'Elurikkuse viimase 7 p\u00e4eva vaatluspunktid n\u00e4itavad samuti v\u00e4rskust' },
      { date: '2026-11-23', ref: 'P186b', kind: 'patch', text: 'Vanemad pinnid tuhmuvad ainult 7 p\u00e4eva filtriga' },
      { date: '2026-12-06', ref: 'P194', kind: 'patch', text: 'Liigiinfo: n\u00e4dalagraafiku selgituses "roheline = praegune n\u00e4dal" ainult siis, kui sel n\u00e4dalal on vaatlusi' },
      { date: '2026-12-15', ref: 'P201', kind: 'patch', text: 'L\u00fcliti \u201ePeida n\u00e4htud liigid\u201c kehtib n\u00fc\u00fcd ka kaardi pinnidele' },
      { date: '2026-12-15', ref: 'P202', kind: 'patch', text: 'Elurikkuse 7 p\u00e4eva vaatluste arv ei ole enam 50 juures piiratud' },
      { date: '2026-12-15', ref: 'P204a', kind: 'minor', text: 'Aasta linnu vaatlused on kaardil kuldse kuma ja sildiga.' },
      { date: '2026-12-16', ref: 'P204a2', kind: 'minor', text: 'Aasta lind on liikide nimekirjas esimene ja K\u00f5ik liigid vaates kuldne, liigikaardil on EO\u00dc uudised.' },
      { date: '2026-12-24', ref: 'P209c', kind: 'patch', text: 'Administraator n\u00e4eb kaitsealuste liikide t\u00e4pset asukohta' },
      { date: '2026-12-24', ref: 'P216b', kind: 'minor', text: 'Telefoni tagasinupp sulgeb liigiinfo, k\u00f5igi liikide akna ja suure foto' },
      { date: '2026-12-24', ref: 'P209c2', kind: 'minor', text: 'Administraator n\u00e4eb peidetud asukohaga liike valla v\u00f5i maakonna keskpunktis' },
      { date: '2026-12-24', ref: 'P216c', kind: 'minor', text: 'Telefoni tagasinupp sulgeb ka liikide nimekirja' },
      { date: '2026-12-24', ref: 'P216d', kind: 'minor', text: 'Telefoni tagasinupp sulgeb kaardil avatud liigikaardi' },
      { date: '2026-12-25', ref: 'P221', kind: 'minor', text: 'Sinu Elurikkuse vaatlused m\u00e4rgivad liigid kaardil ise n\u00e4htuks, kui see on seadetes sisse l\u00fclitatud (Premium).' },
      { date: '2026-12-28', ref: 'P228', kind: 'minor', text: 'Liigiinfo ja automaatne l\u00e4bikriipsutamine arvestavad ka teist vaatlejanime.' },
      { date: '2026-12-28', ref: 'P222d', kind: 'minor', text: 'Ka sinu eBirdi vaatlused Eestist m\u00e4rgivad liigid kaardil ise n\u00e4htuks, kui see on seadetes sisse l\u00fclitatud (Premium).' },
      { date: '2026-12-28', ref: 'P218r', kind: 'patch', text: 'Liigiinfo \u201eSinu viimane vaatlus\u201c ei n\u00e4ita enam vaatlust, kus lindude arv on 0.' },
      { date: '2026-12-28', ref: 'P229', kind: 'patch', text: 'Kaart ei n\u00e4ita enam Elurikkuse kirjeid, kus lindu otsiti, aga ei leitud (arv 0). N\u00e4htaval on viimane p\u00e4ris vaatlus.' },
      { date: '2026-12-29', ref: 'P234', kind: 'patch', text: 'Lepalind on n\u00fc\u00fcd kaardil. J\u00e4\u00e4linnu, rabahane, turteltuvi ja l\u00f5unatirgu Elurikkuse vaatlused uuenevad n\u00fc\u00fcd ise.' },
      { date: '2026-12-30', ref: 'P233', kind: 'minor', text: 'Otsinguv\u00e4ljal on n\u00fc\u00fcd nupp, mis t\u00fchjendab selle kohe. Kirjutamine on telefonis sujuvam.' },
      { date: '2026-12-30', ref: 'P227e', kind: 'minor', text: 'Adminid saavad lisada vaatluse Facebooki v\u00f5i Instagrami postituse lingist, tekstist v\u00f5i ekraanipildist.' },
      { date: '2026-12-30', ref: 'P209c3', kind: 'patch', text: 'Kaitsealuse liigi t\u00e4pset kohta ei n\u00e4idata, n\u00e4ha on umbes 11 x 12 km ala ja maakond' },
      { date: '2026-12-30', ref: 'P240', kind: 'patch', text: 'Kui server andmeid uuendab, ei h\u00fcppa liikide nimekiri enam. Uued andmed ilmuvad korraga, kui uuendus on valmis.' },
      { date: '2026-12-30', ref: 'P242', kind: 'patch', text: 'Ligikaudse asukohaga linnu m\u00e4rk ei kao enam kaardilt, kui koondandmed laaditakse viimasena' },
      { date: '2027-01-01', ref: 'P246', kind: 'patch', text: 'Sinu uued Elurikkuse vaatlused m\u00e4rgivad liigid kaardil n\u00e4htuks kiiremini: tavaliselt tunni jooksul, varem kuni kuue tunniga (Premium).' },
    ],
  },
  {
    id: 'euroopa',
    area: 'kaart',
    name: 'Euroopa',
    changes: [
      { date: '2026-02-20', ref: 'cec85ce', kind: 'major', text: 'Euroopa kaart: eBirdi vaatlused riikide kaupa' },
      { date: '2026-02-21', ref: 'c16120d', kind: 'minor', text: 'Kaart laeb serveri hetkt\u00f5mmise' },
      { date: '2026-02-28', ref: 'd02fdb0', kind: 'minor', text: 'Avatarmarkerid koos arvu ja haruldusega, suurus s\u00f5ltub suumist' },
      { date: '2026-08-30', ref: 'M7.1', kind: 'minor', text: 'eBirdi ajastatud v\u00e4rskendus Netlify kaudu' },
      { date: '2026-09-24', ref: 'P74b', kind: 'major', text: 'Nimi Euroopa ja uus k\u00fclgriba' },
      { date: '2026-09-24', ref: 'P74c', kind: 'minor', text: 'Pinnimarkerid v2 ja eBirdi kaardid' },
      { date: '2026-09-24', ref: 'P75b+c', kind: 'minor', text: 'Kontrollnimekirja lingid ja r\u00e4ndeaeg R\u00e4ndeaegade andmetest' },
      { date: '2026-09-24', ref: 'P76', kind: 'minor', text: 'Haruldaste liikide k\u00e4sitsi m\u00e4\u00e4ratud r\u00e4ndeajad' },
      { date: '2026-09-24', ref: 'P77c', kind: 'minor', text: 'Riigilipud pinnidel, kommentaarikast ja viimased vaatlused riigiti' },
      { date: '2026-09-24', ref: 'P78a', kind: 'minor', text: 'eBirdi meediafailide arv kaardil' },
      { date: '2026-09-24', ref: 'P79b', kind: 'patch', text: 'Kiirem liigiandmete laadimine ja pinnid ilma CSS-filtriteta' },
      { date: '2026-09-25', ref: 'P82', kind: 'minor', text: 'Meediariba sildiga \u201eFotoga vaatlus\u201c' },
      { date: '2026-09-25', ref: 'P83', kind: 'patch', text: 'Telefonis v\u00e4iksemad kaardid, mis ei j\u00e4\u00e4 valiku ega doki alla' },
      { date: '2026-10-07', ref: 'P97c4c', kind: 'minor', text: 'Foto autori rida kaardil' },
      { date: '2026-10-08', ref: 'P104d', kind: 'minor', text: 'T\u00e4iesti uued liigid lisatakse automaatselt eBirdi teadetest' },
      { date: '2026-10-08', ref: 'P107', kind: 'minor', text: 'Kaart n\u00e4itab liigi k\u00f5iki 7 p\u00e4eva asukohti riigis' },
      { date: '2026-10-09', ref: 'P107c', kind: 'minor', text: '7 p\u00e4eva asukohad liigiavataridena koos vaatluskaardiga' },
      { date: '2026-10-09', ref: 'P107d', kind: 'patch', text: '\u201eUusim riik\u201c kaart laeb asukohad k\u00f5igist aktiivsetest riikidest' },
      { date: '2026-10-09', ref: 'P110', kind: 'patch', text: 'Peidetud liigid tulevad 1. jaanuaril tagasi n\u00e4htavale' },
      { date: '2026-10-09', ref: 'P105d', kind: 'minor', text: 'GPS-saatjaga lindude kiht Movebankist' },
      { date: '2026-10-09', ref: 'P105f', kind: 'patch', text: 'GPS-kihist eemaldatud Movebanki vigased asukohad' },
      { date: '2026-10-09', ref: 'P105g', kind: 'patch', text: 'GPS-linnu kaardil uuringu viide' },
      { date: '2026-10-09', ref: 'P111', kind: 'minor', text: 'eBirdi kinnitamata vaatlused kaardil m\u00e4rkega \u201ekinnitamata\u201c' },
      { date: '2026-10-10', ref: 'P119', kind: 'patch', text: 'Kaardil on ka kinnitamata haruldused eBirdi haruldaste voost' },
      { date: '2026-10-11', ref: 'P123', kind: 'patch', text: 'Ameerika viupardi vaatlusi ei n\u00e4idata enam ameerika piilpardina' },
      { date: '2026-10-24', ref: 'P160', kind: 'minor', text: 'Uued liigid leitakse ka eBirdi k\u00f5igist viimase n\u00e4dala vaatlustest, mitte ainult teadetest' },
      { date: '2026-10-27', ref: 'P168', kind: 'patch', text: 'Samas kohas olevad liigid on kaardil k\u00f5rvuti, mitte \u00fcksteise peal' },
      { date: '2026-10-27', ref: 'P168b', kind: 'patch', text: 'Samas kohas olevad liigid on \u00fche n\u00f5ela all (+N), puudutus laotab need ringi' },
      { date: '2026-10-27', ref: 'P168c', kind: 'patch', text: 'Samas kohas olevad liigid ei kao enam kaardilt' },
      { date: '2026-10-27', ref: 'P168d', kind: 'patch', text: 'K\u00f5ik liigid on Euroopa kaardil j\u00e4lle n\u00e4htaval' },
      { date: '2026-10-28', ref: 'P176', kind: 'patch', text: 'Fotode ja helide rida ei l\u00e4he enam kaardi servast v\u00e4lja' },
      { date: '2026-10-29', ref: 'P177a', kind: 'patch', text: 'Liigikaart avaneb j\u00e4lle t\u00e4pselt m\u00e4rgi kohal' },
      { date: '2026-10-29', ref: 'P178e', kind: 'minor', text: 'Kaardil on ka LOFK (Leedu) ja Tarsigeri haruldused, sama lind ainult korra' },
      { date: '2026-11-13', ref: 'P182b', kind: 'patch', text: '\u00dchtsed v\u00e4rvid, tekst v\u00e4hemalt 12 px, klaviatuuriga liikudes on fookus n\u00e4htav' },
      { date: '2026-11-22', ref: 'P186', kind: 'minor', text: 'Pinnid n\u00e4itavad vaatluse v\u00e4rskust: t\u00e4nased ja eilsed r\u00f5ngaga, vanemad tuhmimad; v\u00e4rskemad pinnid on pealmised' },
      { date: '2026-11-23', ref: 'P186b', kind: 'patch', text: 'Vanemad pinnid tuhmuvad ainult 7 p\u00e4eva filtriga' },
      { date: '2026-11-23', ref: 'P186f', kind: 'patch', text: 'V\u00e4hendatud liikumise seadega ei vilgu ka tavalised pinnid' },
      { date: '2026-11-23', ref: 'P186g', kind: 'patch', text: 'Eilsetel pinnidel sama roheline r\u00f5ngas nagu t\u00e4nastel, kuid ilma vilkumiseta' },
      { date: '2026-11-24', ref: 'P186h', kind: 'patch', text: 'Eilsete pinnide roheline r\u00f5ngas on pinni \u00fcmber paremini n\u00e4htav' },
      { date: '2026-11-24', ref: 'P186i', kind: 'patch', text: 'Eilsete pinnide r\u00f5ngas on \u00f5hem ja pooll\u00e4bipaistev' },
      { date: '2026-12-15', ref: 'P204a', kind: 'minor', text: 'Aasta linnu vaatlused on kaardil kuldse kuma ja sildiga.' },
      { date: '2026-12-16', ref: 'P205', kind: 'patch', text: 'L\u00fcliti \u201ePeida n\u00e4htud liigid\u201c kehtib n\u00fc\u00fcd ka kaardi pinnidele' },
      { date: '2026-12-24', ref: 'P216c', kind: 'minor', text: 'Telefoni tagasinupp sulgeb liikide nimekirja ja juhendi' },
      { date: '2026-12-24', ref: 'P216d', kind: 'minor', text: 'Telefoni tagasinupp sulgeb kaardil avatud liigikaardi' },
      { date: '2026-12-25', ref: 'P221', kind: 'minor', text: 'Sinu Elurikkuse vaatlused m\u00e4rgivad liigid kaardil ise n\u00e4htuks, kui see on seadetes sisse l\u00fclitatud (Premium).' },
      { date: '2026-12-25', ref: 'P220e', kind: 'minor', text: 'Administraator n\u00e4eb BirdWeatheri jaamades kuuldud haruldasi linde ja saab salvestust kuulata' },
      { date: '2026-12-25', ref: 'P220f', kind: 'minor', text: 'Administraator n\u00e4eb ka tundlike liikide asukohta ja saab kuulata nende salvestust' },
      { date: '2026-12-25', ref: 'P220g', kind: 'minor', text: 'L\u00fchikesi BirdWeatheri salvestusi m\u00e4ngitakse kuni kolm j\u00e4rjest' },
      { date: '2026-12-26', ref: 'P220h', kind: 'minor', text: 'Administraator saab BirdWeatheri linnu valeks m\u00e4rkida; telefonis avaneb m\u00e4rkide selgitus nupust' },
      { date: '2026-12-28', ref: 'P228', kind: 'minor', text: 'Automaatne l\u00e4bikriipsutamine arvestab ka teist vaatlejanime.' },
      { date: '2026-12-28', ref: 'P222d', kind: 'minor', text: 'Ka sinu eBirdi vaatlused Eestist m\u00e4rgivad liigid kaardil ise n\u00e4htuks, kui see on seadetes sisse l\u00fclitatud (Premium).' },
      { date: '2026-12-30', ref: 'P233', kind: 'minor', text: 'Otsinguv\u00e4ljal on n\u00fc\u00fcd nupp, mis t\u00fchjendab selle kohe. Kirjutamine on telefonis sujuvam ja otsing arvestab ka valitud filtreid.' },
      { date: '2027-01-01', ref: 'P246', kind: 'patch', text: 'Sinu uued Elurikkuse vaatlused m\u00e4rgivad liigid kaardil n\u00e4htuks kiiremini: tavaliselt tunni jooksul, varem kuni kuue tunniga (Premium).' },
    ],
  },
  {
    id: 'rariliin',
    area: 'kaart',
    name: 'Rariliin',
    changes: [
      { date: '2026-03-10', ref: 'e0bf108', kind: 'major', text: 'Rariliini kaart' },
      { date: '2026-07-17', ref: '4ef5917', kind: 'minor', text: 'eBird EE kiht ja Elurikkuse koordinaadid serverist' },
      { date: '2026-09-25', ref: 'P84b', kind: 'major', text: 'Uus k\u00fclgriba Linnuliigid kaardi eeskujul' },
      { date: '2026-09-25', ref: 'P84c', kind: 'minor', text: 'Pinnimarkerid v2 ning Elurikkuse ja eBirdi kaardid' },
      { date: '2026-09-25', ref: 'P84d', kind: 'minor', text: 'Teade \u201eUued leiud\u201c ja rea kl\u00f5ps avab markeri kaardi' },
      { date: '2026-09-25', ref: 'P84e', kind: 'patch', text: '\u00dclevaatuse parandused: kaardid, sortimine, teated' },
      { date: '2026-09-25', ref: 'P84g', kind: 'minor', text: 'Elurikkuse ja eBirdi vaatluste ajalugu kaardil' },
      { date: '2026-10-04', ref: 'P93', kind: 'patch', text: 'Uute leidude teade uueneb p\u00e4rast Elurikkuse v\u00e4rskendust' },
      { date: '2026-10-07', ref: 'P97c4c', kind: 'minor', text: 'Foto autori rida h\u00fcpikaknas' },
      { date: '2026-10-08', ref: 'P104f', kind: 'minor', text: 'Automaatselt lisatud uued liigid j\u00f5uavad ka Rariliini' },
      { date: '2026-10-09', ref: 'P110', kind: 'patch', text: 'Peidetud liigid tulevad 1. jaanuaril tagasi n\u00e4htavale' },
      { date: '2026-10-09', ref: 'P111', kind: 'minor', text: 'eBirdi kinnitamata vaatlused kaardil m\u00e4rkega \u201ekinnitamata\u201c' },
      { date: '2026-10-10', ref: 'P115', kind: 'patch', text: 'Aegunud eBirdi n\u00f5el kaob kaardilt j\u00e4rgmisel v\u00e4rskendusel' },
      { date: '2026-10-26', ref: 'P162', kind: 'patch', text: 'N\u00f5el liigub uusima Elurikkuse vaatluse juurde, kaardi tekst on samast vaatlusest' },
      { date: '2026-10-26', ref: 'P164', kind: 'patch', text: 'Sama p\u00e4eva vaatlustest n\u00e4idatakse kellaaja j\u00e4rgi uusimat' },
      { date: '2026-10-26', ref: 'P165', kind: 'patch', text: 'M\u00e4rge \u201eFotoga vaatlus\u201c ainult kaardil oleva vaatluse foto korral' },
      { date: '2026-10-29', ref: 'P177b', kind: 'patch', text: 'Mobiilis nimekirja ja kaardi nupp nagu Linnuliigid kaardil' },
      { date: '2026-11-13', ref: 'P182b', kind: 'patch', text: '\u00dchtsed v\u00e4rvid, tekst v\u00e4hemalt 12 px' },
      { date: '2026-11-22', ref: 'P186', kind: 'minor', text: 'Pinnid n\u00e4itavad vaatluse v\u00e4rskust: t\u00e4nased ja eilsed r\u00f5ngaga, vanemad tuhmimad; v\u00e4rskemad pinnid on pealmised' },
      { date: '2026-11-23', ref: 'P186b', kind: 'patch', text: 'Vanemad pinnid tuhmuvad ainult 7 p\u00e4eva filtriga' },
      { date: '2026-11-23', ref: 'P186g', kind: 'patch', text: 'Eilsetel pinnidel sama roheline r\u00f5ngas nagu t\u00e4nastel, kuid ilma vilkumiseta' },
      { date: '2026-11-24', ref: 'P186h', kind: 'patch', text: 'Eilsete pinnide roheline r\u00f5ngas on pinni \u00fcmber paremini n\u00e4htav' },
      { date: '2026-11-24', ref: 'P186i', kind: 'patch', text: 'Eilsete pinnide r\u00f5ngas on \u00f5hem ja pooll\u00e4bipaistev' },
      { date: '2026-12-08', ref: 'P195', kind: 'minor', text: 'Talverarid: talvised teated 1. detsembrist veebruari l\u00f5puni oma jaotises' },
      { date: '2026-12-15', ref: 'P204a', kind: 'minor', text: 'Aasta linnu vaatlused on kaardil kuldse kuma ja sildiga.' },
      { date: '2026-12-16', ref: 'P206', kind: 'patch', text: 'L\u00fcliti \u201ePeida n\u00e4htud liigid\u201c kehtib n\u00fc\u00fcd ka kaardi pinnidele' },
      { date: '2026-12-24', ref: 'P209c', kind: 'patch', text: 'Administraator n\u00e4eb kaitsealuste liikide t\u00e4pset asukohta' },
      { date: '2026-12-24', ref: 'P216c', kind: 'minor', text: 'Telefoni tagasinupp sulgeb liikide nimekirja ja juhendi' },
      { date: '2026-12-24', ref: 'P216d', kind: 'minor', text: 'Telefoni tagasinupp sulgeb kaardil avatud liigikaardi' },
      { date: '2026-12-30', ref: 'P233', kind: 'minor', text: 'Otsinguv\u00e4ljal on n\u00fc\u00fcd nupp, mis t\u00fchjendab selle kohe. Kirjutamine on telefonis sujuvam.' },
      { date: '2026-12-30', ref: 'P209c3', kind: 'patch', text: 'Kaitsealuse liigi t\u00e4pset kohta ei n\u00e4idata, n\u00e4ha on umbes 11 x 12 km ala ja maakond' },
      { date: '2026-12-30', ref: 'P240', kind: 'patch', text: 'Kui server andmeid uuendab, ei h\u00fcppa liikide nimekiri enam. Uued andmed ilmuvad korraga, kui uuendus on valmis.' },
      { date: '2026-12-30', ref: 'P243', kind: 'patch', text: 'Leiu lehelt avatud leid on kaardil alati n\u00e4ha, ka siis, kui filter liigi peidab' },
    ],
  },
  {
    id: 'ebird-ee',
    area: 'kaart',
    name: 'eBird EE kiht',
    changes: [
      { date: '2026-04-03', ref: '14f3c3d', kind: 'major', text: 'eBirdi Eesti vaatluste kiht Linnuliigid kaardil' },
      { date: '2026-04-10', ref: 'd298cb9', kind: 'minor', text: 'eBirdi v\u00e4rskendusahel ja vahem\u00e4lu' },
      { date: '2026-08-30', ref: 'M7.1', kind: 'minor', text: 'Ajastatud v\u00e4rskendus Netlify kaudu (n8n asemel)' },
      { date: '2026-09-22', ref: 'P64', kind: 'major', text: 'eBirdi marker ja kaart kasutavad liigipinni ja liigikaarti' },
      { date: '2026-09-22', ref: 'P64c', kind: 'minor', text: 'Liigi 7 p\u00e4eva voog: tegelik arv ja viimased vaatlused' },
      { date: '2026-09-22', ref: 'P65', kind: 'patch', text: 'Avatud kaart avaneb uuesti p\u00e4rast markerite uuendamist' },
      { date: '2026-09-24', ref: 'P80a', kind: 'minor', text: 'Vaatleja kommentaar ja meediafailide arv' },
      { date: '2026-09-25', ref: 'P80c', kind: 'patch', text: 'Kommentaarikast k\u00f5igil eBirdi kaartidel' },
      { date: '2026-10-10', ref: 'P112', kind: 'patch', text: 'Parandatud liikide eBirdi koodid: tavalist liiki ei n\u00e4idata enam haruldasena' },
      { date: '2026-10-11', ref: 'P123', kind: 'patch', text: 'Piilparti ei n\u00e4idata enam ameerika piilpardina' },
      { date: '2026-11-21', ref: 'P185', kind: 'minor', text: 'Pinnid n\u00e4itavad vaatluse v\u00e4rskust: t\u00e4nased ja eilsed r\u00f5ngaga, vanemad tuhmimad; v\u00e4rskemad pinnid on pealmised' },
      { date: '2026-11-23', ref: 'P186b', kind: 'patch', text: 'Vanemad pinnid tuhmuvad ainult 7 p\u00e4eva filtriga' },
      { date: '2026-12-25', ref: 'P210d', kind: 'minor', text: 'R\u00e4ndeajal uuenevad eBirdi vaatlused 6 korda p\u00e4evas, muul ajal 3 korda' },
    ],
  },
  {
    id: 'tuulekaart',
    area: 'kaart',
    name: 'Tuulekaart',
    changes: [
      { date: '2026-02-19', ref: '77667d0', kind: 'major', text: 'Tuulekaart r\u00e4nde hindamiseks' },
      { date: '2026-04-02', ref: '3edf7bc', kind: 'patch', text: 'Paneel t\u00e4idab kogu k\u00f5rguse' },
      { date: '2026-09-22', ref: 'P57', kind: 'patch', text: 'Paneel nihutatud, Ennustuse nupp ei kata sulgemisnuppu' },
    ],
  },
  {
    id: 'kevadranne',
    area: 'kaart',
    name: 'Kevadr\u00e4nne',
    changes: [
      { date: '2026-02-19', ref: '77667d0', kind: 'major', text: 'Kevadr\u00e4nne: liikide saabumiskuup\u00e4evad' },
      { date: '2026-03-08', ref: '6b79fd6', kind: 'minor', text: 'Kuup\u00e4evad s\u00fcnkroonitakse pilve' },
      { date: '2026-04-02', ref: 'a60a930', kind: 'patch', text: 'Paneeli paigutus parandatud' },
      { date: '2026-09-21', ref: 'P51', kind: 'major', text: 'Automaatsed saabumised Elurikkusest, T\u00f5en\u00e4osuse stiilis paneel' },
      { date: '2026-09-21', ref: 'P51c', kind: 'patch', text: 'K\u00fclgriba silt \u201eKevadine saabumine\u201c' },
      { date: '2026-09-21', ref: 'P53', kind: 'minor', text: 'R\u00e4ndeaja ajajoon iga saabunud liigi all' },
      { date: '2026-09-21', ref: 'P54b', kind: 'patch', text: 'Aasta vahetus Tallinna aja j\u00e4rgi, eelmise aasta saabumised kustuvad 1. jaanuaril' },
      { date: '2026-10-22', ref: 'P157', kind: 'patch', text: 'Kevadine saabumine ainult r\u00e4ndlindudel' },
      { date: '2026-12-09', ref: 'P197b', kind: 'major', text: 'Esimene kevadine vaatlus, t\u00e4navune ja tavaline tipp, talvitajad' },
      { date: '2026-12-09', ref: 'P197b-4', kind: 'patch', text: 'Koht eraldi real, talve vaatlused hooaja aastaga, t\u00e4navune tipp kuni kolm n\u00e4dalat tavalisest tipust' },
      { date: '2026-12-10', ref: 'P197b-5', kind: 'patch', text: 'Pikad read murduvad uuele reale, tekst ei j\u00e4\u00e4 poolikuks' },
      { date: '2026-12-11', ref: 'P197c', kind: 'minor', text: 'K\u00e4sitsi m\u00e4\u00e4ratud r\u00e4ndlinnu m\u00e4rge kehtib ka Kevadr\u00e4nde paneelis ja raportis' },
      { date: '2026-12-11', ref: 'P197d', kind: 'patch', text: 'T\u00e4navune tipp t\u00e4histatud, esimese kevadise vaatluse link Elurikkusesse' },
      { date: '2026-12-16', ref: 'P204b', kind: 'minor', text: 'Aasta linnu rida on kuldne ja nimekirja alguses on tema saabumise teade.' },
      { date: '2026-12-24', ref: 'P216c', kind: 'minor', text: 'Telefoni tagasinupp sulgeb Kevadr\u00e4nde' },
    ],
  },
  {
    id: 'toenaosus',
    area: 'kaart',
    name: 'T\u00f5en\u00e4osus',
    changes: [
      { date: '2026-04-03', ref: '0b708f9', kind: 'major', text: 'T\u00f5en\u00e4osuse paneel' },
      { date: '2026-04-14', ref: '7d5a097', kind: 'minor', text: 'Pilvevahem\u00e4lu' },
      { date: '2026-07-08', ref: '5d45691', kind: 'minor', text: '\u00dchendatud paneel: allikad, v\u00e4rskus ja plaadid' },
      { date: '2026-07-08', ref: 'fdfe16f', kind: 'minor', text: 'K\u00fclgriba graafik: vaatluste tulbad ja t\u00f5en\u00e4osuse joon' },
      { date: '2026-07-08', ref: 'cccbe19', kind: 'minor', text: 'Graafikul kogu aasta telg (jaanuar\u2013detsember)' },
      { date: '2026-07-14', ref: 'f0997b5', kind: 'minor', text: 'Elurikkuse ajalugu serverist' },
      { date: '2026-09-19', ref: 'P43', kind: 'major', text: 'Uus paneel: v\u00f6\u00f6filter, jaotised, protsendir\u00f5ngad, eBirdi ja eElurikkuse andmed' },
      { date: '2026-09-19', ref: 'P43c', kind: 'patch', text: 'V\u00f6\u00f6 sildid murduvad uuele reale' },
      { date: '2026-09-19', ref: 'P44b', kind: 'minor', text: 'Read n\u00e4itavad eBirdi 7 p\u00e4eva vaatlusi' },
      { date: '2026-09-19', ref: 'P45c', kind: 'minor', text: 'Telefonis infokaart vasakus alanurgas' },
      { date: '2026-09-20', ref: 'P47', kind: 'patch', text: 'GBIF-i andmed ainult Eestist' },
      { date: '2026-11-30', ref: 'P190', kind: 'major', text: 'Nimekiri sama arvutusega mis kaart: v\u00f5imalus t\u00e4na v\u00f5i homme, r\u00fchmad t\u00f5endite j\u00e4rgi, minikaart ja kuude riba' },
      { date: '2026-12-03', ref: 'P190c', kind: 'patch', text: 'Minikaart p\u00e4ris kaardil (OpenStreetMap), rea vajutus avab t\u00f5en\u00e4osuse kaardi, varjatud kohaga teated hooaja r\u00fchmas' },
      { date: '2026-12-03', ref: 'P190d', kind: 'patch', text: 'Kuude tulpadel protsent' },
    ],
  },
  {
    id: 'toenaosus-ruudud',
    area: 'kaart',
    name: 'T\u00f5en\u00e4osuse ruudud',
    changes: [
      { date: '2026-04-04', ref: 'c7a2d37', kind: 'major', text: 'T\u00f5en\u00e4osuse ruudud kaardil' },
      { date: '2026-07-06', ref: '89e233c', kind: 'minor', text: 'Serveripoolne t\u00f5en\u00e4osuse arvutus' },
      { date: '2026-07-07', ref: 'aae4bd7', kind: 'minor', text: 'Ruudustik serveri vahem\u00e4lust k\u00f5igile kasutajatele' },
      { date: '2026-07-07', ref: 'c96cf61', kind: 'minor', text: 'Eestikeelne ruudu h\u00fcpikaken' },
      { date: '2026-07-08', ref: 'a3612b7', kind: 'minor', text: 'Trendi silt, \u201eParim aeg\u201c ja p\u00f5hjuste sildid' },
      { date: '2026-07-09', ref: '4cfa42a', kind: 'patch', text: 'Elurikkuse hiljutised vaatlused ajaloos' },
      { date: '2026-09-19', ref: 'P42', kind: 'major', text: 'Uus h\u00fcpikaken: statistika, parim aeg ja 12 kuu graafik' },
      { date: '2026-11-26', ref: 'P189', kind: 'major', text: 'Uus arvutus: vaatlusp\u00e4evade osakaal ruudus, silutud ja hooaja vaade, \u00f5ige hooaeg' },
      { date: '2026-11-27', ref: 'P189d', kind: 'minor', text: 'Aastate arvestus: mitmel aastal on liik ruudus kuu kaupa n\u00e4htud (GBIF ja eElurikkus)' },
      { date: '2026-11-28', ref: 'P189e', kind: 'minor', text: 'Ruudu aknas n\u00e4idatakse n\u00fc\u00fcd v\u00f5imalust protsendina: v\u00e4rsked teated ja varasemad aastad koos. Kaardi v\u00e4rv n\u00e4itab sama protsenti.' },
      { date: '2026-11-29', ref: 'P189f', kind: 'minor', text: 'Kuu kaupa tulpade kohal on n\u00fc\u00fcd protsent.' },
      { date: '2026-11-29', ref: 'P189g', kind: 'minor', text: 'Aastad on n\u00e4ha aastate reana ja \u00fcmbrus on ruutude keskmine. Kui 30 km raadiuses pole 30 p\u00e4eva jooksul teateid, arvestatakse varasemaid aastaid veerandiga. Kaardil v\u00e4lja suumides aken sulgub.' },
      { date: '2026-11-29', ref: 'P189h', kind: 'minor', text: 'Aastate rida n\u00e4itab vaadatavat ruutu.' },
      { date: '2026-11-29', ref: 'P189i', kind: 'minor', text: 'Parim kuu sai nimeks Tippkuu.' },
      { date: '2026-11-29', ref: 'P189j', kind: 'minor', text: 'Parima ruudu kroon on tagasi (Praegu ja Tippkuu).' },
    ],
  },
  {
    id: 'randeajad',
    area: 'kaart',
    name: 'R\u00e4ndeajad',
    changes: [
      { date: '2026-09-19', ref: 'P46b', kind: 'major', text: 'R\u00e4ndeajad Linnuliigid k\u00fclgribal' },
      { date: '2026-09-19', ref: 'P46c', kind: 'minor', text: 'Reegel v3: l\u00e4bir\u00e4nde tipp suvise taseme kohal' },
      { date: '2026-09-20', ref: 'P46d', kind: 'minor', text: 'Aknad kaalutud loendatud isendite j\u00e4rgi' },
      { date: '2026-09-20', ref: 'P46f', kind: 'patch', text: 'N\u00e4dalakaalud normitud vaatluste hulga j\u00e4rgi' },
      { date: '2026-09-21', ref: 'P49', kind: 'minor', text: 'Rida \u201eenim isendeid\u201c kummagi r\u00e4ndeaja all' },
      { date: '2026-09-21', ref: 'P50', kind: 'minor', text: 'Reegel v5: aken h\u00f5lmab 70% \u00fclej\u00e4\u00e4gist' },
      { date: '2026-10-02', ref: 'P90', kind: 'patch', text: 'Koduvarblane paigaliste liikide hulka' },
      { date: '2026-10-06', ref: 'P95', kind: 'patch', text: 'Andmete vahem\u00e4lu ja kordus eba\u00f5nnestunud p\u00e4ringul' },
      { date: '2026-10-10', ref: 'P116', kind: 'minor', text: 'Hinnangulised r\u00e4ndeajad liikidele, mille andmetes aeg ei eristu' },
      { date: '2026-10-10', ref: 'P116b', kind: 'patch', text: 'Hinnangulised r\u00e4ndeajad on kuni neli n\u00e4dalat pikad' },
      { date: '2026-10-10', ref: 'P117', kind: 'minor', text: 'Hinnangulised r\u00e4ndeajad naaberriikide eBirdi andmetest' },
      { date: '2026-10-10', ref: 'P118', kind: 'patch', text: 'Mandariinpart pole talvek\u00fclaline (\u00fcks lind \u00fchel talvel)' },
    ],
  },
  {
    id: 'oodatavad-randajad',
    area: 'kaart',
    name: 'Oodatavad r\u00e4ndajad',
    changes: [
      { date: '2026-10-15', ref: 'P148', kind: 'major', text: 'Kaardi avamisel teavitus liikidest, kelle r\u00e4ndeaeg praegu k\u00e4ib' },
      { date: '2026-10-15', ref: 'P148b', kind: 'minor', text: 'Liikide peitmine, poolaasta graafik liigikaardi stiilis, aken Ennustuse nupu all' },
      { date: '2026-10-15', ref: 'P148c', kind: 'minor', text: 'Liigiavatarid nime ees; j\u00e4rjestus tipp, l\u00f5pp, algus, hinnang' },
      { date: '2026-10-15', ref: 'P148d', kind: 'patch', text: 'Mobiilis k\u00f5rgem aken ja madalam graafik, mahub kaks liiki' },
      { date: '2026-10-15', ref: 'P148e', kind: 'patch', text: 'Mobiilis aken ei kata kaardi nuppe (suum, Ennustus)' },
      { date: '2026-10-15', ref: 'P148f', kind: 'patch', text: 'Uus etapp \u201etipp m\u00f6\u00f6das\u201c; \u201er\u00e4nde l\u00f5pp\u201c alles viimasel kahel n\u00e4dalal' },
      { date: '2026-10-15', ref: 'P148g', kind: 'minor', text: 'Harulduse m\u00e4rk (R, SR, MR) liigiavataril' },
      { date: '2026-10-16', ref: 'P148h', kind: 'minor', text: 'Liigiinfo nupp (i) nime k\u00f5rval' },
      { date: '2026-10-19', ref: 'P152', kind: 'patch', text: 'N\u00e4dal vahetub esmasp\u00e4eval; p\u00e4ises n\u00e4dala kuup\u00e4evad' },
      { date: '2026-10-19', ref: 'P152b', kind: 'patch', text: 'T\u00e4na-joon on selle n\u00e4dala (rohelisel) tulbal' },
      { date: '2026-10-23', ref: 'P158b', kind: 'minor', text: 'Tulbad vaatluste v\u00f5i isendite j\u00e4rgi' },
    ],
  },
  {
    id: 'ennustus',
    area: 'kaart',
    name: 'Ennustus',
    changes: [
      { date: '2026-03-12', ref: '8df632e', kind: 'major', text: 'Liigip\u00f5hine ennustus (Ennusta-nupp)' },
      { date: '2026-09-02', ref: 'M7.6', kind: 'minor', text: 'Sonneti anal\u00fc\u00fcs serveris (n8n asemel)' },
      { date: '2026-09-05', ref: 'Ennustus P6b', kind: 'major', text: 'Ennustatud saabumiskohtade kiht kaardil' },
      { date: '2026-09-07', ref: 'P6b.2', kind: 'minor', text: 'L\u00e4htemarker, j\u00e4rjestatud teekond ja kompaktne h\u00fcpikaken' },
      { date: '2026-09-09', ref: 'P5', kind: 'minor', text: 'Saabumise aeg igasse kohta 850 hPa tuule j\u00e4rgi' },
      { date: '2026-09-09', ref: 'P8b', kind: 'minor', text: 'V\u00e4rskeim l\u00e4htevaatlus liigi r\u00e4ndesektoris' },
      { date: '2026-09-10', ref: 'P9b', kind: 'minor', text: 'Teekonnad r\u00e4ndekoridore pidi lennut\u00fc\u00fcbi j\u00e4rgi' },
      { date: '2026-09-10', ref: 'P12', kind: 'minor', text: 'Seitse ankurkohta kirderannikul, Peipsi \u00e4\u00e4res, Tallinnas ja l\u00e4\u00e4nes' },
      { date: '2026-09-11', ref: 'P17b', kind: 'minor', text: 'Iga l\u00e4htevaatluse jaoks oma teekond' },
      { date: '2026-09-11', ref: 'P18', kind: 'minor', text: 'Naabermaade vaatluste arv markeril ja h\u00fcpikaknas' },
      { date: '2026-09-15', ref: 'P23', kind: 'minor', text: 'Vaatlused liigi hooajaliste l\u00e4htepiirkondade j\u00e4rgi' },
      { date: '2026-09-17', ref: 'P34', kind: 'patch', text: 'Koridoride kavandid 6\u201317' },
      { date: '2026-09-19', ref: 'P41', kind: 'minor', text: 'Ennustuse nupp ikoonina koos kohtade arvuga' },
      { date: '2026-09-24', ref: 'P73b', kind: 'patch', text: 'Fenoloogia: Soome ja Rootsi l\u00e4hted, s\u00fcgisene k\u00f5rvalekalle' },
      { date: '2026-11-17', ref: 'P184g', kind: 'major', text: 'Kaardil ainult tegelikud vaatlused: L\u00e4henemas ja Hooaja kohad, marsruudid eemaldatud' },
      { date: '2026-11-19', ref: 'P184h3', kind: 'minor', text: 'Kaardil lindude pildid ja t\u00f5en\u00e4osus protsendina' },
      { date: '2026-11-20', ref: 'P184h6', kind: 'patch', text: 'L\u00e4henemas ilma joonteta; t\u00f5en\u00e4osus kuup\u00e4evavahemikuga' },
      { date: '2026-11-20', ref: 'P184h9', kind: 'patch', text: 'L\u00e4henemas sildil liigi nimi' },
      { date: '2026-11-20', ref: 'P184h10', kind: 'patch', text: 'L\u00e4henemas iga vaatlus linnu pildiga' },
      { date: '2026-12-24', ref: 'P216b', kind: 'minor', text: 'Telefoni tagasinupp sulgeb t\u00f5en\u00e4osuse akna' },
    ],
  },
  {
    id: 'trektellen',
    area: 'kaart',
    name: 'Trektellen',
    changes: [
      { date: '2026-10-02', ref: 'P91', kind: 'major', text: 'Trektelleni 26 Eesti loenduskohta (kiht ainult linkidega)' },
    ],
  },
  {
    id: 'linnukohad',
    area: 'kaart',
    name: 'Linnukohad',
    changes: [
      { date: '2026-12-23', ref: 'P212c', kind: 'major', text: 'Liigirikkamad kohad kaardil kuude kaupa; koha juures parim aeg ja sagedasemad liigid' },
      { date: '2026-12-23', ref: 'P212d', kind: 'minor', text: 'Parimad kuup\u00e4evad ja piirkonna kaitsealused liigid koha juures, arvud k\u00f5igil ringidel ja kuudel' },
      { date: '2026-12-23', ref: 'P212e', kind: 'patch', text: 'Kaitsealused liigid on liikide arvudes sees; sagedus protsendina retkedest' },
      { date: '2026-12-23', ref: 'P212f', kind: 'patch', text: '\u201eRetk\u201c on n\u00fc\u00fcd vaatlusp\u00e4ev' },
      { date: '2026-12-23', ref: 'P212g', kind: 'minor', text: 'Kohal on n\u00e4ha ka I kategooria kaitsealused liigid, mida on n\u00e4htud sama valla v\u00f5i linna alal' },
      { date: '2026-12-23', ref: 'P212h', kind: 'minor', text: 'Kohal on harulduste aeg: millised haruldused on siin valitud kuudel mitmel aastal n\u00e4htud' },
      { date: '2026-12-23', ref: 'P212i', kind: 'minor', text: 'Haruldusel on n\u00e4ha, millal teda siin viimati n\u00e4hti' },
      { date: '2026-12-23', ref: 'P212j', kind: 'minor', text: 'Ava koht ja vajuta linnule: kaart n\u00e4itab ringidega, kus teda seal t\u00e4pselt n\u00e4hakse' },
      { date: '2026-12-24', ref: 'P212k', kind: 'patch', text: 'Telefonis on kaart n\u00e4htav: aken l\u00e4heb kaarti liigutades v\u00e4ikeseks' },
      { date: '2026-12-24', ref: 'P212l', kind: 'patch', text: 'Rist viib sammu tagasi ja uuesti avades oled samas kohas' },
      { date: '2026-12-24', ref: 'P216', kind: 'minor', text: 'Telefoni tagasinupp viib sammu tagasi' },
      { date: '2026-12-24', ref: 'P212m', kind: 'patch', text: 'Risti on lihtsam vajutada' },
      { date: '2026-12-26', ref: 'P224b', kind: 'minor', text: 'Raamatum\u00e4rkmed: pruunid m\u00e4rgid kaardil ja l\u00fchikesed m\u00e4rkmed linnuraamatust' },
      { date: '2026-12-26', ref: 'P225', kind: 'minor', text: 'Koha ja ringi juures on n\u00e4ha, mitu vaatlejat seal aastas k\u00e4ib' },
      { date: '2026-12-26', ref: 'P224d', kind: 'patch', text: 'Raamatum\u00e4rkmetes on ka Kihnu Pitk\u00e4n\u00e4 nina p\u00e4evarekordid' },
    ],
  },
  {
    id: 'juhend',
    area: 'kaart',
    name: 'Juhend',
    changes: [
      { date: '2026-09-18', ref: 'P38b', kind: 'major', text: 'Juhend, \u201eMiks EstBirds\u201c ja kontakt abiaknas' },
      { date: '2026-09-25', ref: 'P84b', kind: 'minor', text: 'Juhend ka Rariliini kaardil' },
      { date: '2026-09-25', ref: 'P84e', kind: 'patch', text: 'Rariliini juhendi tekstid' },
      { date: '2026-12-20', ref: 'P207', kind: 'major', text: 'Uus juhend: animeeritud ringk\u00e4ik viie teemaga ja otsitav funktsioonide loend, ka Euroopa kaardil' },
      { date: '2026-12-21', ref: 'P207b2', kind: 'patch', text: 'Juhendis p\u00e4ris kaart ja liikide pildid, telefonis paremini paigutatud nupud' },
      { date: '2026-12-21', ref: 'P207c', kind: 'minor', text: 'Juhend ka \u00fclevaates, uudistes ja \u00fcritustes; tuulekaart ja kevadr\u00e4nne nagu rakenduses, uued sammud ennustusele' },
      { date: '2026-12-21', ref: 'P207d', kind: 'patch', text: 'Laial ekraanil ei j\u00e4\u00e4 juhendi samm enam vahele; \u00fcrituse lisamise samm eemaldatud' },
      { date: '2026-12-21', ref: 'P207e', kind: 'patch', text: 'Juhendi tekstid parandatud ja r\u00e4ndeaegade riba nagu rakenduses' },
      { date: '2026-12-21', ref: 'P207f', kind: 'patch', text: 'Juhendi nupp linnuikooniga; uudiste arhiiv juhendis' },
      { date: '2026-12-21', ref: 'P207g', kind: 'patch', text: 'Juhendi pildid paremini raamitud, kontaktis arendaja nimeta' },
      { date: '2026-12-21', ref: 'P207h', kind: 'patch', text: 'Telefonis on juhendi nupud alati n\u00e4htaval ja pildid ei ole enam poolikud' },
      { date: '2026-12-24', ref: 'P216b', kind: 'minor', text: 'Linnuliikide kaardil sulgeb telefoni tagasinupp juhendi' },
      { date: '2026-12-24', ref: 'P212n', kind: 'minor', text: 'Uus teema: Linnukohad' },
      { date: '2026-12-25', ref: 'P212o', kind: 'patch', text: 'Juhend: Linnukohtade pildid n\u00e4itavad telefonis ka kogu kaarti' },
      { date: '2026-12-29', ref: 'P226h', kind: 'minor', text: 'Uus teema: Ideed ja vead' },
      { date: '2026-12-30', ref: 'P239', kind: 'minor', text: 'Kaks uut teemat: Harulduste leiud ning Pesa ja Pesakast. Juhendi nupp on ka Pesas ja harulduste leidude juures.' },
    ],
  },
  {
    id: 'ulevaade',
    area: 'ulevaade',
    name: 'P\u00e4is ja hooaeg',
    changes: [
      { date: '2026-05-01', ref: '39b294f', kind: 'major', text: '\u00dclevaate vaheleht' },
      { date: '2026-05-02', ref: '67ec99d', kind: 'minor', text: 'Avatarid kaartidel' },
      { date: '2026-05-21', ref: '177570b', kind: 'minor', text: 'Windy s\u00fcnoptiline kaart' },
      { date: '2026-09-28', ref: 'P85a', kind: 'major', text: 'Hooajap\u00f5hine vaade, Arhiivi asemel Naabermaad' },
      { date: '2026-09-28', ref: 'P85b', kind: 'minor', text: 'P\u00e4is: perioodi rida, kolm arvu ja suurharulduste riba' },
      { date: '2026-09-28', ref: 'P85b2', kind: 'patch', text: 'SVG-lipud (Windowsis n\u00e4itasid emojilipud t\u00e4hti)' },
      { date: '2026-09-30', ref: 'P85h', kind: 'patch', text: 'V\u00e4rskenda-nupud eemaldatud' },
      { date: '2026-12-16', ref: 'P204c', kind: 'minor', text: '\u00dclevaate alguses on aasta linnu vaatlused aastate kaupa ja EO\u00dc uudised.' },
      { date: '2026-12-20', ref: 'P208b', kind: 'minor', text: 'Premiumi vahekaardid lukus Tase 1 kasutajatele' },
      { date: '2026-12-24', ref: 'P209c', kind: 'patch', text: 'Administraator n\u00e4eb kaitsealuste liikide t\u00e4pset asukohta' },
      { date: '2026-12-30', ref: 'P209c3', kind: 'patch', text: 'Kaitsealuse liigi t\u00e4pset kohta ei n\u00e4idata, n\u00e4ha on umbes 11 x 12 km ala ja maakond' },
      { date: '2026-12-30', ref: 'P243', kind: 'minor', text: 'Harulduste leiud paistavad paremini silma: n\u00e4ha on k\u00f5ige uuema leiu foto, nimi ja koht' },
    ],
  },
  {
    id: 'harulduste-leiud',
    area: 'ulevaade',
    name: 'Harulduste leiud',
    changes: [
      { date: '2026-12-24', ref: 'P219', kind: 'major', text: 'Iga harulduse leiul on oma leht: pilt, asukoht, m\u00e4rkimine ja vestlus piltidega (Premium). K\u00f5ik leiud on \u00dclevaate alguses.' },
      { date: '2026-12-24', ref: 'P219b', kind: 'minor', text: 'Uus tume kujundus: suur linnufoto, ikoonidega nupud ja leiud piltidena.' },
      { date: '2026-12-24', ref: 'P219c', kind: 'patch', text: 'Vestluse nimeks pakutakse Elurikkuse eesnime. Klaviatuur ei kata enam nimev\u00e4lja.' },
      { date: '2026-12-25', ref: 'P219d', kind: 'patch', text: 'Vestlus on avatud 5 p\u00e4eva p\u00e4rast viimast vaatlust, kuid mitte \u00fcle kahe n\u00e4dala.' },
      { date: '2026-12-25', ref: 'P219e', kind: 'minor', text: 'N\u00e4ha on, kes on teel, kes n\u00e4gi ja kes ei leidnud lindu. Neile saab kohe vestluses kirjutada.' },
      { date: '2026-12-25', ref: 'P219f', kind: 'minor', text: 'Lugemata s\u00f5numid ja pildid on n\u00e4ha leiu kaardil ja \u00dclevaates' },
      { date: '2026-12-25', ref: 'P219g', kind: 'minor', text: 'Arvutis on foto ja vestlus k\u00f5rvuti, suletud leiu k\u00f5rval on teised leiud' },
      { date: '2026-12-30', ref: 'P243', kind: 'patch', text: 'Nupp \u201eKaart\u201c avab leiu t\u00e4pse koha. Suletud leiu juures ei ole enam nuppu \u201eJuhata kohale\u201c.' },
    ],
  },
  {
    id: 'ulevaade-eesti',
    area: 'ulevaade',
    name: 'Eesti',
    changes: [
      { date: '2026-05-03', ref: 'b69105b', kind: 'major', text: 'Haruldased vaatlused Eestis' },
      { date: '2026-05-22', ref: '762293e', kind: 'minor', text: 'Harulduste voog ja filtrid' },
      { date: '2026-09-30', ref: 'P85e', kind: 'minor', text: 'Kontrollnimekirja \u00fcksikasjad, vaatleja kommentaar ja fotod' },
      { date: '2026-09-30', ref: 'P85e2', kind: 'minor', text: '\u201eN\u00e4ita kaardil\u201c avab Rariliini kaardil liigi' },
      { date: '2026-09-30', ref: 'P85e3', kind: 'patch', text: '\u201eVaata vaatlust\u201c viib \u00f5igele Elurikkuse lehele' },
      { date: '2026-10-07', ref: 'P98', kind: 'major', text: '\u00dcks kaart liigi kohta' },
      { date: '2026-10-08', ref: 'P102', kind: 'patch', text: 'Isendite arv on alati n\u00e4ha' },
      { date: '2026-10-10', ref: 'P114', kind: 'patch', text: 'Eesti loendis on ainult haruldased liigid' },
      { date: '2026-10-28', ref: 'P170d', kind: 'minor', text: 'Liigikaardil HK taust: kinnitatud leiud, kuu ja rekordaasta' },
      { date: '2026-10-28', ref: 'P174', kind: 'patch', text: 'HK taust eestikeelse nime j\u00e4rgi' },
    ],
  },
  {
    id: 'ulevaade-euroopa',
    area: 'ulevaade',
    name: 'Euroopa',
    changes: [
      { date: '2026-05-22', ref: '762293e', kind: 'major', text: 'Haruldased vaatlused Euroopas' },
      { date: '2026-09-30', ref: 'P85e', kind: 'minor', text: 'Kontrollnimekirja \u00fcksikasjad, vaatleja kommentaar ja fotod' },
      { date: '2026-10-07', ref: 'P98b', kind: 'major', text: '\u00dcks kaart liigi kohta, riigilipp igal real' },
      { date: '2026-10-08', ref: 'P102', kind: 'patch', text: 'Isendite arv on alati n\u00e4ha' },
    ],
  },
  {
    id: 'ulevaade-saabujad',
    area: 'ulevaade',
    name: 'Saabujad',
    changes: [
      { date: '2026-05-05', ref: 'c9bb95b', kind: 'major', text: 'Saabujad: aasta esimesed vaatlused' },
      { date: '2026-05-07', ref: 'eaa6651', kind: 'patch', text: 'Liigiandmete ja kuup\u00e4evafiltri parandused' },
      { date: '2026-09-28', ref: 'P85a', kind: 'minor', text: 'N\u00e4ha 1. jaanuarist 1. juulini' },
      { date: '2026-11-13', ref: 'P182a', kind: 'patch', text: 'Saabujad ka p\u00e4rast 15. aprilli, aasta Tallinna aja j\u00e4rgi' },
    ],
  },
  {
    id: 'ulevaade-toenaosus',
    area: 'ulevaade',
    name: 'T\u00f5en\u00e4osus',
    changes: [
      { date: '2026-05-09', ref: 'd463ca7', kind: 'major', text: 'T\u00f5en\u00e4osuse raport' },
      { date: '2026-05-25', ref: '2880cc0', kind: 'minor', text: 'Signaalide kogumine' },
      { date: '2026-09-02', ref: 'M7.5', kind: 'minor', text: 'Raport koostatakse serveris (n8n asemel)' },
      { date: '2026-09-05', ref: 'Ennustus P4', kind: 'major', text: 'Skoor v4: fenoloogia, naabermaade vaatlused, kalibreerimine ja EE m\u00e4rk' },
      { date: '2026-09-08', ref: 'P7a', kind: 'minor', text: 'Ennustuste hindamine' },
      { date: '2026-09-10', ref: 'P6', kind: 'minor', text: 'Kaardilt avaneb liigi t\u00f5en\u00e4osuse kaart' },
      { date: '2026-09-11', ref: 'P19', kind: 'minor', text: 'Kasutajate hinnangud m\u00f5jutavad j\u00e4rgmist raportit' },
      { date: '2026-09-12', ref: 'P20', kind: 'minor', text: 'Silt \u201emarsruut vale\u201c' },
      { date: '2026-09-16', ref: 'P24', kind: 'patch', text: 'L\u00fchikirjeldused ilma Sonnetita loendi l\u00f5pu liikidele' },
      { date: '2026-09-28', ref: 'P85c', kind: 'patch', text: 'Hinnangu t\u00fchistamine uue kl\u00f5psuga, m\u00e4rkus salvestub' },
      { date: '2026-09-30', ref: 'P85g', kind: 'minor', text: 'Kasutaja m\u00e4rkus j\u00f5uab Sonnetini' },
      { date: '2026-11-13', ref: 'P181k', kind: 'minor', text: 'Ennustuste t\u00e4psus liigiti' },
      { date: '2026-11-13', ref: 'P182a', kind: 'patch', text: 'Jaanuari ja veebruari ennustusi hinnatakse \u00f5ige hooaja j\u00e4rgi' },
      { date: '2026-11-15', ref: 'P184d2', kind: 'major', text: 'Protsendi asemel kolm vaatlustel p\u00f5hinevat nimekirja: Juba Eestis, L\u00e4henemas, Hooaeg' },
      { date: '2026-11-17', ref: 'P184d3', kind: 'patch', text: 'Hooaja kaardi tekstid selgemaks' },
      { date: '2026-11-17', ref: 'P184f', kind: 'minor', text: 'L\u00e4henemas arvestab r\u00e4ndesuunda; p\u00fcsimisaeg ilma l\u00e4bilennuta' },
      { date: '2026-11-18', ref: 'P184h2', kind: 'minor', text: 'T\u00f5en\u00e4osus protsendina, arvutatud varasemate vaatluste p\u00f5hjal' },
      { date: '2026-11-19', ref: 'P184h4', kind: 'patch', text: 'Hooaja kaardil kuup\u00e4evavahemik ja viimase 10 aasta arv' },
      { date: '2026-11-19', ref: 'P184h5', kind: 'patch', text: 'Leitavuse t\u00f5en\u00e4osus arvestab viimase vaatluse kuup\u00e4eva' },
      { date: '2026-11-19', ref: 'P184h7', kind: 'patch', text: 'T\u00f5en\u00e4osuse periood kuup\u00e4evadena' },
      { date: '2026-11-20', ref: 'P184h8', kind: 'patch', text: 'R\u00e4ndesuund kehtib ka vaatluste reale' },
      { date: '2026-11-21', ref: 'P184h12', kind: 'patch', text: 'L\u00e4henemas kaardil ainult viimane vaatlus ja kaugus' },
      { date: '2026-11-21', ref: 'P184h11', kind: 'patch', text: 'Paigalinnud ei ilmu L\u00e4henemas nimekirja' },
      { date: '2026-11-26', ref: 'P184i', kind: 'patch', text: 'Eksik\u00fclalised arvestatakse igast suunast' },
    ],
  },
  {
    id: 'ulevaade-naabermaad',
    area: 'ulevaade',
    name: 'Naabermaad',
    changes: [
      { date: '2026-09-28', ref: 'P85a', kind: 'major', text: 'Naabermaad (endine Arhiiv)' },
      { date: '2026-09-30', ref: 'P85f', kind: 'minor', text: 'P\u00e4evade kaupa ajajoon, lipufiltrid ja kaugus' },
      { date: '2026-09-30', ref: 'P85f2', kind: 'patch', text: 'Lippude suurus parandatud' },
      { date: '2026-10-16', ref: 'P151', kind: 'minor', text: 'Naabermaade vaatlused uuenevad neli korda p\u00e4evas' },
    ],
  },
  {
    id: 'uudised',
    area: 'uudised',
    name: 'Uudised',
    changes: [
      { date: '2026-02-20', ref: '4c6d9da', kind: 'major', text: 'EO\u00dc uudised' },
      { date: '2026-02-22', ref: '3c45329', kind: 'minor', text: 'Mitu allikat ja RSS-vood' },
      { date: '2026-02-28', ref: '59dd957', kind: 'minor', text: 'Pildid RSS-ist ja og:image-ist' },
      { date: '2026-03-01', ref: 'd2ad500', kind: 'patch', text: 'V\u00e4rskendus ja pildid stabiilsemad' },
      { date: '2026-10-01', ref: 'P86a', kind: 'major', text: 'Uus kaardi \u00fclesehitus ja lipuga allikasildid' },
      { date: '2026-10-01', ref: 'P86a2', kind: 'patch', text: 'T\u00f5lge on alati n\u00e4ha, automaatt\u00f5lke seade eemaldatud' },
      { date: '2026-10-01', ref: 'P86b', kind: 'minor', text: 'Arvutis ajakirjalaadne paigutus, telefonis p\u00e4evade kaupa loend' },
      { date: '2026-10-01', ref: 'P86c', kind: 'minor', text: 'Artikli lugemisvaade' },
      { date: '2026-10-01', ref: 'P86c2', kind: 'patch', text: 'Allikasildid ja otsing parandatud' },
      { date: '2026-10-01', ref: 'P86c4', kind: 'minor', text: 'Piltide suurendamine artiklis' },
      { date: '2026-10-07', ref: 'P99b-2a', kind: 'patch', text: 'Allika lipp andmebaasist, Islandi lipp' },
      { date: '2026-10-08', ref: 'P105', kind: 'patch', text: 'EO\u00dc uudised uuenevad neli korda p\u00e4evas' },
      { date: '2026-10-20', ref: 'P154', kind: 'patch', text: 'Pikkade uudiste t\u00f5lge ei j\u00e4\u00e4 enam pooleli; nurjunud t\u00f5lke korral n\u00e4idatakse originaali' },
      { date: '2026-10-20', ref: 'P155', kind: 'patch', text: 'Uudiste t\u00f5lge kiirem ja odavam; ka pikad postitused l\u00e4bivad liiginimede kontrolli' },
      { date: '2026-12-01', ref: 'P191', kind: 'patch', text: 'Uudise pilt v\u00f5etakse artikli lehelt; emojisid pildina enam ei n\u00e4idata' },
      { date: '2026-12-10', ref: 'P199', kind: 'patch', text: 'WordPressi postituse jalus eemaldatakse' },
      { date: '2026-12-11', ref: 'P200', kind: 'patch', text: 'Pika postituse t\u00f5lget proovitakse vajadusel uuesti v\u00e4iksema m\u00f5tlemisega' },
      { date: '2026-12-20', ref: 'P208c', kind: 'minor', text: 'Teised uudisteallikad lukus Tase 1 kasutajatele' },
    ],
  },
  {
    id: 'uudised-tolge',
    area: 'uudised',
    name: 'Uudiste t\u00f5lge',
    changes: [
      { date: '2026-02-23', ref: 'c87c677', kind: 'major', text: 'Serveripoolne eestikeelne t\u00f5lge' },
      { date: '2026-02-24', ref: '7b39da4', kind: 'minor', text: 'Eelt\u00f5lge ja ajastatud t\u00f5lkimine' },
      { date: '2026-09-01', ref: 'M7.3', kind: 'major', text: 'Uus t\u00f5lkefunktsioon (n8n asemel)' },
      { date: '2026-10-01', ref: 'P86d1', kind: 'patch', text: 'Vastuse jaotamine pealkirjaks ja sisuks t\u00f6\u00f6kindlam' },
      { date: '2026-10-01', ref: 'P86d', kind: 'minor', text: 'Linnunimede parandaja, ka mitmes\u00f5nalised EO\u00dc nimed' },
      { date: '2026-10-01', ref: 'P86d2', kind: 'patch', text: 'Lause alguses suur algust\u00e4ht' },
      { date: '2026-10-01', ref: 'P86e', kind: 'minor', text: 'S\u00f5nastiku- ja j\u00e4rjepidevuse kontroll' },
    ],
  },
  {
    id: 'uritused',
    area: 'uritused',
    name: '\u00dcritused',
    changes: [
      { date: '2026-02-25', ref: 'd482791', kind: 'major', text: '\u00dcrituste loend ja \u00fcksikasjad' },
      { date: '2026-02-27', ref: '4bd87d1', kind: 'minor', text: '\u00dcrituste haldus administraatorile' },
      { date: '2026-02-27', ref: '6efb99c', kind: 'minor', text: '\u00dcrituse pilt' },
      { date: '2026-02-27', ref: '141dd33', kind: 'patch', text: 'P\u00e4evi alguseni' },
      { date: '2026-05-01', ref: '6eea977', kind: 'patch', text: 'Arhiiv eemaldatud' },
      { date: '2026-10-05', ref: 'P92d', kind: 'major', text: 'Uus loend: Tulevased/M\u00f6\u00f6dunud, allikasildid ja kuude kaupa' },
      { date: '2026-10-05', ref: 'P92c7', kind: 'patch', text: 'Facebooki pildid puhverserveri kaudu' },
      { date: '2026-10-06', ref: 'P92e', kind: 'minor', text: '\u00dcrituse leht: koht, aeg, link ja kalendrisse lisamine' },
      { date: '2026-10-06', ref: 'P92e4', kind: 'minor', text: 'Joonistatud linnupilt, kui \u00fcritusel pilti pole' },
      { date: '2026-10-06', ref: 'P92e5', kind: 'minor', text: 'Asukohakaart \u00fcrituse lehel' },
      { date: '2026-10-06', ref: 'P92e6', kind: 'minor', text: 'Lai paigutus suurel ekraanil' },
      { date: '2026-10-06', ref: 'P92e8', kind: 'minor', text: 'Lai loend koos esile t\u00f5stetud j\u00e4rgmise \u00fcritusega' },
      { date: '2026-10-06', ref: 'P92e9', kind: 'patch', text: 'Tagasinupp ja Esc sulgeb lehe' },
    ],
  },
  {
    id: 'uritused-lisamine',
    area: 'uritused',
    name: '\u00dcrituse lisamine lingist',
    changes: [
      { date: '2026-10-04', ref: 'P92b', kind: 'major', text: 'Lingist t\u00e4idetakse \u00fcrituse andmed automaatselt' },
      { date: '2026-10-05', ref: 'P92c', kind: 'minor', text: 'Leht \u201eLisa \u00fcritus\u201c' },
      { date: '2026-10-05', ref: 'P92c2+c3', kind: 'minor', text: 'Facebooki \u00fcritused ja pildi eelvaade' },
      { date: '2026-10-05', ref: 'P92c5', kind: 'minor', text: 'Facebooki \u00fcritustest aeg, koht ja kirjeldus' },
      { date: '2026-10-05', ref: 'P92c6', kind: 'patch', text: 'Varuvariant, kui Facebook p\u00e4ringu tagasi l\u00fckkab' },
    ],
  },
  {
    id: 'seaded',
    area: 'seaded',
    name: '\u00dcldine',
    changes: [
      { date: '2026-02-19', ref: '8a246d3', kind: 'major', text: 'Seaded ja rakenduse versioon' },
      { date: '2026-03-08', ref: 'dac10b7', kind: 'minor', text: 'Sisselogimine ja rollid' },
      { date: '2026-03-10', ref: '7a73188', kind: 'minor', text: 'Kasutajatasemete \u00f5igused' },
      { date: '2026-10-06', ref: 'P93b', kind: 'major', text: 'Uus avaleht: profiilip\u00e4is ja r\u00fchmitatud jaotised' },
      { date: '2026-10-06', ref: 'P93f', kind: 'patch', text: 'Kasutamata t\u00f5lke- ja ennustuse seaded eemaldatud' },
      { date: '2026-10-07', ref: 'P93g', kind: 'minor', text: 'Arvutis kahe paaniga vaade' },
      { date: '2026-10-07', ref: 'P97a', kind: 'patch', text: 'Tagasi liikumine viib Seadetesse' },
      { date: '2026-10-12', ref: 'P128', kind: 'minor', text: 'Elurikkuse vaatleja nimi (liigiinfo jaoks)' },
      { date: '2026-12-20', ref: 'P208d', kind: 'patch', text: 'Versioonid peidetud Tase 1 kasutajatele' },
      { date: '2026-12-23', ref: 'P211b', kind: 'minor', text: 'Elurikkuse vaatleja nimi salvestub kontole ja on olemas k\u00f5igis sinu seadmetes' },
      { date: '2026-12-23', ref: 'P211c', kind: 'patch', text: 'Vaatleja nimel salvestamise nupp ja kinnitus' },
      { date: '2026-12-24', ref: 'P210b', kind: 'minor', text: 'Uus jaotis Harulduste teated' },
      { date: '2026-12-24', ref: 'P218c', kind: 'minor', text: 'Seaded avanevad n\u00fc\u00fcd Pesast ja telefoni tagasinupp liigub samm-sammult tagasi.' },
      { date: '2026-12-25', ref: 'P221', kind: 'minor', text: 'Kriipsuta n\u00e4htud liigid automaatselt l\u00e4bi: sinu Elurikkuse vaatlused m\u00e4rgivad liigid kaardil ise n\u00e4htuks (Premium).' },
      { date: '2026-12-28', ref: 'P228', kind: 'minor', text: 'Elurikkuse vaatlejale saab lisada teise nime, kui teda on kirja pandud kahel kujul.' },
      { date: '2026-12-28', ref: 'P222d', kind: 'minor', text: 'Kriipsuta n\u00e4htud liigid automaatselt l\u00e4bi: arvesse l\u00e4hevad ka sinu eBirdi vaatlused, kui lisad oma eBirdi nime (Premium).' },
    ],
  },
  {
    id: 'seaded-kasutajad',
    area: 'seaded',
    name: 'Kasutajad',
    changes: [
      { date: '2026-10-07', ref: 'P97d2', kind: 'major', text: 'Kasutajate loend: statistika, otsing ja rollid' },
      { date: '2026-10-07', ref: 'P97d3', kind: 'minor', text: 'Kasutaja leht: rolli ja oleku muutmine' },
      { date: '2026-10-08', ref: 'P97d4', kind: 'minor', text: 'Arvutivaade' },
      { date: '2026-10-08', ref: 'P97e2', kind: 'minor', text: 'Konto blokeerimine' },
    ],
  },
  {
    id: 'seaded-liigid',
    area: 'seaded',
    name: 'Liigid',
    changes: [
      { date: '2026-02-19', ref: 'db8c3aa', kind: 'major', text: 'Avatarihaldur' },
      { date: '2026-02-25', ref: 'df52d55', kind: 'minor', text: 'Liikide lisaandmed' },
      { date: '2026-07-17', ref: 'c5ccbb6', kind: 'minor', text: 'Rariliini seaded: 3+3 kood ja teate m\u00e4rkus' },
      { date: '2026-10-01', ref: 'P89', kind: 'patch', text: 'Rariliini harulduse tase salvestub' },
      { date: '2026-10-06', ref: 'P93c', kind: 'major', text: '\u00dcks leht kahe kaardi jaoks, loendivaade otsingu ja siltidega' },
      { date: '2026-10-07', ref: 'P97c3b', kind: 'minor', text: 'Avatari valik iNaturalistist ja Wikimediast koos litsentsiga' },
      { date: '2026-10-07', ref: 'P97c4a', kind: 'patch', text: 'Foto autori vahem\u00e4lu avatari aadressi j\u00e4rgi' },
      { date: '2026-10-15', ref: 'P132', kind: 'patch', text: 'Harulduse taseme muudatus ei kao p\u00e4rast salvestamist' },
    ],
  },
  {
    id: 'seaded-uudiste-allikad',
    area: 'seaded',
    name: 'Uudiste allikad',
    changes: [
      { date: '2026-02-22', ref: '6f3006c', kind: 'major', text: 'Uudiste allikate haldus' },
      { date: '2026-02-26', ref: '31fbd6b', kind: 'minor', text: 'Klikitavad allikalingid' },
      { date: '2026-10-06', ref: 'P93d', kind: 'major', text: 'Uus leht: allikate lisamine, r\u00fchmad ja l\u00fclitid' },
      { date: '2026-10-07', ref: 'P97b', kind: 'minor', text: 'Allikate aktiivsus 7 ja 30 p\u00e4eva kohta' },
      { date: '2026-10-07', ref: 'P99a', kind: 'patch', text: 'Muutmine ainult administraatorile' },
    ],
  },
  {
    id: 'seaded-diagnostika',
    area: 'seaded',
    name: 'Diagnostika',
    changes: [
      { date: '2026-02-26', ref: 'fdbf146', kind: 'major', text: 'S\u00fcndmuste logi' },
      { date: '2026-10-06', ref: 'P93e', kind: 'major', text: 'Diagnostika leht: teavituste olek ja testteavitus' },
      { date: '2026-10-08', ref: 'P97f3', kind: 'minor', text: 'Tehisintellekti kaart: Claude\'i ja Gemini olek' },
      { date: '2026-10-09', ref: 'P108', kind: 'minor', text: 'Mistral kolmanda mudelina' },
      { date: '2026-10-25', ref: 'P161', kind: 'patch', text: 'Gemini varumudel on kiirem ja t\u00f6\u00f6kindlam' },
      { date: '2026-10-26', ref: 'P161b', kind: 'patch', text: 'Uudiste t\u00f5lge j\u00e4tkub ka siis, kui Gemini p\u00f5himudel on aeglane' },
      { date: '2026-11-13', ref: 'P181d', kind: 'minor', text: 'N\u00e4ha, milline mudel viimati vastas ja mis on ajutiselt vahele j\u00e4etud' },
    ],
  },
  {
    id: 'navigeerimine',
    area: 'rakendus',
    name: 'Navigeerimine',
    changes: [
      { date: '2026-02-19', ref: 'ee15a21', kind: 'major', text: 'Vahelehed ja kaardivalik' },
      { date: '2026-09-18', ref: 'P36', kind: 'patch', text: 'Mobiili vahem\u00e4lu nupp eemaldatud' },
      { date: '2026-09-18', ref: 'P39', kind: 'minor', text: 'Kaardivalik segmentnuppudena' },
      { date: '2026-09-18', ref: 'P40', kind: 'minor', text: 'Kaardivalik h\u00f5ljub kaardi kohal' },
      { date: '2026-09-23', ref: 'P69', kind: 'major', text: 'Uus alumine riba linnuikoonidega' },
      { date: '2026-09-23', ref: 'P70', kind: 'minor', text: 'Telefonis h\u00f5ljuv dokk' },
      { date: '2026-09-23', ref: 'P72', kind: 'patch', text: 'Rakenduse nimi EstBirds' },
      { date: '2026-12-15', ref: 'P203', kind: 'minor', text: 'Rakenduse ikoon vahetub 1. jaanuaril: 2027. aasta lind on peoleo.' },
      { date: '2026-12-15', ref: 'P203b', kind: 'patch', text: 'Brauseri vahekaardi ikoon on \u00fcmmargune.' },
      { date: '2026-12-23', ref: 'P213', kind: 'patch', text: 'Avamisel on ikooni all ka nimi EstBirds' },
      { date: '2026-12-23', ref: 'P214', kind: 'patch', text: 'Aadressiribale ei j\u00e4\u00e4 enam versiooninumbrit ega uudiste m\u00e4rget' },
      { date: '2027-01-01', ref: 'P245', kind: 'patch', text: 'Uue aasta ikoon j\u00f5uab n\u00fc\u00fcd ka juba paigaldatud Androidi rakendusse. Chrome v\u00f5ib paluda uuenduse kinnitada.' },
    ],
  },
  {
    id: 'pesa',
    area: 'rakendus',
    name: 'Pesa',
    changes: [
      { date: '2026-12-24', ref: 'P218c', kind: 'major', text: 'Uus vaheleht Pesa: siit avanevad Seaded ja peagi ka Pesakast.' },
      { date: '2026-12-24', ref: 'P218d', kind: 'minor', text: 'Pesakast: sinu vaatlustest kogutud saavutused, mille iga uus tase koorub munast. Oma vaade on igal aastal ja haruldustel.' },
      { date: '2026-12-24', ref: 'P218d2', kind: 'minor', text: 'Minu liigid maakonniti: kaart ja nimekiri, mitu liiki oled igas maakonnas n\u00e4inud, kokku ja aastate kaupa.' },
      { date: '2026-12-24', ref: 'P218f', kind: 'minor', text: 'Pesakasti haruldused piltidega: sinu k\u00f5ige haruldasem leid, kogu haruldasemate j\u00e4rgi ja mis on veel leidmata.' },
      { date: '2026-12-24', ref: 'P218g', kind: 'patch', text: 'Pesakasti haruldustel on n\u00e4ha, mitu korda oled lindu kokku n\u00e4inud.' },
      { date: '2026-12-25', ref: 'P218h', kind: 'major', text: 'Pesakasti tasemed on n\u00fc\u00fcd linnud p\u00f6ialpoisist merikotkani, aasta vaates on sinu linnuaasta piltidega ja maakonnad on m\u00e4ngukaart.' },
      { date: '2026-12-25', ref: 'P218i', kind: 'minor', text: 'Pesakastis on 28 linnur\u00fchma, iga r\u00fchm n\u00e4itab piltidega, keda sul veel n\u00e4ha on, ja maakonnas on ka kaitsealused liigid nimega.' },
      { date: '2026-12-25', ref: 'P218j', kind: 'minor', text: 'Minu liigid maakonniti n\u00e4itab iga maakonna kohta, keda sul seal veel n\u00e4ha on, ning Lemmiklind \u00fctleb, kes see on, mitu korda ja kus n\u00e4htud.' },
      { date: '2026-12-25', ref: 'P218k', kind: 'minor', text: 'Pesakasti linnupiltidel on haruldastel liikidel m\u00e4rk R, SR v\u00f5i MR nagu kaardil, koos selgitusega.' },
      { date: '2026-12-25', ref: 'P218l', kind: 'patch', text: 'M\u00e4rgid R, SR ja MR on n\u00fc\u00fcd ka Pesakasti haruldustel.' },
      { date: '2026-12-26', ref: 'P218m', kind: 'minor', text: 'Pesakasti Kogumise saavutused r\u00e4\u00e4givad n\u00fc\u00fcd sinu lugu: rekordp\u00e4ev, liikide teekond, vaatlusp\u00e4evade kalender, matkapass, suurim parv ja muud.' },
      { date: '2026-12-26', ref: 'P218n', kind: 'minor', text: 'Pesakasti aastaleht n\u00e4itab vaatlusp\u00e4evi maastikul, v\u00f5idujooksu eelmise aastaga ja nelja aastaaega; Haruldused \u00fctleb, keda praegu otsida, ja paneb leiud riiulile.' },
      { date: '2026-12-26', ref: 'P218o', kind: 'minor', text: 'Pesakasti aasta saavutused r\u00e4\u00e4givad n\u00fc\u00fcd lugu: p\u00e4evade kalender, kuud \u00f6\u00f6taevas, aasta teekond, uued liigid, maikuu ja harulduste aasta.' },
      { date: '2026-12-27', ref: 'P218p', kind: 'minor', text: 'Pesakasti \u201eOtsi praegu\u201c \u00fctleb, mis kuup\u00e4evadel ja mis kuus haruldust k\u00f5ige rohkem n\u00e4hakse.' },
      { date: '2026-12-27', ref: 'P218q', kind: 'minor', text: 'Pesakastis on n\u00fc\u00fcd tiitlid ja kolm uut saavutust: linde kokku, linde \u00fchel p\u00e4eval ja linde aastas. Kokku on 200 taset.' },
      { date: '2026-12-28', ref: 'P228', kind: 'minor', text: 'Pesakast loeb kokku ka teise vaatlejanime vaatlused.' },
      { date: '2026-12-28', ref: 'P228b', kind: 'patch', text: 'Pesakast ei j\u00e4ta enam vaatlusi vahele, kui sulged rakenduse esimese laadimise ajal.' },
      { date: '2026-12-28', ref: 'P218r', kind: 'patch', text: 'Vaatlus, kus lindude arv on 0, ei l\u00e4he enam Pesakastis arvesse. Haruldused aastas tasemed on n\u00fc\u00fcd 1, 5, 15 ja 25 liiki.' },
      { date: '2026-12-28', ref: 'P230', kind: 'minor', text: 'Pesakast loeb n\u00fc\u00fcd ka v\u00e4ga pikad vaatluste nimekirjad l\u00f5puni ja n\u00e4itab, kui kaugel lugemine on ja millal andmed uuenevad. Arvesse l\u00e4hevad Eestis n\u00e4htud linnud.' },
      { date: '2026-12-28', ref: 'P231', kind: 'minor', text: 'Pesakastis on kaks uut taset, Kassikakk ja Suitsup\u00e4\u00e4suke, ning uus tiitel. Harulduste riiul ja aastate \u00fclevaated n\u00e4itavad kogu karj\u00e4\u00e4ri. Eesti liikideks loetakse A-, B- ja C-kategooria linnud.' },
      { date: '2026-12-29', ref: 'P232', kind: 'minor', text: 'Linnur\u00fchma kaart n\u00e4itab m\u00e4rki, kui r\u00fchmast on pool koos ja sinna lisandub uus liik.' },
      { date: '2026-12-29', ref: 'P235', kind: 'minor', text: 'Eesti liikidesse saab ise lisada linde, keda oled n\u00e4inud, aga mille vaatlus j\u00e4i Elurikkusesse sisestamata.' },
      { date: '2026-12-30', ref: 'P236', kind: 'patch', text: 'J\u00e4rgmise taseme tekstis on n\u00fc\u00fcd ka Kassikakk ja Suitsup\u00e4\u00e4suke \u00f5ige nimega.' },
    ],
  },
  {
    id: 'ideed-vead',
    area: 'rakendus',
    name: 'Ideed ja vead',
    changes: [
      { date: '2026-12-27', ref: 'P226d', kind: 'major', text: 'Administraator n\u00e4eb Pesas ideede ja vigade lehte ning saab h\u00e4\u00e4letada. Teistele avaneb see peagi.' },
      { date: '2026-12-27', ref: 'P226e', kind: 'minor', text: 'Saata saab ideid, veateateid kuni kolme pildiga ja kommentaare.' },
      { date: '2026-12-27', ref: 'P226f', kind: 'minor', text: 'Administraator saab vastata, olekut muuta ning ideid ja vigu \u00fchendada, peita ja kustutada.' },
      { date: '2026-12-27', ref: 'P226g', kind: 'minor', text: 'Telefoni tuleb teade, kui sinu idee v\u00f5i veateade saab vastuse, uue oleku v\u00f5i kommentaari. Pesas on n\u00e4ha, mitu uut asja on.' },
      { date: '2026-12-29', ref: 'P226h', kind: 'minor', text: 'Leht on avatud k\u00f5igile, kes on sisse loginud. Juhendis on uus teema.' },
    ],
  },
  {
    id: 'teavitused',
    area: 'rakendus',
    name: 'Teavitused',
    changes: [
      { date: '2026-04-16', ref: '67a844c', kind: 'major', text: 'T\u00f5uketeavitused' },
      { date: '2026-05-22', ref: 'a12e0cb', kind: 'minor', text: 'Rikkalikumad teavitused' },
      { date: '2026-09-02', ref: 'M7.5', kind: 'patch', text: 'Tellimuse salvestamine sisselogitud kasutajale parandatud' },
      { date: '2026-09-17', ref: 'P35', kind: 'minor', text: 'Teavitused parandavad end ise, testteavitus' },
      { date: '2026-09-30', ref: 'P91b', kind: 'patch', text: '\u00dcle 30 uue liigi korraga ei saada teavitusi' },
      { date: '2026-10-08', ref: 'P104b', kind: 'minor', text: 'Teavitus k\u00f5igile tellijatele uue liigi kohta' },
      { date: '2026-11-13', ref: 'P181b', kind: 'patch', text: 'Teavitustellimused salvestatakse turvalise p\u00e4ringu kaudu' },
      { date: '2026-11-13', ref: 'P181e', kind: 'minor', text: 'Haldurile teavitus andmevoogude t\u00f5rgetest' },
      { date: '2026-12-09', ref: 'P196b', kind: 'minor', text: 'Teavitused tulevad n\u00fc\u00fcd serverist: kaarti ei pea avama ja arvesse l\u00e4hevad ka eBirdi vaatlused.' },
      { date: '2026-12-10', ref: 'P196c', kind: 'minor', text: 'Teavitused tulevad ainult nende liikide kohta, millel on teavitus sisse l\u00fclitatud.' },
      { date: '2026-12-16', ref: 'P204d', kind: 'minor', text: 'Aasta linnu esimese t\u00e4navuse vaatluse kohta tuleb teavitus k\u00f5igile.' },
      { date: '2026-12-24', ref: 'P217', kind: 'patch', text: 'Teavitused tulevad n\u00fc\u00fcd ka k\u00e4sitsi lisatud liikide kohta, n\u00e4iteks j\u00e4\u00e4lind ja l\u00f5unatirk.' },
      { date: '2026-12-24', ref: 'P210b', kind: 'minor', text: 'Harulduste teated (Premium): Eestile uus liik, mega- ja superharuldused ning haruldused naabermaades. Teavitusel on linnu pilt. Teavituste v\u00e4ljal\u00fclitamine j\u00e4\u00e4b n\u00fc\u00fcd kehtima.' },
      { date: '2026-12-24', ref: 'P210e', kind: 'patch', text: 'Rakenduse uuendamisel eemaldatakse seadme vana teavitustellimus, et teated ei tuleks topelt.' },
      { date: '2026-12-24', ref: 'P219', kind: 'minor', text: 'Harulduse teavitus avab leiu lehe t\u00e4isekraanil.' },
    ],
  },
  {
    id: 'offline',
    area: 'rakendus',
    name: 'V\u00f5rguta kasutus',
    changes: [
      { date: '2026-11-14', ref: 'P183', kind: 'major', text: 'Rakendus ja kaardid avanevad ka v\u00f5rguta, aeglase \u00fchendusega kiiremini' },
      { date: '2026-11-14', ref: 'P183c', kind: 'minor', text: 'Viimased Elurikkuse vaatlused on kaardil n\u00e4ha ka v\u00f5rguta' },
      { date: '2026-11-14', ref: 'P183b', kind: 'patch', text: 'Kaardivalik on n\u00e4ha ka v\u00f5rguta' },
      { date: '2026-11-14', ref: 'P183d', kind: 'patch', text: 'N\u00f5elaga kinnitatud vaatlused on kaardil n\u00e4ha ka v\u00f5rguta' },
      { date: '2026-11-14', ref: 'P183e', kind: 'patch', text: 'Kaardid t\u00f6\u00f6tavad v\u00f5rguta ka kohe p\u00e4rast vahem\u00e4lu t\u00fchjendamist' },
      { date: '2026-11-14', ref: 'P183f', kind: 'patch', text: 'V\u00e4rskenda-nupp ei kustuta enam v\u00f5rguta kasutamiseks salvestatud andmeid' },
      { date: '2026-11-14', ref: 'P183g', kind: 'minor', text: 'Uudised, \u00dcritused ja \u00dclevaade n\u00e4itavad v\u00f5rguta viimati laaditud andmeid' },
      { date: '2026-11-14', ref: 'P183h', kind: 'minor', text: 'V\u00f5rguta suurendades n\u00e4itab kaart halli ala asemel udusemat aluskaarti' },
      { date: '2026-11-14', ref: 'P183i', kind: 'patch', text: 'Naabermaade rarid on n\u00e4ha ka v\u00f5rguta' },
      { date: '2026-12-25', ref: 'P215', kind: 'patch', text: 'Rakendus avaneb kiiremini; uus versioon ilmub j\u00e4rgmisel avamisel' },
    ],
  },
];

/** Changes with their derived version, oldest first. */
export function versionHistory(feature: Feature): VersionedChange[] {
  let major = 0;
  let minor = 0;
  let patch = 0;
  return feature.changes.map((change, index) => {
    if (index === 0) {
      major = 1;
      minor = 0;
      patch = 0;
    } else if (change.kind === 'major') {
      major += 1;
      minor = 0;
      patch = 0;
    } else if (change.kind === 'minor') {
      minor += 1;
      patch = 0;
    } else {
      patch += 1;
    }
    return { ...change, version: `${major}.${minor}.${patch}` };
  });
}

export function currentVersion(feature: Feature): string {
  const history = versionHistory(feature);
  return history.length > 0 ? history[history.length - 1].version : '0.0.0';
}

export function lastChanged(feature: Feature): string {
  const last = feature.changes[feature.changes.length - 1];
  return last ? last.date : '';
}

export function getFeature(id: FeatureId): Feature | undefined {
  return FEATURES.find((feature) => feature.id === id);
}

export function featureVersionById(id: FeatureId): string {
  const feature = getFeature(id);
  return feature ? currentVersion(feature) : '';
}

/** Compact "id:version,id:version" list passed to the map iframes as ?fv=. */
export function featureVersionParam(ids: readonly FeatureId[]): string {
  return ids
    .map((id) => {
      const version = featureVersionById(id);
      return version ? `${id}:${version}` : '';
    })
    .filter((part) => part.length > 0)
    .join(',');
}
