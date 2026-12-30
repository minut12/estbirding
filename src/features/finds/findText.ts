// src/features/finds/findText.ts
// P219: Estonian texts of a rarity find. Pure functions.
import type { Find } from './findsApi';

const TZ = 'Europe/Tallinn';
const isoDay = (d: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const shiftDay = (iso: string, days: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dayMonth = (iso: string): string => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

export const clock = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)).replace(':', '.');

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const relDay = (iso: string, now: Date): string => {
  const today = isoDay(now);
  return iso === today ? 't\u00e4na' : iso === shiftDay(today, -1) ? 'eile' : dayMonth(iso);
};
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const levelLabel = (f: Pick<Find, 'groups'>): string =>
  f.groups.includes('new') ? 'Eestile uus liik' : f.groups.includes('mega') ? 'Megaharuldus' : 'Superharuldus';

/** For the small tiles. */
export const levelShort = (f: Pick<Find, 'groups'>): string =>
  f.groups.includes('new') ? 'Uus liik' : f.groups.includes('mega') ? 'Mega' : 'Super';

export const sourceText = (f: Pick<Find, 'src'>): string =>
  f.src === 'ebird' ? 'Kinnitamata. Allikas: eBird' : 'Allikas: Elurikkus';

/** Colours of the level, see .finds-look in index.css. */
export const levelClass = (f: Pick<Find, 'groups'>): string =>
  f.groups.includes('new') ? 'finds-new' : f.groups.includes('mega') ? 'finds-mega' : '';

const MONTHS_UNTIL = ['jaanuarini', 'veebruarini', 'm\u00e4rtsini', 'aprillini', 'maini', 'juunini', 'juulini', 'augustini', 'septembrini', 'oktoobrini', 'novembrini', 'detsembrini'];

/** Same rule as find_chat_open in the database: 5 days after the last sighting, at most 14 after the first. */
export const openUntil = (f: Pick<Find, 'first' | 'last'>): string => {
  const [quiet, long] = [shiftDay(f.last, 5), shiftDay(f.first, 14)];
  const day = quiet < long ? quiet : long;
  return `avatud ${Number(day.slice(8))}. ${MONTHS_UNTIL[Number(day.slice(5, 7)) - 1]}`;
};

/** "Laok\u00fcla, Harju maakond". Some places start with their county already. */
export const whereText = (f: Pick<Find, 'place' | 'county'>): string => {
  const place = f.county && f.place?.startsWith(`${f.county}, `) ? f.place.slice(f.county.length + 2) : f.place;
  return [place, f.county].filter(Boolean).join(', ') || 'Asukoht teadmata';
};

/** For the small tiles: "Laok\u00fcla, Harjumaa". */
export const whereShort = (f: Pick<Find, 'place' | 'county'>): string => whereText(f).replace(/ maakond$/, 'maa');

/** The grey line of the find page: when, how many, by how many. */
export const factsText = (f: Find, now: Date = new Date()): string => {
  if (f.protected) return `Viimati n\u00e4htud ${relDay(f.last, now)}`;
  // Midnight means that the observer gave no time.
  const at = f.time && isoDay(new Date(f.time)) === f.last ? clock(f.time) : '00.00';
  const parts = [
    capital(relDay(f.last, now)) + (at === '00.00' ? '' : ` kell ${at}`),
    f.birds ? count(f.birds, 'lind', 'lindu') : '',
    f.observers ? count(f.observers, 'vaatleja', 'vaatlejat') : '',
  ].filter(Boolean);
  return parts.join(', ');
};

/** The dates of a find in the list. */
export const datesText = (f: Find, now: Date = new Date()): string => {
  const last = relDay(f.last, now);
  const recent = last !== dayMonth(f.last);
  const days = recent ? capital(last) : f.first === f.last ? last : `${dayMonth(f.first)}\u2013${last}`;
  return [days, f.observers ? count(f.observers, 'vaatleja', 'vaatlejat') : ''].filter(Boolean).join(', ');
};

/** The bold line of a find in the list. */
export const statusText = (f: Find): string => {
  if (f.protected) return 'Kaitsealune liik';
  if (!f.open) return 'Vestlus suletud';
  return [
    f.going ? `${f.going} on teel` : '',
    f.messages ? count(f.messages, 's\u00f5num', 's\u00f5numit') : '',
  ].filter(Boolean).join(', ') || 'Vestlus on avatud';
};

/** "2 uut s\u00f5numit ja 1 uus pilt"; empty when everything is read. */
export const unreadText = (f: Pick<Find, 'newTexts' | 'newPhotos'>): string => [
  f.newTexts ? count(f.newTexts, 'uus s\u00f5num', 'uut s\u00f5numit') : '',
  f.newPhotos ? count(f.newPhotos, 'uus pilt', 'uut pilti') : '',
].filter(Boolean).join(' ja ');

export const unreadBadge = (f: Pick<Find, 'newTexts' | 'newPhotos'>): string => count(f.newTexts + f.newPhotos, 'uus', 'uut');

/** Clock today, date and clock on other days. */
export const messageTime = (iso: string, now: Date = new Date()): string => {
  const day = isoDay(new Date(iso));
  return day === isoDay(now) ? clock(iso) : `${dayMonth(day)} kell ${clock(iso)}`;
};

/** The first name of an Elurikkus observer name, when it can be a chat name. */
export const firstName = (observer: string): string => {
  const first = observer.trim().normalize('NFC').split(/\s+/)[0] ?? '';
  return first.length >= 2 && first.length <= 20 ? first : '';
};

/** "T\u00e4na kell 12.40" */
export const markTime = (iso: string, now: Date = new Date()): string =>
  `${capital(relDay(isoDay(new Date(iso)), now))} kell ${clock(iso)}`;

const ERRORS: Readonly<Record<string, string>> = {
  nickname_invalid: 'Nimi v\u00f5ib olla 2\u201320 m\u00e4rki pikk ja sisaldada t\u00e4hti, numbreid, t\u00fchikuid, punkte ja sidekriipse.',
  nickname_missing: 'Vali k\u00f5igepealt nimi.',
  nickname_taken: 'See nimi on juba kasutusel. Vali m\u00f5ni teine.',
  blocked: 'Sinu kirjutamis\u00f5igus on peatatud.',
  chat_closed: 'Vestlus on suletud.',
  too_fast: 'Saadad s\u00f5numeid liiga tihti. Oota veidi ja proovi uuesti.',
  'bad photo': 'Pilti ei saanud lisada. Vali see uuesti.',
  photo_upload: 'Pilti ei saanud \u00fcles laadida. Proovi uuesti.',
  photo_read: 'Seda pilti ei saa avada. Vali m\u00f5ni teine.',
  'premium required': 'See on Premiumi osa.',
};

export const errorText = (e: unknown): string =>
  ERRORS[(e as { code?: string } | null)?.code ?? ''] ?? '\u00dchendus katkes. Proovi uuesti.';
