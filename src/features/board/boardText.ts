// src/features/board/boardText.ts
// P226d: Estonian texts, sorting and filtering of Ideed ja vead. Pure functions.
import type { BoardItem, BoardKind, BoardStatus, BoardTopic } from './boardApi';

export const T = {
  title: 'Ideed ja vead',
  hubLine: 'Paku ideid ja teata vigadest',
  ideas: 'Ideed',
  bugs: 'Vead',
  top: 'Enim h\u00e4\u00e4li',
  latest: 'Uusimad',
  search: 'Otsi',
  filter: 'Filtreeri',
  status: 'Olek',
  topic: 'Teema',
  mine: 'Ainult minu omad',
  clear: 'Eemalda filtrid',
  show: 'N\u00e4ita',
  noMatch: 'Selliste tingimustega ei leidnud midagi.',
  noIdeas: 'Mis v\u00f5iks EstBirdsis paremini olla?',
  noIdeasText: 'Kirjuta oma idee. Teised saavad seda kommenteerida ja selle poolt h\u00e4\u00e4letada.',
  noBugs: 'Vigu ei ole teatatud',
  noBugsText: 'Kui midagi ei t\u00f6\u00f6ta, anna meile teada.',
  loading: 'Laadin\u2026',
  retry: 'Proovi uuesti',
  back: 'Tagasi',
  gone: 'Seda enam ei ole. V\u00f5ib-olla kustutas autor selle.',
  pick: 'Vali loendist, mida lugeda.',
  noAccess: 'Sa ei saa seda lehte avada.',
  noName: 'Kustutatud konto',
  hidden: 'Peidetud',
  what: 'Mis juhtus?',
  expected: 'Mis pidi juhtuma?',
  private: 'Seda osa n\u00e4evad ainult autor ja administraatorid',
  version: 'Versioon',
  page: 'Leht',
  device: 'Seade',
  tier: 'Tase',
  answer: 'Ametlik vastus',
  admin: 'Administraator',
  comments: 'Kommentaarid',
  noComments: 'Kommentaare veel ei ole.',
  writeComment: 'Kirjuta kommentaar',
  send: 'Saada',
  sending: 'Saadan\u2026',
  options: 'Valikud',
  heading: 'Pealkiri',
  similarText: 'Kui sama asi on juba siin, anna sellele oma h\u00e4\u00e4l.',
  expectedAsk: 'Mida ootasid?',
  photos: 'Pildid',
  upTo: 'kuni 3',
  addPhoto: 'Lisa pilt',
  removePhoto: 'Eemalda pilt',
  photosText: 'Pilte n\u00e4evad ainult sina ja administraatorid.',
  auto: 'Rakendus lisab ise',
  lastPage: 'Viimane leht',
  autoText: 'Sinu asukohta ega e\u2011posti me ei lisa.',
  publicText: 'Teksti ja sinu nime n\u00e4evad k\u00f5ik. \u00c4ra kirjuta kaitsealuse liigi ega pesa t\u00e4pset asukohta.',
  titleShort: 'Pealkiri peab olema v\u00e4hemalt 3 m\u00e4rki.',
  bodyMissing: 'Kirjuta, mis juhtus.',
  report: 'Teata sobimatust sisust',
  reported: 'Oled sellest teatanud',
  reportDone: 'Ait\u00e4h, vaatame selle \u00fcle.',
  delete: 'Kustuta',
  cancel: 'Loobu',
  deleted: 'Kustutatud.',
  noUndo: 'Seda ei saa tagasi v\u00f5tta.',
  openPhoto: 'Ava pilt suurelt',
  closePhoto: 'Sulge pilt',
  photosFailed: 'Pilte ei saanud laadida.',
  photoAlt: 'Pilt veateatest',
  manage: 'Halda',
  save: 'Salvesta',
  saved: 'Salvestatud.',
  merge: '\u00dchenda teisega',
  mergeLine: 'H\u00e4\u00e4led ja kommentaarid l\u00e4hevad kaasa',
  mergeDo: '\u00dchenda',
  merged: '\u00dchendatud.',
  oneVote: 'h\u00e4\u00e4l',
  manyVotes: 'h\u00e4\u00e4lt',
  mergeNone: 'Midagi ei leitud.',
  hide: 'Peida',
  hideLine: 'Teised seda enam ei n\u00e4e',
  hideDone: 'Peidetud.',
  unhide: 'N\u00e4ita uuesti',
  unhideLine: 'Teised n\u00e4evad seda j\u00e4lle',
  unhideDone: 'Teised n\u00e4evad seda j\u00e4lle.',
  block: 'Blokeeri kasutaja',
  blockLine: 'Ta ei saa kirjutada siin ega leidude vestluses',
  blockAsk: 'Kas blokeerida kasutaja?',
  blockDo: 'Blokeeri',
  blockDone: 'Kasutaja on blokeeritud.',
  blocked: 'Blokeeritud',
  unblock: 'L\u00f5peta blokeering',
  unblockLine: 'Ta saab j\u00e4lle kirjutada',
  unblockDone: 'Ta saab j\u00e4lle kirjutada.',
  byAuthor: 'Autor kustutas',
  reviewed: 'M\u00e4rgi vaadatuks',
  unread: 'Midagi uut',
  onlyReported: 'Ainult teatatud',
  comesBack: 'Siia \u00fchendatud tulevad loendisse tagasi, kuid h\u00e4\u00e4lteta.',
} as const;

export const searchLabel = (kind: BoardKind): string => (kind === 'bug' ? 'Otsi vigade seast' : 'Otsi ideede seast');
/** Texts that differ between ideas and bugs. */
export const FORM: Readonly<Record<BoardKind, Readonly<Record<'open' | 'send' | 'sent' | 'similar' | 'body' | 'titleHint' | 'bodyHint' | 'ask' | 'gone', string>>>> = {
  idea: {
    open: 'Lisa idee', send: 'Saada idee', sent: 'Ait\u00e4h, idee on saadetud.', similar: 'Sarnased ideed', body: 'Kirjeldus', titleHint: '\u00dche lausega',
    bodyHint: 'Mida see sulle annaks?', ask: 'Kas kustutada see idee?', gone: 'H\u00e4\u00e4led ja kommentaarid kustuvad ka.',
  },
  bug: {
    open: 'Teata veast', send: 'Saada veateade', sent: 'Ait\u00e4h, veateade on saadetud.', similar: 'Sarnased vead', body: T.what, titleHint: 'N\u00e4iteks: kaart ei avane',
    bodyHint: '', ask: 'Kas kustutada see veateade?', gone: 'H\u00e4\u00e4led, kommentaarid ja pildid kustuvad ka.',
  },
};
export const ASK_COMMENT = 'Kas kustutada kommentaar?';
export const MERGE: Readonly<Record<BoardKind, Readonly<Record<'pick' | 'ask', string>>>> = {
  idea: { pick: 'Vali idee, millega \u00fchendada', ask: 'Kas \u00fchendada need ideed?' },
  bug: { pick: 'Vali viga, millega \u00fchendada', ask: 'Kas \u00fchendada need vead?' },
};
/** The number on the row in Pesa. */
export const newsText = (n: number): string => (n === 1 ? '1 uus' : `${n} uut`);
export const reportsText = (n: number): string => `Teatatud: ${n}`;
export const hiddenText = (hidden: 'admin' | 'author'): string => (hidden === 'author' ? T.byAuthor : T.hidden);
export const mergedLabel = (kind: BoardKind): string => (kind === 'bug' ? '\u00dchendatud vead' : '\u00dchendatud ideed');

const WORDS: Readonly<Record<BoardStatus, readonly [idea: string, bug: string]>> = {
  new: ['Uus', 'Uus'],
  review: ['Kaalumisel', 'Vajab infot'],
  planned: ['Plaanis', 'Kinnitatud'],
  doing: ['Arenduses', 'Parandamisel'],
  done: ['Valmis', 'Parandatud'],
  not_needed: ['Juba olemas', 'Ei ole viga'],
  declined: ['Ei tee', 'Ei tee'],
};
export const STATUSES = Object.keys(WORDS) as readonly BoardStatus[];
export const statusText = (status: BoardStatus, kind: BoardKind): string => WORDS[status][kind === 'bug' ? 1 : 0];

export const TOPICS: Readonly<Record<BoardTopic, string>> = {
  kaart: 'Kaart', linnuliigid: 'Linnuliigid', rariliin: 'Rariliin', euroopa: 'Euroopa', ulevaade: '\u00dclevaade',
  uudised: 'Uudised', uritused: '\u00dcritused', teavitused: 'Teavitused', pesa: 'Pesa', muu: 'Muu',
};

export const tierText = (tier: string): string => (tier === 'admin' ? T.admin : tier === 'user_level_2' ? 'Tase 2' : 'Tase 1');

export const voteWord = (item: Pick<BoardItem, 'kind' | 'voted'>): string =>
  item.kind === 'bug' ? (item.voted ? 'Sul on sama viga' : 'Mul on sama viga') : item.voted ? 'Sinu h\u00e4\u00e4l on antud' : 'H\u00e4\u00e4leta';
/** For screen readers; the button itself shows only the number. */
export const voteLabel = (item: BoardItem): string =>
  `${item.kind === 'bug' ? 'Mul on sama viga' : 'H\u00e4\u00e4leta'}: ${item.title}. ${item.votes} ${item.votes === 1 ? 'h\u00e4\u00e4l' : 'h\u00e4\u00e4lt'}`;

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn' });
/** Calendar days in Estonia, not 24-hour periods. */
export const agoText = (iso: string, now: Date = new Date()): string => {
  const day = DAY.format(new Date(iso));
  const days = Math.round((Date.parse(DAY.format(now)) - Date.parse(day)) / 86_400_000);
  if (days <= 0) return 't\u00e4na';
  if (days === 1) return 'eile';
  if (days <= 30) return `${days} p\u00e4eva tagasi`;
  return `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
};

export type BoardFilter = {
  readonly status: BoardStatus | null;
  readonly topic: BoardTopic | null;
  readonly mine: boolean;
  /** Admins only. */
  readonly reported: boolean;
};
export const NO_FILTER: BoardFilter = { status: null, topic: null, mine: false, reported: false };
export type BoardSort = 'top' | 'latest';

/** What the list shows. Equal votes: the newer one first. */
export function pickItems(items: readonly BoardItem[], kind: BoardKind, filter: BoardFilter, query: string, sort: BoardSort): BoardItem[] {
  const words = query.trim().toLocaleLowerCase('et').split(/\s+/).filter(Boolean);
  return items
    .filter((i) => i.kind === kind && (!filter.status || i.status === filter.status) && (!filter.topic || i.topic === filter.topic) && (!filter.mine || i.mine) && (!filter.reported || !!i.reports))
    .filter((i) => {
      const text = `${i.title} ${i.body}`.toLocaleLowerCase('et');
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => (sort === 'top' ? b.votes - a.votes : 0) || Date.parse(b.at) - Date.parse(a.at));
}

const COMMON = new Set(['v\u00f5iks', 'oleks', 'saaks', 'peaks', 'selle', 'kuidas', 'midagi', 'enam', 'liiga', 'k\u00f5ik', 'estbirds', 'estbirdsi']);
const stems = (text: string): Set<string> =>
  new Set(text.toLocaleLowerCase('et').split(/[^\p{L}\d]+/u).filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.slice(0, 4)));
/** At most three items of the same kind whose titles share word beginnings: "linnulaulu" finds "linnu h\u00e4\u00e4l". */
export function similarItems(items: readonly BoardItem[], kind: BoardKind, title: string): BoardItem[] {
  const mine = stems(title);
  if (mine.size === 0) return [];
  return items
    .filter((i) => i.kind === kind && !i.hidden)
    .map((item) => ({ item, same: [...stems(item.title)].filter((s) => mine.has(s)).length }))
    .filter((x) => x.same > 0)
    .sort((a, b) => b.same - a.same || b.item.votes - a.item.votes)
    .slice(0, 3)
    .map((x) => x.item);
}

const ERRORS: Readonly<Record<string, string>> = {
  blocked: 'Sinu kirjutamis\u00f5igus on peatatud.',
  nickname_missing: 'Vali k\u00f5igepealt nimi.',
  'no item': T.gone,
  too_fast: 'Saadad liiga tihti. Oota veidi ja proovi uuesti.',
  'bad photo': 'Pilti ei saanud lisada. Proovi uuesti.',
  photo_upload: 'Pilti ei saanud \u00fcles laadida. Proovi uuesti.',
  photo_read: 'Seda pilti ei saa avada. Vali m\u00f5ni teine.',
  'bad item': 'Kontrolli teksti ja proovi uuesti.',
  'bad comment': 'Kontrolli teksti ja proovi uuesti.',
  has_merged: 'Siia on \u00fchendatud ka teiste omi. Kustutada saab ainult administraator.',
  unchanged: 'See on vahepeal muutunud. Vaata uuesti \u00fcle.',
  'bad answer': 'Kontrolli teksti ja proovi uuesti.',
  'is admin': 'Administraatorit ei saa blokeerida.',
  'bad merge': 'Neid ei saa \u00fchendada.',
  'admin only': 'Seda saab teha ainult administraator.',
  'sign in required': 'Logi uuesti sisse.',
};
export const errorText = (e: unknown): string => ERRORS[(e as { code?: string } | null)?.code ?? ''] ?? '\u00dchendus katkes. Proovi uuesti.';
