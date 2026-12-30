// src/features/pesa/pesakastTexts.ts
// P218d: every Estonian text of Pesakast. Letters are \u escapes (added lines in src stay ASCII).
import { COUNTY_MAP } from './countyMap';
import type { Race } from './yearMath';
import { COUNTY_LEVELS, isReading, isWhole, type Achievement, type AchievementId, type PesakastData, type Rarity, type YearDay } from './pesakastData';

export const LEVEL_NAMES = ['P\u00f6ialpoiss', 'Paskn\u00e4\u00e4r', 'Ronk', 'Merikotkas', 'Kassikakk', 'Suitsup\u00e4\u00e4suke'] as const;
export const LEVEL_FACTS = ['Eesti v\u00e4ikseim lind', 'Metsa valvur', 'Eesti suurim v\u00e4rvuline', 'Eesti suurim r\u00f6\u00f6vlind', 'Eesti suurim kakk', 'Eesti rahvuslind'] as const;

export const T = {
  title: 'Pesakast',
  subspecies: 'Alamliik',
  newOne: 'Uus liik',
  ownAdd: 'Lisa n\u00e4htud liike',
  ownAddText: 'Oled lindu n\u00e4inud, aga vaatlus j\u00e4i sisestamata? Lisa ta siia.',
  ownTitle: 'Enda lisatud',
  ownEdit: 'Muuda',
  ownDelete: 'Kustuta',
  ownFailed: 'Muudatust ei saanud salvestada. Kontrolli \u00fchendust ja proovi uuesti.',
  ownPick: 'Vali linnud',
  ownPickText: 'Vali linnud, keda oled Eestis n\u00e4inud.',
  ownSearch: 'Otsi liiki',
  ownNothing: 'Sellist lindu siin ei ole. V\u00f5ib-olla on ta sul juba n\u00e4htud.',
  ownWhen: 'Millal n\u00e4gid?',
  ownWhenText: 'Pane iga linnu juurde kuup\u00e4ev v\u00f5i v\u00e4hemalt aasta.',
  ownDay: 'Kuup\u00e4ev',
  ownYear: 'Ainult aasta',
  ownPickYear: 'Vali aasta',
  ownSameYear: 'K\u00f5igile sama aasta',
  ownCounts: 'Enda lisatud liigid l\u00e4hevad arvesse Eesti liikides, linnur\u00fchmades, kaitsealustes liikides ja haruldustes.',
  ownBack: 'Tagasi',
  newMany: 'Uued liigid',
  subspeciesText: 'Mustvares on varese alamliik ja l\u00e4heb liikide arvus varese alla.',
  back: 'Tagasi Pessa',
  toMap: 'Kaardile',
  close: 'Sulge',
  retry: 'Proovi uuesti',
  career: 'Karj\u00e4\u00e4r',
  rarities: 'Haruldused',
  collecting: 'Kogumine',
  groups: 'Linnur\u00fchmad',
  groupsText: 'Iga Eesti linnuliik kuulub \u00fchte r\u00fchma.',
  yearly: 'Aasta saavutused',
  foundRarities: 'Leitud haruldused',
  rarest: 'Sinu k\u00f5ige haruldasem leid',
  rarestText: 'Eestis on seda lindu kirja pannud',
  collection: 'Sinu kogu',
  rarestFirst: 'Haruldasemad ees',
  newestFirst: 'Uuemad ees',
  observersInEstonia: 'Vaatlejaid Eestis',
  under100: 'alla 100',
  under200: 'alla 200',
  under300: 'alla 300',
  from300: '300 ja rohkem',
  countsFailed: 'Vaatlejate arvu ei saanud laadida.',
  missingText: 'Neid haruldusi on Eestis k\u00f5ige rohkem n\u00e4htud, aga sina veel mitte.',
  firstSeen: 'Esimest korda n\u00e4htud',
  county: 'Maakond',
  timesSeen: 'N\u00e4htud kokku',
  daysSeen: 'Vaatlusp\u00e4evi',
  photo: 'Foto:',
  noRarities: 'Haruldasi linde sinu vaatlustes veel ei ole.',
  prevYear: 'Eelmine aasta',
  nextYear: 'J\u00e4rgmine aasta',
  seen: 'N\u00e4htud',
  missing: 'Veel leidmata',
  unseen: 'Veel n\u00e4gemata',
  speciesLoading: 'Loeme liikide nimekirja \u2026',
  speciesFailed: 'Liikide nimekirja ei saanud laadida.',
  anyCounts: 'Loeb iga liik, mida sa pole veel n\u00e4inud.',
  commonFirst: 'Eespool on need, keda Eestis k\u00f5ige rohkem n\u00e4hakse.',
  countyUnseen: 'Teised on neid siin n\u00e4inud, sina veel mitte. Eespool on k\u00f5ige tavalisemad.',
  rarityLevel: { rare: 'Haruldane', super: 'V\u00e4ga haruldane', mega: 'Peaaegu v\u00f5imatu leida' },
  marks: 'M\u00e4rgid',
  countyNothing: 'Uusi liike meil siin praegu n\u00e4idata ei ole.',
  favouritePlaces: 'Kus n\u00e4htud',
  unknownCounty: 'Maakond teadmata',
  levels: 'Tasemed',
  toNext: 'j\u00e4rgmise tasemeni',
  recordDay: 'Sinu rekordp\u00e4ev',
  dayRarest: 'P\u00e4eva haruldasem lind',
  firstThen: 'N\u00e4gid seda siis esimest korda.',
  recordPath: 'Rekordi teekond',
  dayBirds: 'Selle p\u00e4eva linnud',
  dayBirdsText: 'Eespool on need, keda Eestis k\u00f5ige harvem n\u00e4hakse.',
  otherDays: 'Teised head p\u00e4evad',
  yourPath: 'Sinu teekond',
  newest: 'k\u00f5ige uuem',
  whoNext: 'Kes see on?',
  calendar: 'Sinu kalender',
  calendarText: 'Vaatlusp\u00e4evad aastate ja kuude kaupa.',
  yearHead: 'Aasta',
  busyWeekday: 'K\u00f5ige usinam n\u00e4dalap\u00e4ev',
  busyMonth: 'K\u00f5ige usinam kuu',
  streak: 'Pikim seeria',
  passport: 'Sinu matkapass',
  firstStamp: 'Esimene tempel',
  lastStamp: 'Viimane tempel',
  stampWaits: 'ootab',
  openCounties: 'Ava maakondade kaart',
  podiumText: 'Nime all on lind, keda oled seal k\u00f5ige rohkematel p\u00e4evadel n\u00e4inud.',
  largestFlock: 'Sinu suurim parv',
  largerFlocks: 'Suuremad parved',
  byMonth: 'Kuude kaupa',
  winterBird: 'K\u00f5ige truum talvelind',
  winterOnly: 'Ainult talvel n\u00e4htud',
  winterOnlyText: 'Neid pole sa muul ajal kohanud.',
  onSaaremaa: 'Saaremaal',
  onBoth: 'm\u00f5lemal saarel',
  onHiiumaa: 'Hiiumaal',
  islandOnly: 'Ainult saartelt',
  islandOnlyText: 'Neid liike pole sa mandril n\u00e4inud.',
  inRow: 'j\u00e4rjest',
  bestYear: 'parimal aastal',
  yearFirst: 'Aasta esimene lind',
  yearFirstText: 'Kui n\u00e4gid esimesel p\u00e4eval mitut liiki, on siin neist \u00fcks.',
  perDay: '\u00fchel p\u00e4eval keskmiselt',
  byYear: 'Aastate kaupa',
  busyDays: 'K\u00f5ige tihedamad p\u00e4evad',
  mostInRow: 'p\u00e4eva j\u00e4rjest, k\u00f5ige rohkem',
  yearCalendar: 'Sinu aasta kalender',
  yearCalendarText: 'Iga ruut on \u00fcks p\u00e4ev. Number n\u00e4itab vaatlusp\u00e4evi.',
  few: '1\u20133 liiki',
  some: '4\u20137',
  many: '8 ja rohkem',
  longestBreak: 'Pikim vaheaeg',
  yourMonths: 'Sinu kuud',
  moonText: 'Mida t\u00e4iem kuu, seda rohkem liike.',
  dark: 'pime',
  ahead: 'ees',
  missedMonths: 'Vahele j\u00e4\u00e4nud kuud',
  missedMonthsText: 'Nii palju liike oled neis kuudes varem n\u00e4inud.',
  yearPath: 'Aasta teekond',
  youAreHere: 'Siin oled praegu',
  yearEnded: 'Selle arvuga aasta l\u00f5ppes',
  mostAdded: 'K\u00f5ige rohkem lisa \u00fche p\u00e4evaga',
  mostAddedText: 'Liigid, mida sa polnud sel aastal veel n\u00e4inud.',
  yearFirstDay: 'Aasta esimene vaatlusp\u00e4ev',
  yearBestDay: 'Aasta parim p\u00e4ev',
  newestBird: 'K\u00f5ige uuem',
  newThisYear: 'Sel aastal uued',
  whenNew: 'Millal uued tulid',
  yourMay: 'Sinu mai',
  mayText: 'Kuup\u00e4eva all on liikide arv.',
  mayFirst: 'Mais esimest korda elus',
  mayByYear: 'Mai aastate kaupa',
  yearRarest: 'Aasta k\u00f5ige haruldasem',
  rarityYear: 'Sinu harulduste aasta',
  yourTitle: 'Sinu tiitel',
  titleText: 'Iga tase viib sind edasi. Koos uue tiitliga saab k\u00fcbar uue sule.',
  titleYear: 'Aastavahetusel tiitel ei kao: aasta saavutustest loeb sinu parim aasta.',
  titleHere: 'Siin oled praegu',
  titleGot: 'K\u00e4es',
  titleTop: 'K\u00f5rgeim tiitel on k\u00e4es',
  mostBirds: 'Keda k\u00f5ige rohkem',
  birdsMove: 'Millal linnud liiguvad',
  birdsMoveText: 'Linde kuude kaupa, k\u00f5ik aastad kokku.',
  birdMonths: 'Linde kuude kaupa',
  perRecord: '\u00fches vaatluses keskmiselt',
  whoWasThere: 'Kes sel p\u00e4eval olid',
  otherBigDays: 'Teised suured p\u00e4evad',
  yearCrowds: 'Aasta suurimad hulgad',
  onBestDay: 'parimal p\u00e4eval',
  claim: 'V\u00f5ta vastu',
  claimAll: 'V\u00f5ta k\u00f5ik vastu',
  eggReady: 'Muna on valmis!',
  eggTap: 'Koputa munale, et see kooruks.',
  eggSoon: 'Kohe koorub \u2026',
  hatched: 'Koorus!',
  nextEgg: 'J\u00e4rgmine muna',
  toNestbox: 'Pesakasti',
  allHatched: 'K\u00f5ik munad on koorunud',
  allHatchedText: 'Uued saavutused on sinu pesakastis.',
  claimFailed: 'Salvestamine ei \u00f5nnestunud. Kontrolli \u00fchendust ja proovi uuesti.',
  claimLoading: 'Vaatlusi alles loetakse. Proovi m\u00f5ne hetke p\u00e4rast uuesti.',
  claimChanged: 'Vaatlused on vahepeal muutunud. Loeme need uuesti.',
  eggWaiting: 'Muna ootab',
  hubFailed: 'Andmeid ei saanud laadida.',
  reading: 'Loeme sinu vaatlusi Elurikkusest. Munad ilmuvad, kui k\u00f5ik on loetud.',
  readingFirst: 'Loeme sinu vaatlusi Elurikkusest. Esimesel korral v\u00f5ib see v\u00f5tta m\u00f5ne minuti.',
  slow: 'Elurikkus vastab praegu aeglaselt.',
  failed: 'Pesakasti ei saanud avada. Kontrolli \u00fchendust ja proovi uuesti.',
  refreshFailed: 'Uuendamine ei \u00f5nnestunud. N\u00e4ed viimati loetud andmeid.',
  noAnswer: 'Elurikkus ei vastanud. Proovi hiljem uuesti.',
  elurikkusFailed: 'Elurikkus ei vastanud. N\u00e4ed viimati loetud vaatlusi.',
  partial: 'Osa vaatlusi j\u00e4i Elurikkusest lugemata, seega v\u00f5ivad arvud olla v\u00e4iksemad.',
  nameTitle: 'Lisa oma Elurikkuse vaatleja nimi',
  nameText: 'Pesakast loeb sinu vaatlused Elurikkusest ja teeb neist saavutused. Kirjuta nimi t\u00e4pselt nii, nagu see on Elurikkuses. Tulemusi n\u00e4ed ainult sina.',
  nameCheckTitle: 'Kontrolli vaatleja nime',
  nameNotFound: 'Elurikkusest ei leitud selle nimega \u00fchtegi vaatlust. Kirjuta nimi t\u00e4pselt nii, nagu see on Elurikkuses, ka suured ja v\u00e4ikesed t\u00e4hed.',
  nameInvalid: 'See nimi ei sobi. Kirjuta oma ees- ja perekonnanimi nii, nagu need on Elurikkuses.',
  nameLabel: 'Vaatleja nimi',
  namePlaceholder: 'Eesnimi Perekonnanimi',
  save: 'Salvesta',
  saving: 'Salvestan \u2026',
  saveFailed: 'Nime ei saanud salvestada. Kontrolli \u00fchendust ja proovi uuesti.',
  lockTitle: 'Pesakast on Premiumi osa',
  lockBody: 'Pesakast kogub sinu Elurikkuse vaatlustest saavutusi ja n\u00e4itab sinu liike maakonniti.',
  hubLocked: 'Sinu saavutused. Avaneb Premiumiga.',
  hubNoName: 'Lisa oma vaatleja nimi ja hakka saavutusi koguma.',
  hubCheckName: 'Kontrolli oma vaatleja nime.',
  hubReading: 'Loeme sinu vaatlusi \u2026',
  counties: 'Minu liigid maakonniti',
  countiesMap: 'Eesti maakonnad, iga\u00fchel sinu liikide arv',
  countiesLocked: 'Avaneb Premiumiga',
  countiesNoName: 'Vajab vaatleja nime',
  countiesNameFirst: 'Lisa oma vaatleja nimi, siis n\u00e4ed siin oma liike.',
  nameOpen: 'Vaatleja nimi',
  countiesPlain: 'Kaart ja nimekiri',
  goBack: 'Tagasi',
  mapSource: 'Kaardi piirid:',
  hubPlain: 'Sinu saavutused.',
  birdYear: 'Sinu linnuaasta',
  noYear: 'Sel aastal sul vaatlusi ei ole.',
  landscapeText: 'Iga lind postil on \u00fcks vaatlusp\u00e4ev. Mida k\u00f5rgem post, seda rohkem liike.',
  landscapeMonths: 'Pildi all on liikide arv kuude kaupa.',
  newDay: 'N\u00e4gid uut liiki',
  plainDay: 'Vaatlusp\u00e4ev',
  race: 'V\u00f5idujooks iseendaga',
  rarestOfYear: 'K\u00f5ige haruldasem',
  flockOfYear: 'Suurim parv',
  seasons: 'Neli aastaaega',
  seasonNames: { talv: 'Talv', kevad: 'Kevad', suvi: 'Suvi', sygis: 'S\u00fcgis' },
  lookNow: 'Otsi praegu',
  lookNowText: 'Neid haruldusi pole sa veel n\u00e4inud, aga Eestis v\u00f5ib neid praegu kohata. Kuup\u00e4evad n\u00e4itavad, millal neid l\u00e4hima kuu jooksul k\u00f5ige sagedamini n\u00e4hakse.',
  mostSeen: 'K\u00f5ige rohkem n\u00e4htud',
  bestMonth: 'Aasta parim kuu on',
  lookLoading: 'Vaatame, keda praegu otsida \u2026',
  rarityFound: ['haruldus leitud', 'haruldust leitud'],
  notFound: 'veel leidmata',
  shelf: 'Harulduste riiul',
  shelfText: 'Mis aastal sa iga harulduse esimest korda leidsid.',
  bestDay: 'Parim p\u00e4ev',
  yearBird: 'Aasta lind',
  firstEver: 'Esimest korda elus',
  firstEverText: 'Liigid, mida sa polnud enne seda aastat kunagi n\u00e4inud.',
  showLess: 'N\u00e4ita v\u00e4hem',
  discovered: 'Avastatud maakonnad',
  nearest: 'K\u00f5ige l\u00e4hemal',
  countyLevels: 'Maakonna tasemed',
  yourCounties: 'Sinu maakonnad',
  undiscovered: 'Avastamata',
  undiscoveredText: 'Esimene lind toob siia p\u00f6ialpoisi.',
  firstHere: 'Esimest korda siin',
  topHere: 'K\u00f5ige sagedasem lind',
  onlyHere: 'Ainult siit',
  onlyHereText: 'Neid liike pole sa mujal Eestis n\u00e4inud.',
} as const;

const SPECIES: Unit = ['liik', 'liiki'];
const BIRDS: Unit = ['lind', 'lindu'];
const DAYS: Unit = ['p\u00e4ev', 'p\u00e4eva'];
type Unit = readonly [one: string, many: string];

// \u00ad = a place where a long name may break on a phone.
const INFO: Record<AchievementId, { name: string; unit: Unit; text: string }> = {
  liigid: { name: 'Eesti liigid', unit: SPECIES, text: 'Mitu linnuliiki oled Eestis n\u00e4inud.' },
  vaatlused: { name: 'Vaatlused kokku', unit: ['vaatlus', 'vaatlust'], text: 'K\u00f5ik sinu linnuvaatlused Elurikkuses.' },
  paevad: { name: 'Vaatlus\u00adp\u00e4evad', unit: DAYS, text: 'Mitmel p\u00e4eval oled vaatlusi kirja pannud.' },
  yhelpaeval: { name: 'Liigid \u00fchel p\u00e4eval', unit: SPECIES, text: 'K\u00f5ige rohkem liike \u00fche p\u00e4evaga.' },
  isendid: { name: 'Linde kokku', unit: BIRDS, text: 'K\u00f5ik linnud, keda oled Elurikkusesse kirja pannud.' },
  isendipaev: { name: 'Linde \u00fchel p\u00e4eval', unit: BIRDS, text: 'K\u00f5ige rohkem linde \u00fche p\u00e4evaga.' },
  aastaisendid: { name: 'Linde aastas', unit: BIRDS, text: 'K\u00f5ik linnud, keda sel aastal kirja panid.' },
  maakonnas: { name: 'Liigid \u00fches maakonnas', unit: SPECIES, text: 'K\u00f5ige rohkem liike \u00fches maakonnas.' },
  ringreis: { name: 'Ringreis Eestis', unit: ['maakond', 'maakonda'], text: 'Mitmes maakonnas oled linde vaadelnud.' },
  aastad: { name: 'Aastaid j\u00e4rjest', unit: ['aasta', 'aastat'], text: 'Mitu aastat j\u00e4rjest oled vaatlusi teinud.' },
  talv: { name: 'Talvised liigid', unit: SPECIES, text: 'Detsembris, jaanuaris ja veebruaris n\u00e4htud liigid.' },
  saared: { name: 'Saarte liigid', unit: SPECIES, text: 'Saaremaal ja Hiiumaal n\u00e4htud liigid.' },
  parv: { name: 'Suurim parv', unit: ['isend', 'isendit'], text: 'K\u00f5ige rohkem isendeid \u00fches vaatluses.' },
  lemmik: { name: 'Lemmiklind', unit: ['kord', 'korda'], text: 'K\u00f5ige sagedamini kirja pandud lind.' },
  rahnid: { name: 'R\u00e4hnid', unit: SPECIES, text: 'Eestis pesitseb \u00fcheksa r\u00e4hniliiki.' },
  kakud: { name: 'Kakud', unit: SPECIES, text: 'Mitu kakuliiki oled n\u00e4inud v\u00f5i kuulnud.' },
  roov: { name: 'R\u00f6\u00f6vlinnud', unit: SPECIES, text: 'Kotkad, kullid, viud, loorkullid ja pistrikud.' },
  hanelised: { name: 'Hanelised', unit: SPECIES, text: 'Haned, lagled, luiged, pardid ja kosklad.' },
  kahlajad: { name: 'Kahlajad', unit: SPECIES, text: 'Tildrid, r\u00fcdid, t\u00fcllid, koovitajad ja teised.' },
  rastad: { name: 'R\u00e4stad', unit: SPECIES, text: 'Eestis pesitseb kuus r\u00e4staliiki.' },
  kanalised: { name: 'Kanalised', unit: SPECIES, text: 'Metsis, teder, laanep\u00fc\u00fc ja teised.' },
  putid: { name: 'P\u00fctid ja kaurid', unit: SPECIES, text: 'Tuttp\u00fctt, j\u00e4rvekaur ja teised.' },
  merelinnud: { name: 'Merelinnud', unit: SPECIES, text: 'Kormoran, alk, tirk, \u00e4nnid ja teised.' },
  haigrud: { name: 'Haigrud ja kured', unit: SPECIES, text: 'Haigrud, h\u00fc\u00fcp, toonekured ja sookurg.' },
  ruiklased: { name: 'Ruiklased', unit: SPECIES, text: 'Rukkir\u00e4\u00e4k, rooruik, lauk, tait ja huigud.' },
  kajakad: { name: 'Kajakad', unit: SPECIES, text: 'Naerukajakas, kalakajakas ja teised.' },
  tiirud: { name: 'Tiirud', unit: SPECIES, text: 'Tiirud ja viired.' },
  tuvid: { name: 'Tuvid ja k\u00e4gu', unit: SPECIES, text: 'Tuvid, turteltuvid ja k\u00e4gu.' },
  paasud: { name: 'P\u00e4\u00e4sud ja piiritajad', unit: SPECIES, text: 'P\u00e4\u00e4sukesed, piiritaja ja \u00f6\u00f6sorr.' },
  jaalind: { name: 'J\u00e4\u00e4lind, vaenuk\u00e4gu jt', unit: SPECIES, text: 'J\u00e4\u00e4lind, vaenuk\u00e4gu, siniraag ja mesilasen\u00e4pp.' },
  lookesed: { name: 'L\u00f5okesed', unit: SPECIES, text: 'P\u00f5ldl\u00f5oke, n\u00f5mmel\u00f5oke ja teised l\u00f5okesed.' },
  vastrikud: { name: 'V\u00e4strikud ja kiurud', unit: SPECIES, text: 'Linav\u00e4strik, h\u00e4nilane, metskiur ja teised.' },
  kablik: { name: 'K\u00e4blik, porr jt', unit: SPECIES, text: 'K\u00e4blik, porr, puukoristaja, vesipapp ja raadid.' },
  karbsenaplased: { name: 'K\u00e4rbse\u00adn\u00e4plased', unit: SPECIES, text: 'K\u00e4rbsen\u00e4pid, punarind, \u00f6\u00f6bik, t\u00e4ksid ja lepalinnud.' },
  roolinnud: { name: 'Roolinnud', unit: SPECIES, text: 'Roolinnud, ritsiklinnud ja k\u00e4osulane.' },
  lehelinnud: { name: 'Lehe- ja p\u00f5\u00f5sa\u00adlinnud', unit: SPECIES, text: 'Lehelinnud, p\u00f5\u00f5salinnud ja p\u00f6ialpoisid.' },
  tihased: { name: 'Tihased', unit: SPECIES, text: 'Tihased, sabatihane, kukkurtihane ja roohabekas.' },
  ogijad: { name: '\u00d5gijad', unit: SPECIES, text: 'Hall\u00f5gija, punaselg-\u00f5gija ja teised.' },
  vareslased: { name: 'Vareslased', unit: SPECIES, text: 'Varesed, hakk, harakas, paskn\u00e4\u00e4r ja m\u00e4nsak.' },
  kuldnokad: { name: 'Kuldnokad ja peoleo', unit: SPECIES, text: 'Kuldnokk, roosa-kuldnokk, peoleo ja siidisaba.' },
  vindid: { name: 'Vindid ja varblased', unit: SPECIES, text: 'Vindid, leevikesed, k\u00e4bilinnud ja varblased.' },
  tsiitsitajad: { name: 'Tsiitsitajad', unit: SPECIES, text: 'Talvike, rootsiitsitaja, hangelind ja teised.' },
  kaitse: { name: 'Kaitsealused liigid', unit: SPECIES, text: 'Vaatluskohti me siin ei n\u00e4ita.' },
  aastaliigid: { name: 'Aasta liigid', unit: SPECIES, text: 'Sel aastal n\u00e4htud liigid.' },
  aastapaevad: { name: 'P\u00e4evad aastas', unit: DAYS, text: 'Mitmel p\u00e4eval sel aastal vaatlusi tegid.' },
  uued: { name: 'Uued liigid', unit: SPECIES, text: 'Liigid, mida n\u00e4gid sel aastal elus esimest korda.' },
  mai: { name: 'Mai liigid', unit: SPECIES, text: 'Maikuus n\u00e4htud liigid.' },
  kuud: { name: 'Vaatlus\u00adkuud', unit: ['kuu', 'kuud'], text: 'Mitmes kuus sel aastal linde vaatlesid.' },
  haruldused: { name: 'Leitud haruldused', unit: SPECIES, text: 'Haruldased liigid, mida oled n\u00e4inud.' },
  harulaastas: { name: 'Haruldused aastas', unit: SPECIES, text: 'Sel aastal n\u00e4htud haruldased liigid.' },
};

const DAY_OF = ['jaanuarist', 'veebruarist', 'm\u00e4rtsist', 'aprillist', 'maist', 'juunist', 'juulist', 'augustist', 'septembrist', 'oktoobrist', 'novembrist', 'detsembrist'];
export const countyName = (county: string) => county.replace(/ maakond$/, 'maa');
/** Inside a sentence. Two-word names start with a place name ("Kanada lagle") and keep the capital. */
const inSentence = (name: string) => (name.includes(' ') ? name : name.charAt(0).toLowerCase() + name.slice(1));
export const tileName = (id: AchievementId) => INFO[id].name;
/** Without the soft break. */
export const plainName = (id: AchievementId) => INFO[id].name.replace('\u00ad', '');
export const fullName = (a: Achievement) => plainName(a.id) + (a.period ? ` ${a.period}` : '');
/** "8 717": thousands apart */
export const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
export const amount = (n: number, id: AchievementId) => `${num(n)} ${INFO[id].unit[n === 1 ? 0 : 1]}`;
export const levelsText = (got: number, all: number) => `${got}/${all} taset`;
export const eggsText = (n: number) =>
  n === 0 ? T.allHatched : n === 1 ? '\u00dcks muna on valmis kooruma' : `${n} muna on valmis kooruma`;
export const eggLabel = (a: Achievement) => `${T.claim}: ${fullName(a)}`;
export const dateText = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');
const clock = (d: Date) => `${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}`;
/** A long history, read in the background. */
export const progressText = (p: { read: number; total: number; readyAt: string }) =>
  `Loen sinu vaatlusi Elurikkusest: ${num(p.read)} / ${num(p.total)}. Valmis umbes kell ${clock(new Date(p.readyAt))}. V\u00f5id lehe sulgeda, lugemine j\u00e4tkub.`;
/** When the sightings were read and when they are read again; a next time that has passed is not told. */
export function updatedText(iso: string, nextIso?: string | null, now = new Date()): string {
  const at = new Date(iso);
  const day = at.toDateString() === now.toDateString() ? 't\u00e4na' : at.toLocaleDateString('et-EE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const next = nextIso ? new Date(nextIso) : null;
  return `Uuendatud ${day} kell ${clock(at)}.${next && next > now ? ` J\u00e4rgmine uuendus p\u00e4rast kella ${clock(next)}.` : ''} Tulemusi n\u00e4ed ainult sina.`;
}

/** What the achievement counts, without the user's own numbers. */
export const aboutText = (id: AchievementId) => INFO[id].text;
export const unitText = (n: number, id: AchievementId) => INFO[id].unit[n === 1 ? 0 : 1];

export function levelStatus(a: Achievement, level: number, year: number): { text: string; tone: 'got' | 'egg' | 'left' } {
  if (level <= a.shown) return { text: 'K\u00e4es', tone: 'got' };
  if (level <= a.earned) return a.waiting ? { text: T.eggWaiting, tone: 'egg' } : { text: 'T\u00e4is', tone: 'got' };
  if (a.period && a.period < year) return { text: 'J\u00e4i saamata', tone: 'left' };
  return { text: `Puudu ${num(a.levels[level - 1] - a.value)}`, tone: 'left' };
}

export function describe(d: PesakastData, a: Achievement): string {
  const { text } = INFO[a.id];
  const { bestDay, topCounty, flock, favourite } = d.notes;
  if (a.value === 0) return text;
  if (a.id === 'yhelpaeval' && bestDay) {
    const [y, m, day] = bestDay.split('-').map(Number);
    return `${text} Sinu rekord on ${day}. ${DAY_OF[m - 1]} ${y}.`;
  }
  if (a.id === 'maakonnas' && topCounty) return `${text} Sinu liigirikkaim maakond on ${countyName(topCounty)}.`;
  if (a.id === 'parv' && flock) return `${text} Sinu rekord: ${inSentence(flock)}, ${amount(a.value, 'parv')}.`;
  if (a.id === 'lemmik' && favourite) return `${text} Sinul on see ${inSentence(favourite)}.`;
  if (a.id === 'ringreis') {
    const been = new Set(d.counties.filter((c) => c.period === 0).map((c) => countyName(c.county)));
    const left = COUNTY_MAP.map((c) => c.name).filter((c) => !been.has(c));
    if (left.length === 0) return `${text} Oled k\u00e4inud k\u00f5igis maakondades.`;
    if (left.length === 1) return `${text} Puudu on ainult ${left[0]}.`;
    if (left.length <= 4) return `${text} Puudu on veel ${left.join(', ')}.`;
  }
  return text;
}

/** What to tell above the results; retry = with a button to try again. */
export function statusNote(d: PesakastData, problem: 'failed' | 'slow' | null): { text: string; retry: boolean } | null {
  if (problem === 'failed') return { text: d.records ? T.refreshFailed : T.failed, retry: true };
  if (isReading(d) && d.progress) return { text: progressText(d.progress), retry: false };
  if (problem === 'slow') return { text: T.slow, retry: true };
  if (isReading(d)) return { text: d.records ? T.reading : T.readingFirst, retry: false };
  if (d.state === 'failed') return { text: d.records ? T.elurikkusFailed : T.noAnswer, retry: true };
  return d.partial ? { text: T.partial, retry: false } : null;
}

/** Species per county, all 15 counties, most first. */
export function countyList(d: PesakastData, period: number): { name: string; species: number }[] {
  const species = new Map(d.counties.filter((c) => c.period === period).map((c) => [countyName(c.county), c.species]));
  return COUNTY_MAP.map((c) => ({ name: c.name, species: species.get(c.name) ?? 0 }))
    .sort((a, b) => b.species - a.species || a.name.localeCompare(b.name, 'et'));
}

export function countiesText(d: PesakastData): string {
  const species = d.values.find((v) => v.id === 'liigid')?.value ?? 0;
  const counties = d.counties.filter((c) => c.period === 0).length;
  return `${amount(species, 'liigid')}, ${amount(counties, 'ringreis')}`;
}

type OnePerItem<L extends readonly unknown[]> = { [K in keyof L]: string };
/** One for every level: the type fails when a level is added without its form. */
const UP_TO: OnePerItem<typeof LEVEL_NAMES> = ['P\u00f6ialpoisini', 'Paskn\u00e4\u00e4rini', 'Rongani', 'Merikotkani', 'Kassikakuni', 'Suitsup\u00e4\u00e4sukeseni'];
const leftText = (level: number, left: string, over: boolean) => `${UP_TO[level]} ${over ? 'j\u00e4i' : 'on'} puudu ${left}`;
/** "Merikotkani on puudu 12 liiki"; over = the year has ended. A claimed level stays, so the next one comes after it. */
export function nextLevelText(a: Achievement, over = false): string {
  const i = a.levels.findIndex((need, n) => need > a.value && n >= a.shown);
  return i < 0 ? 'K\u00f5ik tasemed on k\u00e4es' : leftText(i, amount(a.levels[i] - a.value, a.id), over);
}
export function nextCountyText(species: number, over = false): string {
  const i = COUNTY_LEVELS.findIndex((need) => need > species);
  return i < 0 ? 'K\u00f5ik tasemed on k\u00e4es' : leftText(i, speciesText(COUNTY_LEVELS[i] - species), over);
}
export const speciesText = (n: number) => amount(n, 'liigid');
export const nextWithText = (n: number) => `Edasi, valitud ${n}`;
export const addBirdsText = (n: number) => `Lisa ${speciesText(n)}`;
export const datesMissingText = (n: number) => (n === 1 ? 'Puudu 1 aeg' : `Puudu ${n} aega`);
/** A bird added by hand: a day, or only a year. */
export const ownSeenText = (date: string) => (date.length === 4 ? `N\u00e4htud aastal ${date}` : `N\u00e4htud ${dateText(date)}`);
export const onDaysText = (n: number) => `${n} p\u00e4eval`;
export const seenOnDaysText = (n: number) => `N\u00e4htud ${onDaysText(n)}`;
export const bestDayText = (n: number) => `${speciesText(n)} \u00fche p\u00e4evaga`;
export const showAllText = (n: number) => `N\u00e4ita k\u00f5iki ${n}`;
export const onlyHereCount = (n: number) => `${speciesText(n)} ainult siit`;
export const onlyHereYearText = (year: number) => `Neid liike ei n\u00e4inud sa ${year}. aastal mujal Eestis.`;

export const countyUnseenYearText = (year: number) => `Teised on neid siin n\u00e4inud, sina ${year}. aastal veel mitte. Eespool on k\u00f5ige tavalisemad.`;

const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ja ${names[names.length - 1]}`);
/** "23.05.2026, L\u00e4\u00e4nemaa ja P\u00e4rnumaa" */
export const dayWhere = (day: YearDay) => [dateText(day.date), listed(day.counties.map(countyName))].filter(Boolean).join(', ');

const MONTHS = ['jaanuar', 'veebruar', 'm\u00e4rts', 'aprill', 'mai', 'juuni', 'juuli', 'august', 'september', 'oktoober', 'november', 'detsember'];
export const MONTH_LETTERS = MONTHS.map((m) => m[0].toUpperCase());
export const monthsText = (months: readonly number[]) =>
  `Liike kuude kaupa. Parim kuu oli ${MONTHS[months.indexOf(Math.max(...months))]}.`;
export const monthsLabel = (months: readonly number[]) => months.map((n, i) => `${MONTHS[i]} ${n}`).join(', ');

export function discoveredText(left: readonly string[]): string {
  if (left.length === 0) return 'Oled k\u00f5ik maakonnad avastanud.';
  if (left.length === 1) return `${left[0]} ootab veel sinu esimest lindu.`;
  if (left.length <= 4) return `Sinu esimest lindu ootavad veel ${listed(left)}.`;
  return `Avastada on veel ${amount(left.length, 'ringreis')}.`;
}
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const WEEKDAYS = ['Esmasp\u00e4ev', 'Teisip\u00e4ev', 'Kolmap\u00e4ev', 'Neljap\u00e4ev', 'Reede', 'Laup\u00e4ev', 'P\u00fchap\u00e4ev'];
const parts = (iso: string) => iso.slice(0, 10).split('-');
/** "9. aprill 2022" */
export const longDate = (iso: string) => `${Number(parts(iso)[2])}. ${MONTHS[Number(parts(iso)[1]) - 1]} ${parts(iso)[0]}`;
/** Two lines under a bar: "09.04" and "2022" */
export const dateLines = (iso: string) => [`${parts(iso)[2]}.${parts(iso)[1]}`, parts(iso)[0]] as const;
/** "04.2022" */
export const monthYear = (iso: string) => `${parts(iso)[1]}.${parts(iso)[0]}`;
export const monthName = (month: number) => upper(MONTHS[month - 1]);
export const placesText = (counties: readonly string[]) => listed(counties.map(countyName));
export const placeDate = (iso: string, county: string | null) => [dateText(iso), county && countyName(county)].filter(Boolean).join(', ');
export const weekdayText = (weekday: number, days: number) => `${WEEKDAYS[weekday]}, ${onDaysText(days)}`;
export const monthText = (month: number, days: number) => `${monthName(month)}, ${onDaysText(days)}`;
/** "11.\u201315.10.2025", or both dates in full when the month changes. */
export const rangeText = (from: string, to: string) =>
  from.slice(0, 7) === to.slice(0, 7) ? `${Number(parts(from)[2])}.\u2013${dateText(to)}` : `${dateText(from)} \u2013 ${dateText(to)}`;
/** "7. novembril" */
const onDay = (iso: string) => {
  const month = MONTHS[Number(parts(iso)[1]) - 1].replace(/ber$/, 'br'); // november, novembril
  return `${Number(parts(iso)[2])}. ${month}${month.endsWith('i') ? 'l' : 'il'}`;
};
export function raceTitle({ now, then }: Race, year: number, over: boolean): string {
  const diff = speciesText(Math.abs(now - then));
  if (now === then) return over ? `Sama palju liike kui ${year - 1}. aastal` : 'Praegu on viik';
  if (over) return `${diff} ${now > then ? 'rohkem' : 'v\u00e4hem'} kui ${year - 1}. aastal`;
  return `Oled ${diff} ${now > then ? 'ees' : 'taga'}`;
}
export const raceText = ({ then }: Race, year: number, over: boolean) =>
  over ? `${year - 1}. aastal n\u00e4gid ${then} liiki.` : `${year - 1}. aastal oli sul selleks ajaks ${speciesText(then)}.`;
export const leadText = (lead: { date: string; again: boolean }) => `L\u00e4ksid ${lead.again ? 'viimati ' : ''}ette ${onDay(lead.date)}.`;
export const mostText = (most: { date: string; n: number }) => `Suurim edu oli ${speciesText(most.n)}, ${onDay(most.date)}.`;
/** "25 p\u00e4eva, 18 uut" */
export const seasonDays = (days: number, fresh: number) => `${amount(days, 'paevad')}${fresh ? `, ${fresh} ${fresh === 1 ? 'uus' : 'uut'}` : ''}`;
export const observersSaw = (n: number) => `Eestis on seda n\u00e4inud ${observersText(n)}.`;
export const lifeNumberText = (n: number) => `Sinu ${n}. liik`;
export const missedTitle = (over: boolean) => (over ? 'Sel aastal n\u00e4gemata' : 'Sel aastal veel n\u00e4gemata');
export function missedText(year: number, over: boolean, left: number): string {
  if (over) return `${year - 1}. aastal n\u00e4gid neid, ${year}. aastal mitte.`;
  const text = `${year - 1}. aastal n\u00e4gid neid, t\u00e4navu veel mitte.`;
  return left > 60 ? text : left > 0 ? `${text} Aasta l\u00f5puni on ${amount(left, 'paevad')}.` : `${text} T\u00e4na on aasta viimane p\u00e4ev.`;
}
export const yearDaysText = (year: number, days: number) => `${year}. aastal ${onDaysText(days)}`;
export const mostlyIn = (county: string) => `K\u00f5ige sagedamini ${countyName(county)}l`;
export const newSpeciesUnit = (n: number) => (n === 1 ? 'uus liik' : 'uut liiki');
export const newThisYearUnit = (n: number) => (n === 1 ? 'uus sel aastal' : 'uut sel aastal');
export const seenUnit = (n: number) => (n === 1 ? 'liik n\u00e4htud' : 'liiki n\u00e4htud');
export const missingText = (n: number) => `Puudu ${speciesText(n)}`;
export const flockText = (n: number, each: number) =>
  each > 1 ? `\u00dcks linnuke pildil on umbes ${each} lindu.` : n === 1 ? 'Siin on \u00fcks lind.' : `Siin on ${n} lindu, just nii palju neid oli.`;
export const winterDaysText = (n: number) => (n === 1 ? 'N\u00e4htud \u00fchel talvisel p\u00e4eval.' : `N\u00e4htud ${n} talvisel p\u00e4eval.`);
export const yearFirstMore = (date: string, species: number) => `${dateLines(date)[0]}, aasta jooksul ${speciesText(species)}`;
/** "Vaata, keda V\u00f5rumaal n\u00e4ha" */
export const whoInCounty = (county: string) => `Vaata, keda ${county}l n\u00e4ha`;
export const observersText = (n: number) => `${n} ${n === 1 ? 'vaatleja' : 'vaatlejat'}`;
export const timesText = (n: number) => amount(n, 'lemmik');
export const seenTimesText = (n: number) => `N\u00e4htud ${timesText(n)}`;
export const whenWhere = (r: Rarity) => [dateText(r.date), r.county && countyName(r.county)].filter(Boolean).join(', ');
/** A short name under a bar. */
const SHORT_MONTHS = ['jaan', 'veebr', 'm\u00e4rts', 'apr', 'mai', 'juuni', 'juuli', 'aug', 'sept', 'okt', 'nov', 'dets'];
export const shortMonth = (month: number) => SHORT_MONTHS[month - 1];
export const plainMonth = (month: number) => MONTHS[month - 1];
/** "29. dets \u2013 7. jaan", "11.\u201320. jaan" or one day */
export function shortRange(from: string, to: string): string {
  const day = (iso: string) => `${Number(parts(iso)[2])}.`;
  const full = (iso: string) => `${day(iso)}\u00a0${shortMonth(Number(parts(iso)[1]))}`;
  if (from === to) return full(from);
  return from.slice(0, 7) === to.slice(0, 7) ? `${day(from)}\u2013${full(to)}` : `${full(from)} \u2013 ${full(to)}`;
}
export const WEEKDAY_LETTERS = ['E', 'T', 'K', 'N', 'R', 'L', 'P'] as const;
/** "8. m\u00e4rts" */
export const dayMonth = (iso: string) => `${Number(parts(iso)[2])}. ${MONTHS[Number(parts(iso)[1]) - 1]}`;
export const breakText = (b: { from: string; to: string; days: number }) =>
  `${amount(b.days, 'paevad')}, ${b.days === 1 ? dateLines(b.from)[0] : `${dateLines(b.from)[0]}\u2013${dateLines(b.to)[0]}`}`;
/** After "Rongani on puudu 31 p\u00e4eva": there are not enough days left. */
export const tooLateText = (left: number) => `${left > 0 ? `aga aasta l\u00f5puni on ainult ${left}.` : 'aga t\u00e4na on aasta viimane p\u00e4ev.'} Uus aasta algab j\u00e4lle nullist.`;
export const missedMonthsUnit = (n: number) => (n === 1 ? 'kuu j\u00e4i vahele' : 'kuud j\u00e4i vahele');
/** "2022. ja 2025. aastal" */
export const inYearsText = (years: readonly number[]) => `${listed(years.map((y) => `${y}.`))} aastal`;
export const newInLifeUnit = (n: number) => (n === 1 ? 'uus elus' : 'uut elus');
export const rarityUnit = (n: number) => (n === 1 ? 'haruldus' : 'haruldust');
export const onDayOfYear = (n: number) => `Aasta ${n}. p\u00e4eval`;
export const daysLaterText = (n: number) => (n === 0 ? 'Samal p\u00e4eval' : `${amount(n, 'paevad')} hiljem`);
export const levelLeftText = (n: number, over: boolean) => (over ? `J\u00e4i puudu ${speciesText(n)}` : missingText(n));
export const totalSpeciesUnit = (n: number, over: boolean) => `${amount(n, 'liigid').split(' ')[1]} ${over ? 'aasta l\u00f5puks' : 'kokku'}`;
export const newestText = (n: number | undefined, date: string) => [n && `${lifeNumberText(n)}.`, `${dateText(date)}.`].filter(Boolean).join(' ');
export const rarityStepText = (county: string | null | undefined, first: boolean) => [county && `${countyName(county)}.`, first && `${T.firstEver}.`].filter(Boolean).join(' ');
export const dayLabel = (iso: string, n: number) => `${dayMonth(iso)}: ${speciesText(n)}`;
/** The titles of RANKS, and "up to" each of them. */
export const RANK_NAMES = ['Algaja', 'Linnus\u00f5ber', 'Linnuvaatleja', 'Kogenud vaatleja', 'Linnutundja', 'Meister', 'Suurmeister', 'Legend', 'Elav legend'] as const;
const UP_TO_RANK = ['Algajani', 'Linnus\u00f5brani', 'Linnuvaatlejani', 'Kogenud vaatlejani', 'Linnutundjani', 'Meistrini', 'Suurmeistrini', 'Legendini', 'Elava legendini'];
/** "Meistrini 4" */
export const toRankText = (rank: number, left: number) => `${UP_TO_RANK[rank]} ${left}`;
export const mostInYearText = (year: string, n: number) => `K\u00f5ige rohkem aastal ${year}: ${num(n)}`;
export const levelsLeftText = (n: number) => `Puudu ${n} ${n === 1 ? 'tase' : 'taset'}`;
/** One of the numbers on top of Pesakast. */
export const statText = (n: number, id: AchievementId) =>
  id === 'liigid' ? seenUnit(n) : id === 'isendid' ? `${unitText(n, id)} kokku` : id === 'haruldused' ? rarityUnit(n) : n === 1 ? 'vaatlusp\u00e4ev' : 'vaatlusp\u00e4eva';
