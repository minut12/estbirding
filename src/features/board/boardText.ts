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
  noIdeas: 'Ideid veel ei ole.',
  noBugs: 'Vigu ei ole teatatud.',
  loading: 'Laadin\u2026',
  retry: 'Proovi uuesti',
  back: 'Tagasi',
  gone: 'Seda enam ei ole. V\u00f5ib-olla kustutas autor selle.',
  pick: 'Vali loendist, mida lugeda.',
  soon: 'Ideed ja vead avanevad peagi.',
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
} as const;

export const searchLabel = (kind: BoardKind): string => (kind === 'bug' ? 'Otsi vigade seast' : 'Otsi ideede seast');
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
};
export const NO_FILTER: BoardFilter = { status: null, topic: null, mine: false };
export type BoardSort = 'top' | 'latest';

/** What the list shows. Equal votes: the newer one first. */
export function pickItems(items: readonly BoardItem[], kind: BoardKind, filter: BoardFilter, query: string, sort: BoardSort): BoardItem[] {
  const words = query.trim().toLocaleLowerCase('et').split(/\s+/).filter(Boolean);
  return items
    .filter((i) => i.kind === kind && (!filter.status || i.status === filter.status) && (!filter.topic || i.topic === filter.topic) && (!filter.mine || i.mine))
    .filter((i) => {
      const text = `${i.title} ${i.body}`.toLocaleLowerCase('et');
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => (sort === 'top' ? b.votes - a.votes : 0) || Date.parse(b.at) - Date.parse(a.at));
}

const ERRORS: Readonly<Record<string, string>> = {
  blocked: 'Sinu kirjutamis\u00f5igus on peatatud.',
  nickname_missing: 'Vali k\u00f5igepealt nimi.',
  'no item': T.gone,
  'sign in required': 'Logi uuesti sisse.',
};
export const errorText = (e: unknown): string => ERRORS[(e as { code?: string } | null)?.code ?? ''] ?? '\u00dchendus katkes. Proovi uuesti.';
