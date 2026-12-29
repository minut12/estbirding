// src/features/pesa/pesakastData.ts
// P218d: Pesakast (achievements) as the server counts it. The app only shows it and asks to claim; it never sends
// the observer name, and the server saves only levels it counts itself.
import { supabase } from '@/integrations/supabase/client';

/** Bird groups in the order of a field guide; the server decides which genus belongs where. */
export const GROUP_IDS = [
  'hanelised', 'kanalised', 'putid', 'merelinnud', 'haigrud', 'roov', 'ruiklased', 'kahlajad',
  'kajakad', 'tiirud', 'tuvid', 'kakud', 'paasud', 'jaalind', 'rahnid', 'lookesed',
  'vastrikud', 'kablik', 'karbsenaplased', 'rastad', 'roolinnud', 'lehelinnud', 'tihased', 'ogijad',
  'vareslased', 'kuldnokad', 'vindid', 'tsiitsitajad', 'kaitse',
] as const;
export const CAREER_IDS = [
  'liigid', 'vaatlused', 'isendid', 'paevad', 'yhelpaeval', 'isendipaev', 'maakonnas', 'ringreis', 'aastad', 'talv', 'saared', 'parv', 'lemmik',
] as const;
export const YEAR_IDS = ['aastaliigid', 'aastapaevad', 'uued', 'mai', 'kuud', 'aastaisendid', 'harulaastas'] as const;
export type AchievementId =
  | (typeof CAREER_IDS)[number]
  | (typeof GROUP_IDS)[number]
  | (typeof YEAR_IDS)[number]
  | 'haruldused';

export type PesakastState = 'no_name' | 'invalid_name' | 'loading' | 'busy' | 'failed' | 'not_found' | 'ok';
/** period 0 = career, otherwise the year. */
export type Claim = { id: string; period: number; level: number };
/** One of the user's rarities: the first day, its county, all records (times) and the number of days. */
export type Rarity = { name: string; date: string; county?: string | null; times?: number; days?: number };
/** How many people have recorded a rarity in Estonia. */
export type RarityCount = { name: string; observers: number; protected: boolean };
/** A species of Estonia and its group, the most recorded ones first. */
export type SpeciesItem = { name: string; group: string; protected: boolean };
/** One day of a year. bird = the picture. */
export type YearDay = { date: string; species: number; counties: string[]; bird: string | null };
/** One year of sightings: species per month (12 numbers) and the species seen for the first time ever, newest first. */
export type YearStory = {
  year: number;
  months: number[];
  best: YearDay | null;
  first: YearDay | null;
  bird: { name: string; days: number } | null;
  fresh: { name: string; date: string; rare: boolean }[];
};
/** One visited county. only = species seen in no other county. */
export type CountyCard = {
  period: number;
  county: string;
  first: string;
  days: number;
  top: { name: string; days: number } | null;
  only: string[];
};
/** A bird seen in Estonia but never recorded in Elurikkus. date = a day, or only a year ("2018"). */
export type OwnBird = { name: string; date: string };
type Def = { id: string; yearly: boolean; levels: number[] };

export type PesakastData = {
  state: PesakastState;
  year: number;
  claimFrom: number;
  defs: Def[];
  values: { id: string; period: number; value: number }[];
  seen: Record<string, string[]>;
  /** Newest first. */
  rarities: Rarity[];
  counties: { period: number; county: string; species: number }[];
  years: YearStory[];
  countyCards: CountyCard[];
  notes: {
    bestDay: string | null;
    topCounty: string | null;
    flock: string | null;
    favourite: string | null;
    /** Records of the favourite bird per county, most first. An older server does not send them. */
    favouritePlaces?: { county: string | null; times: number }[];
  };
  records: number;
  updatedAt: string | null;
  /** The earliest time the server asks Elurikkus again. An older server does not send it. */
  nextAt?: string | null;
  /** Set while a history of more than 5000 records is read for the first time; the results come after that. */
  progress?: { read: number; total: number; readyAt: string } | null;
  partial: boolean;
  claims: Claim[];
  /** Birds added by hand. An older server does not send them, and then none can be added. */
  own?: OwnBird[];
  /** The numbers of a very long history do not have the last change of the added birds yet; the server counts it within minutes. */
  counting?: boolean;
};

/** One achievement in one period. earned = levels the sightings give, claimed = levels already taken. */
export type Achievement = {
  id: AchievementId;
  period: number;
  value: number;
  levels: number[];
  earned: number;
  claimed: number;
  waiting: boolean;
  /** Levels to show: claimed ones, or earned ones for years before claiming began. */
  shown: number;
};

export class PesakastError extends Error {
  /** loading = the server is reading the history; changed = it counts fewer levels than the app showed. */
  constructor(readonly kind: 'loading' | 'changed' | 'other', message: string) {
    super(message);
  }
}

/** A newer server may count groups this app has no name or picture for yet. */
const KNOWN: readonly string[] = [...CAREER_IDS, ...GROUP_IDS, ...YEAR_IDS, 'haruldused'];

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
const rpc: Rpc = (fn, args) => (supabase.rpc as unknown as Rpc).call(supabase, fn, args);

export async function fetchPesakast(): Promise<PesakastData> {
  const { data, error } = await rpc('get_my_pesakast');
  if (error) throw new PesakastError('other', error.message);
  const d = data as Partial<PesakastData> | null;
  if (!d || !d.state || !d.year || !d.defs) throw new PesakastError('other', 'empty answer');
  return {
    state: d.state,
    year: d.year,
    claimFrom: d.claimFrom ?? 2026,
    defs: d.defs.filter((def) => KNOWN.includes(def.id)),
    values: d.values ?? [],
    seen: d.seen ?? {},
    rarities: d.rarities ?? [],
    counties: d.counties ?? [],
    years: d.years ?? [],
    countyCards: d.countyCards ?? [],
    notes: d.notes ?? { bestDay: null, topCounty: null, flock: null, favourite: null },
    records: d.records ?? 0,
    updatedAt: d.updatedAt ?? null,
    nextAt: d.nextAt ?? null,
    progress: d.progress ?? null,
    partial: d.partial ?? false,
    claims: d.claims ?? [],
    own: d.own,
    counting: d.counting ?? false,
  };
}

/** What the answers of the sheets depend on: they are asked again when it changes. */
export const versionOf = (d: PesakastData) => [d.updatedAt, d.records, d.counting ? 'counting' : '', ...(d.own ?? []).map((b) => `${b.name}:${b.date}`)].join('|');

const ownList = ({ data, error }: { data: unknown; error: { message: string } | null }): OwnBird[] => {
  if (error || !Array.isArray(data)) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as OwnBird[];
};
/** Both give the whole list as it is saved now. */
export const saveOwnBirds = async (birds: readonly OwnBird[]) => ownList(await rpc('save_pesakast_own', { p_items: birds }));
export const deleteOwnBird = async (name: string) => ownList(await rpc('delete_pesakast_own', { p_name: name }));

export async function fetchRarityCounts(): Promise<RarityCount[]> {
  const { data, error } = await rpc('get_rarity_observer_counts');
  if (error || !Array.isArray(data)) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as RarityCount[];
}

export async function fetchSpecies(): Promise<SpeciesItem[]> {
  const { data, error } = await rpc('get_pesakast_species');
  if (error || !Array.isArray(data)) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as SpeciesItem[];
}

/** Species others have recorded in the county and the user has not, the most recorded ones first. period 0 = ever. */
export async function fetchCountyMissing(county: string, period: number): Promise<string[]> {
  const { data, error } = await rpc('get_pesakast_county', { p_county: county, p_period: period });
  if (error || !Array.isArray(data)) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as string[];
}

/** A day and its number of species or records. */
export type DayCount = { date: string; n: number; counties: string[] };
/** What the Kogumine sheets tell besides the levels: all from the user's own records. */
export type Story = {
  /** The day with the most species; fresh = species seen for the first time ever. */
  day: { date: string; species: number; records: number; counties: string[]; birds: string[]; fresh: string[] } | null;
  /** Every time the daily record grew, oldest first. */
  dayRecords: { date: string; n: number }[];
  nextDays: DayCount[];
  busyDays: DayCount[];
  /** The 1st, 50th, 100th ... and the newest species. */
  path: { n: number; name: string; date: string }[];
  years: { year: number; records: number; days: number; species: number; bird: string | null; date: string | null }[];
  months: { year: number; month: number; days: number }[];
  /** Days with sightings from Monday to Sunday. */
  weekdays: number[];
  streak: { from: string; to: string; days: number } | null;
  /** months = species in December, January and February. */
  winter: { months: number[]; bird: { name: string; days: number } | null; only: string[] };
  islands: { saare: number; hiiu: number; both: number; only: string[] };
  /** The largest flock of each species, the five largest. */
  flocks: { name: string; n: number; date: string; county: string | null }[];
};

export async function fetchStory(): Promise<Story> {
  const { data, error } = await rpc('get_pesakast_story');
  if (error || !data) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as Story;
}

/** Birds as numbers, in all years or in one. A record without a count is one bird. */
export type BirdCounts = {
  birds: number;
  records: number;
  /** The five species with most birds. */
  species: { name: string; n: number; times: number }[];
  /** 12 numbers */
  months: number[];
  /** The five days with most birds, the best one first. */
  days: { date: string; n: number; species: number; counties: string[] }[];
  /** Who was there on the best day, five species at most. */
  dayBirds: { name: string; n: number }[];
};
/** year 0 = all years */
export async function fetchBirds(year: number): Promise<BirdCounts> {
  const { data, error } = await rpc('get_pesakast_birds', { p_year: year });
  if (error || !data) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as BirdCounts;
}

export const SEASON_IDS = ['talv', 'kevad', 'suvi', 'sygis'] as const;
export type SeasonId = (typeof SEASON_IDS)[number];
/** Every day of the year with sightings; fresh = species seen for the first time ever. */
export type YearDays = readonly { date: string; n: number; fresh: number }[];
/** What the year page tells besides YearStory. Winter is January, February and December of the same year. */
export type YearDetails = {
  days: YearDays;
  /** The number of species after each day with a new one, this year and the year before. */
  race: { date: string; n: number }[];
  before: { date: string; n: number }[];
  seasons: { id: SeasonId; species: number; days: number; fresh: number; bird: string | null; birdDays: number; birdFresh: boolean }[];
  /** The place of the year's first-ever species in the life list. */
  numbers: Record<string, number>;
  rare: Rarity[];
  flock: { name: string; n: number; date: string; county: string | null } | null;
  /** Seen the year before and not this year, the most seen first. */
  missed: { name: string; days: number }[];
};

export async function fetchYear(year: number): Promise<YearDetails> {
  const { data, error } = await rpc('get_pesakast_year', { p_year: year });
  if (error || !data) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as YearDetails;
}

/** A rarity the user lacks that was seen in Estonia within 30 days from today in the last ten years: the best ten days ahead (from, to),
 * where most, and the sighting days in each month of the year (12 numbers). Without dates when nothing stands out; an older server sends neither. */
export type Target = { name: string; years: number; county: string | null; from?: string | null; to?: string | null; months?: number[] };
export async function fetchTargets(): Promise<Target[]> {
  const { data, error } = await rpc('get_pesakast_targets');
  if (error || !Array.isArray(data)) throw new PesakastError('other', error?.message ?? 'empty answer');
  return data as Target[];
}

/** The rarest bird first: rarities, then by the pool, which has the most recorded ones first. A name the pool does not know goes last. */
export function rarestBirds(names: readonly string[], pool: readonly SpeciesItem[], rarities: readonly Rarity[]): { names: string[]; rarest: string | undefined } {
  const place = new Map(pool.map((s, i) => [s.name.toLowerCase(), i]));
  const rare = new Set(rarities.map((r) => r.name.toLowerCase()));
  // The server puts a common species it has no count for in the middle, so a rarity always comes before it.
  const of = (name: string) => (place.get(name.toLowerCase()) ?? -1) + (rare.has(name.toLowerCase()) ? pool.length + 1 : 0);
  const sorted = [...names].sort((a, b) => of(b) - of(a) || a.localeCompare(b, 'et'));
  return { names: sorted, rarest: sorted[0] && of(sorted[0]) >= 0 ? sorted[0] : undefined };
}

/** Groups and all of Estonia ('liigid') have a list of missing species; nothing is missing for sure while the history is not whole. */
export const hasSpeciesList = (d: PesakastData, id: AchievementId) => isWhole(d) && (id === 'liigid' || (GROUP_IDS as readonly string[]).includes(id));
export function missingSpecies(d: PesakastData, id: AchievementId, pool: readonly SpeciesItem[] | undefined): string[] {
  const all = id === 'liigid';
  if (!pool || !hasSpeciesList(d, id)) return [];
  const names = all ? Object.values(d.seen).flat() : d.seen[id] ?? [];
  const seen = new Set(names.map((n) => n.toLowerCase()));
  return pool.filter((s) => (all || (id === 'kaitse' ? s.protected : s.group === id)) && !seen.has(s.name.toLowerCase())).map((s) => s.name);
}

/** A find without a count goes last: nothing says how rare it is. */
export function rarestFirst(finds: readonly Rarity[], counts: readonly RarityCount[]): Rarity[] {
  const observers = new Map(counts.map((c) => [c.name, c.observers]));
  const of = (r: Rarity) => observers.get(r.name) ?? Infinity;
  return [...finds].sort((a, b) => (of(a) === of(b) ? a.name.localeCompare(b.name, 'et') : of(a) - of(b)));
}
export const isRarest = (finds: readonly Rarity[], counts: readonly RarityCount[], name: string) =>
  rarestFirst(finds, counts)[0]?.name === name && counts.some((c) => c.name === name);

/** Rarities the user lacks, the most seen first. */
export function missingRarities(finds: readonly Rarity[], counts: readonly RarityCount[]): RarityCount[] {
  const found = new Set(finds.map((r) => r.name));
  return counts.filter((c) => !found.has(c.name)).sort((a, b) => b.observers - a.observers);
}

/** Without an achievement: everything that waits. Returns all claimed levels. */
export async function claimPesakast(a?: Pick<Achievement, 'id' | 'period' | 'earned'>): Promise<Claim[]> {
  const { data, error } = await rpc('claim_pesakast', a ? { p_id: a.id, p_period: a.period, p_level: a.earned } : {});
  if (error) throw new PesakastError(error.code === 'PT409' ? 'loading' : 'other', error.message);
  return Array.isArray(data) ? (data as Claim[]) : [];
}

export const hasClaim = (claims: Claim[], a: Pick<Achievement, 'id' | 'period' | 'earned'>) =>
  claims.some((c) => c.id === a.id && c.period === a.period && c.level >= a.earned);

/** Claims are never taken back, so an older answer only adds. */
export const withClaims = (d: PesakastData, claims: Claim[]): PesakastData => ({
  ...d,
  claims: [...d.claims, ...claims.filter((c) => !d.claims.some((x) => x.id === c.id && x.period === c.period && x.level === c.level))],
});

export const isReading = (d: PesakastData) => d.state === 'loading' || d.state === 'busy';
/** Without the whole history nothing can be called the first, or seen in one county only. */
export const isWhole = (d: PesakastData) => d.state === 'ok' && !d.partial;

/** Species needed in one county for the four level birds. */
export const COUNTY_LEVELS = [1, 25, 75, 150] as const;
/** 0 = not discovered yet. */
export const countyLevel = (species: number) => COUNTY_LEVELS.filter((need) => need <= species).length;
/** The visited county that needs the fewest species for its next level. */
export function nearestCounty<R extends { species: number }>(rows: readonly R[]): R | undefined {
  const left = (r: R) => (COUNTY_LEVELS.find((need) => need > r.species) ?? Infinity) - r.species;
  return rows.filter((r) => r.species > 0 && left(r) < Infinity).sort((a, b) => left(a) - left(b) || b.species - a.species)[0];
}

/** Nothing to show until the user gives or corrects the observer name. */
export const nameMissing = (d: PesakastData) =>
  d.state === 'no_name' || d.state === 'invalid_name' || (d.state === 'not_found' && !d.records);

export function achievement(d: PesakastData, id: AchievementId, period = 0): Achievement {
  const levels = d.defs.find((x) => x.id === id)?.levels ?? [];
  const value = d.values.find((v) => v.id === id && v.period === period)?.value ?? 0;
  const earned = levels.filter((need) => need <= value).length;
  const claimed = d.claims.reduce((max, c) => (c.id === id && c.period === period ? Math.max(max, c.level) : max), 0);
  const canClaim =
    !isReading(d) && (period === 0 || (period >= d.claimFrom && period <= d.year)) && !(id === 'uued' && d.partial);
  return {
    id, period, value, levels, earned, claimed,
    waiting: canClaim && earned > claimed,
    shown: period !== 0 && period < d.claimFrom ? earned : claimed,
  };
}

function periodsOf(d: PesakastData, yearly: boolean): number[] {
  if (!yearly) return [0];
  return Array.from({ length: Math.max(0, d.year - d.claimFrom + 1) }, (_, i) => d.claimFrom + i);
}

/** Every achievement with an egg, one egg each, also from an earlier year that was left unclaimed. */
export function waitingEggs(d: PesakastData): Achievement[] {
  return d.defs
    .flatMap((def) => periodsOf(d, def.yearly).map((p) => achievement(d, def.id as AchievementId, p)))
    .filter((a) => a.waiting);
}

/** Claimed levels out of all levels: career ones and the best year of the yearly ones, so nothing is lost at New Year. */
export function totals(d: PesakastData): { got: number; all: number } {
  const claimed = (yearly: boolean, period: number) =>
    d.defs.reduce((sum, def) => sum + (def.yearly === yearly ? achievement(d, def.id as AchievementId, period).claimed : 0), 0);
  return {
    got: claimed(false, 0) + Math.max(0, ...periodsOf(d, true).map((year) => claimed(true, year))),
    all: d.defs.reduce((sum, def) => sum + def.levels.length, 0),
  };
}

/** Levels needed for each title; the names are in pesakastTexts. */
export const RANKS = [0, 15, 40, 70, 100, 130, 160, 190, 230] as const;
export const rankOf = (levels: number) => RANKS.filter((need) => need <= levels).length - 1;

export function firstYear(d: PesakastData): number {
  return d.values.reduce((min, v) => (v.period > 0 && v.period < min ? v.period : min), d.year);
}
