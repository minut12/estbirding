// src/features/sightings/sightingText.ts
// P227e: Estonian texts of "Lisa vaatlus lingist". Pure functions.
import type { Choice, Place, Sighting } from './sightingsApi';

export const T = {
  title: 'Lisa vaatlus lingist',
  intro: 'Kleebi Facebooki v\u00f5i Instagrami postituse link. Enne kaardile lisamist kontrollid andmed \u00fcle.',
  link: 'Postituse link',
  read: 'Loe postitust',
  addShot: 'Lisa ekraanipilt',
  pasteText: 'Kleebi tekst',
  added: 'Lisatud vaatlused',
  linkFirst: 'Kleebi k\u00f5igepealt postituse link.',
  linkUnknown: 'See ei ole Facebooki ega Instagrami postituse link.',
  failed: 'Midagi l\u00e4ks valesti. Kontrolli internetti ja proovi uuesti.',
  noAccess: 'Vaatlusi saavad lisada ainult adminid.',
  badShot: 'Seda pilti ei saanud avada. Proovi teist pilti.',
  reading: 'Loen postitust',
  readingPlain: 'Loen andmeid',
  stepOpen: 'Avan postituse',
  stepShot: 'Avan ekraanipildi',
  stepRead: 'Loen teksti ja vaatan pilti',
  stepText: 'Loen teksti',
  stepPlace: 'Otsin kohta kaardilt',
  privacy: 'Postitaja nime ja pilti ei salvestata.',
  refused: 'Postitust ei saanud lugeda',
  refusedLogin: 'Postitust ei n\u00e4idata sisse logimata. See v\u00f5ib olla kinnises grupis v\u00f5i kustutatud.',
  refusedOther: 'Postituse avamine eba\u00f5nnestus. Proovi hiljem uuesti v\u00f5i lisa andmed teisiti.',
  shotHint: 'V\u00f5ta pildile ka kommentaarid. Pilti kasutatakse \u00fcks kord ja seda ei salvestata.',
  textTitle: 'Kleebi postituse tekst',
  textHint: 'Kopeeri tekst postitusest siia.',
  textLabel: 'Postituse tekst',
  readText: 'Loe teksti',
  manual: 'T\u00e4ida ise',
  manualHint: 'Liik, kuup\u00e4ev ja koht.',
  exists: 'See postitus on juba lisatud',
  openIt: 'Ava vaatlus',
  another: 'Lisa teine link',
  check: 'Kontrolli ja lisa',
  edit: 'Muuda vaatlust',
  openPost: 'Ava postitus',
  species: 'Liik',
  pickSpecies: 'Vali liik',
  pickHint: 'Liik ei ole kindel. Vali \u00f5ige v\u00f5i otsi teine liik.',
  manualPick: 'Otsi liik nime j\u00e4rgi.',
  changePick: 'Vali teine liik v\u00f5i otsi nime j\u00e4rgi.',
  noChoice: 'Postitusest ei selgunud, mis liik see on.',
  sure: 'Liik on postituse j\u00e4rgi selge',
  other: 'Muu liik\u2026',
  unknownSpecies: 'Seda liiki EstBirds ei tunne.',
  noSuch: 'Sellise nimega liiki ei ole.',
  info: 'Liigiinfo',
  change: 'Muuda',
  date: 'Kuup\u00e4ev',
  dateText: 'Kirjas postituses',
  datePost: 'Postituse p\u00e4ev',
  dateMissing: 'Postitusest ei selgunud',
  count: 'Mitu lindu',
  place: 'Koht',
  placeHint: 'Asula, vald, maakond v\u00f5i avalik koht',
  search: 'Otsi',
  searching: 'Otsin\u2026',
  noPlace: 'Sellist kohta kaardil ei ole. Proovi l\u00e4himat asulat.',
  mapDown: 'Kaardiotsing praegu ei vasta. Proovi natukese aja p\u00e4rast uuesti.',
  pickPlace: 'Vali \u00f5ige koht',
  note: 'M\u00e4rkus',
  noteHint: 'L\u00fchike m\u00e4rkus oma s\u00f5nadega',
  save: 'Lisa kaardile',
  saveNoPlace: 'Lisa nimekirja',
  saveEdit: 'Salvesta',
  saving: 'Salvestan\u2026',
  needSpecies: 'Vali enne liik',
  needDate: 'Vali enne kuup\u00e4ev',
  needCount: 'Paranda lindude arv',
  needPlace: 'Otsi enne koht',
  saved: 'Vaatlus on lisatud',
  savedEdit: 'Muudatus on salvestatud',
  deleted: 'Vaatlus on kustutatud',
  cancel: 'Loobu',
  back: 'Tagasi',
  close: 'Sulge',
  retry: 'Proovi uuesti',
  loading: 'Laadin\u2026',
  empty: 'Lisatud vaatlusi veel ei ole.',
  delete: 'Kustuta',
  deleteAsk: 'Kas kustutada see vaatlus?',
  sameBird: 'on sama lind.',
  sameAsk: 'Kas peidan selle markeri?',
  hide: 'Peida marker',
  keep: 'J\u00e4ta alles',
  showAgain: 'N\u00e4ita j\u00e4lle kaardil',
  photo: 'Foto',
  marks: 'Tunnused',
  noInfo: 'Selle liigi kirjeldust pole veel lisatud.',
  noBird: 'Postitus ei tundu olevat linnuvaatlus.',
  abroad: 'Postituse j\u00e4rgi ei ole see lind Eestis. Siia saab lisada ainult Eesti vaatlusi.',
  noPicture: 'Postituse pilti ei saanud vaadata. Andmed on ainult teksti p\u00f5hjal.',
  noAi: 'Andmeid ei saanud automaatselt lugeda. T\u00e4ida vorm ise.',
  textBy: 'Tekst: eBird.org, masint\u00f5lge',
  textByEn: 'Tekst: eBird.org (inglise keeles)',
} as const;

const IN_MONTH = ['Jaanuaris', 'Veebruaris', 'M\u00e4rtsis', 'Aprillis', 'Mais', 'Juunis', 'Juulis', 'Augustis', 'Septembris', 'Oktoobris', 'Novembris', 'Detsembris'];
const UNTIL_MONTH = ['jaanuarini', 'veebruarini', 'm\u00e4rtsini', 'aprillini', 'maini', 'juunini', 'juulini', 'augustini', 'septembrini', 'oktoobrini', 'novembrini', 'detsembrini'];
const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];

/** 2026-12-25 -> 25.12.2026 */
export function dayText(iso: string): string {
  const [y, m, d] = parts(iso);
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}

/** How often the bird is recorded at that time of year. */
export function seasonText(choice: Pick<Choice, 'month'>, iso: string): string {
  const month = IN_MONTH[parts(iso)[1] - 1];
  return choice.month > 0
    ? `${month} ${choice.month} ${choice.month === 1 ? 'vaatlus' : 'vaatlust'} alates 2023. aastast.`
    : `${month} pole alates 2023. aastast \u00fchtegi vaatlust.`;
}

/** Viljandi maakond -> Viljandimaa */
export const countyText = (county: string): string => county.replace(/ maakond$/, 'maa');

/** What stands in the place field. */
export const placeName = (p: Place): string => (p.kind === 'county' && p.county ? countyText(p.county) : p.text ?? '');

/** What the map will show for this place. */
export function placeText(p: Place): string {
  const where = p.county && p.kind !== 'county' ? ` (${countyText(p.county)})` : '';
  switch (p.kind) {
    case 'exact': return `Avalik koht${where}. Kaardile tuleb t\u00e4pne punkt.`;
    case 'village': return `Kaardile tuleb ring selle koha \u00fcmber${where}.`;
    case 'municipality': return `Kaardile tuleb kogu valda kattev ring${where}.`;
    case 'county': return 'Teada on ainult maakond. Kaardile tuleb kogu maakonda kattev ring.';
    case 'none': return 'Ilma kohata markerit kaardile ei tule. Vaatlus j\u00e4\u00e4b nimekirja.';
  }
}

/** The place that the post names is not on the map, so the ring shows the county. */
export const roughText = (place: string): string => `Kohta \u201e${place}\u201c kaardilt ei leitud.`;

export const placeOf = (s: Sighting): Place => ({ kind: s.place_kind, text: s.place, county: s.county, lat: s.lat, lon: s.lon, radius: s.radius });
/** 25.12.2026, Viljandimaa */
export const lineOf = (s: Sighting): string => [dayText(s.date), placeName(placeOf(s))].filter(Boolean).join(', ');

/** The state of the marker. */
export function statusText(s: Pick<Sighting, 'status' | 'until'>): string {
  const [, m, d] = parts(s.until);
  switch (s.status) {
    case 'map': return `Kaardil kuni ${d}. ${UNTIL_MONTH[m - 1]}`;
    case 'hidden': return 'Marker on peidetud';
    case 'old': return 'Pole enam kaardil';
    case 'no_place': return 'Koht pole teada, kaardil ei ole';
  }
}
