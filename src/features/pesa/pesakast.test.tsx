// src/features/pesa/pesakast.test.tsx
// P218d: how Pesakast counts eggs and levels, and the page itself with a stand-in server.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PesaTab } from './PesaTab';
import { achievement, countyLevel, GROUP_IDS, missingRarities, missingSpecies, nearestCounty, rankOf, RANKS, rarestBirds, rarestFirst, totals, waitingEggs, type BirdCounts, type Claim, type PesakastData, type SpeciesItem, type Story, type Target, type YearDetails } from './pesakastData';
import { countyList, dayWhere, describe as describeAchievement, discoveredText, leadText, levelStatus, monthsText, mostText, flockText, nextLevelText, num, plainName, rangeText, RANK_NAMES, missedText, raceText, raceTitle, shortRange, tileName, updatedText } from './pesakastTexts';
import { biggestDays, dayOfYear, daysInMonth, daysLeft, lastDay, longestBreak, longestStreak, milestones, missedMonths, monthsAhead, raceOf, todayIso, weekdayOf } from './yearMath';
import { newBirds } from './newBirds';
import { Shelf } from './RarityHunt';
import { Bars } from './StoryParts';
import { goToPesaView, readPesaView, type PesaView } from './pesaNav';

const h = vi.hoisted(() => ({
  auth: { role: 'user_level_2', permissions: ['pesakast.view'], user: { id: 'u1' } as { id: string } | null, loading: false },
  rpc: vi.fn(),
  save: vi.fn(),
  name: 'Mari Mets',
  full: false,
}));
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));
vi.mock('@/lib/elurikkusObserver', () => ({ ELURIKKUS_OBSERVER_SAVED_EVENT: 'saved', loadElurikkusObserver: () => h.name, saveElurikkusObserver: h.save }));
vi.mock('@/features/finds/useBirdPictures', () => ({ useAvatars: () => ({ Veetallaja: 'https://x/v.webp' }), useSpeciesPhotos: () => ({}) }));
vi.mock('@/lib/speciesMeta', () => ({ loadSpeciesMeta: () => { if (h.full) throw new Error('quota'); return { 'Laaner\u00e4hn': { name: 'Laaner\u00e4hn', rarityLevel: 'mega' }, 'V\u00e4\u00e4nkael': { name: 'V\u00e4\u00e4nkael', rarityLevel: 'rare' }, 'Mustr\u00e4hn': { name: 'Mustr\u00e4hn', rarityLevel: 'none' } }; } }));
vi.mock('@/features/settings/SettingsTab', () => ({ default: () => <p>seaded</p> }));

const sample = (over: Partial<PesakastData> = {}): PesakastData => ({
  state: 'ok', year: 2026, claimFrom: 2026,
  defs: [
    { id: 'liigid', yearly: false, levels: [50, 100, 200, 300] },
    { id: 'ringreis', yearly: false, levels: [3, 7, 11, 15] },
    { id: 'rahnid', yearly: false, levels: [3, 5, 7, 9] },
    { id: 'uued', yearly: true, levels: [1, 5, 15, 25] },
    { id: 'kuud', yearly: true, levels: [3, 6, 9, 12] },
  ],
  values: [
    { id: 'liigid', period: 0, value: 213 }, { id: 'ringreis', period: 0, value: 2 }, { id: 'rahnid', period: 0, value: 8 },
    { id: 'uued', period: 2026, value: 22 }, { id: 'kuud', period: 2026, value: 8 }, { id: 'kuud', period: 2025, value: 10 },
  ],
  seen: { rahnid: ['V\u00e4\u00e4nkael'] },
  rarities: [{ name: 'Veetallaja', date: '2026-05-23' }],
  counties: [{ period: 0, county: 'Tartu maakond', species: 146 }, { period: 0, county: 'L\u00e4\u00e4ne-Viru maakond', species: 1 }],
  years: [{
    year: 2026, months: [15, 7, 36, 31, 46, 5, 0, 0, 0, 0, 24, 7],
    best: { date: '2026-05-23', species: 12, counties: ['L\u00e4\u00e4ne maakond', 'P\u00e4rnu maakond'], bird: 'Randtiir' },
    first: { date: '2026-01-01', species: 11, counties: ['Tartu maakond'], bird: null },
    bird: { name: 'Merikotkas', days: 8 },
    fresh: ['Urvalind', 'Kodukakk', 'Sinirind', 'Suurr\u00fcdi', 'Randtiir', 'Metskiur', 'Randkiur'].map((name, i) => ({ name, date: `2026-11-2${8 - i}`, rare: name === 'Randkiur' })),
  }],
  countyCards: [
    { period: 0, county: 'Tartu maakond', first: '2020-05-19', days: 108, top: { name: 'Rasvatihane', days: 13 }, only: ['Harakas', '\u00d6\u00f6bik', 'V\u00e4ike-konnakotkas'] },
    { period: 0, county: 'L\u00e4\u00e4ne-Viru maakond', first: '2022-09-02', days: 1, top: null, only: [] },
  ],
  notes: { bestDay: '2022-04-09', topCounty: 'Tartu maakond', flock: 'Sookurg', favourite: 'Hiireviu' },
  records: 986, updatedAt: '2026-12-24T18:00:00Z', partial: false, claims: [], ...over,
});
const yearlyDefs = ['aastaliigid', 'aastapaevad', 'uued', 'mai', 'kuud', 'harulaastas'].map((id) => ({ id, yearly: true, levels: id === 'kuud' ? [3, 6, 9, 12] : [1, 5, 15, 25] }));
const claim = (id: string, level: number, period = 0): Claim => ({ id, level, period });
const eggs = (d: PesakastData) => waitingEggs(d).map((a) => `${a.id}:${a.period}:${a.earned}`);

const SPECIES: SpeciesItem[] = [
  { name: 'Mustr\u00e4hn', group: 'rahnid', protected: false }, { name: 'Must-toonekurg', group: 'haigrud', protected: true },
  { name: 'V\u00e4\u00e4nkael', group: 'rahnid', protected: false }, { name: 'Laaner\u00e4hn', group: 'rahnid', protected: true },
];

const STORY: Story = {
  day: { date: '2022-04-09', species: 3, records: 5, counties: ['Saare maakond'], birds: ['Mustr\u00e4hn', 'Tundmatu', 'V\u00e4\u00e4nkael'], fresh: ['V\u00e4\u00e4nkael'] },
  dayRecords: [{ date: '2020-05-19', n: 2 }, { date: '2022-04-09', n: 3 }],
  nextDays: [{ date: '2024-04-06', n: 2, counties: ['Tartu maakond'] }],
  busyDays: [{ date: '2022-04-09', n: 5, counties: ['Saare maakond'] }],
  path: [{ n: 1, name: 'Ohakalind', date: '2020-05-19' }, { n: 50, name: 'Tutkas', date: '2021-04-13' }, { n: 213, name: 'Urvalind', date: '2026-11-28' }],
  years: [{ year: 2025, records: 600, days: 100, species: 112, bird: 'Hall\u00f5gija', date: '2025-01-04' }, { year: 2026, records: 386, days: 98, species: 119, bird: 'Hiireviu', date: '2026-01-01' }],
  months: [{ year: 2025, month: 4, days: 9 }, { year: 2026, month: 4, days: 10 }, { year: 2026, month: 5, days: 8 }],
  weekdays: [8, 17, 14, 17, 25, 67, 51], streak: { from: '2025-10-11', to: '2025-10-15', days: 5 },
  winter: { months: [24, 34, 31], bird: { name: 'Merikotkas', days: 6 }, only: ['Kirjuhahk'] },
  islands: { saare: 54, hiiu: 20, both: 5, only: ['V\u00e4iketiir'] },
  flocks: [{ name: 'Vares', n: 500, date: '2021-01-30', county: 'Tartu maakond' }, { name: 'Sookurg', n: 275, date: '2024-09-14', county: null }],
};
const EMPTY: Story = { day: null, dayRecords: [], nextDays: [], busyDays: [], path: [], years: [], months: [], weekdays: [0, 0, 0, 0, 0, 0, 0], streak: null, winter: { months: [0, 0, 0], bird: null, only: [] }, islands: { saare: 0, hiiu: 0, both: 0, only: [] }, flocks: [] };

const YEAR: YearDetails = {
  days: [{ date: '2026-01-01', n: 11, fresh: 0 }, { date: '2026-05-23', n: 12, fresh: 3 }, { date: '2026-11-28', n: 1, fresh: 1 }],
  race: [{ date: '2026-01-01', n: 11 }, { date: '2026-05-23', n: 119 }], before: [{ date: '2025-01-04', n: 4 }, { date: '2025-10-25', n: 112 }],
  seasons: [{ id: 'talv', species: 24, days: 7, fresh: 0, bird: 'Merikotkas', birdDays: 4, birdFresh: false }, { id: 'suvi', species: 5, days: 3, fresh: 2, bird: 'Tutkas', birdDays: 1, birdFresh: true }],
  numbers: { Urvalind: 213 }, rare: [{ name: 'Veetallaja', date: '2026-05-23', county: 'P\u00e4rnu maakond' }, { name: 'Halltsiitsitaja', date: '2026-04-18', county: 'P\u00f5lva maakond' }],
  flock: { name: 'Suurr\u00fcdi', n: 196, date: '2026-05-30', county: 'Saare maakond' }, missed: [{ name: 'Tuuletallaja', days: 8 }],
};

describe('counting', () => {
  it('finds the rarest bird of a day: rarities first, never a name the list does not know', () => {
    expect(rarestBirds(['Mustr\u00e4hn', 'Tundmatu', 'Laaner\u00e4hn', 'V\u00e4\u00e4nkael'], SPECIES, [])).toEqual({ names: ['Laaner\u00e4hn', 'V\u00e4\u00e4nkael', 'Mustr\u00e4hn', 'Tundmatu'], rarest: 'Laaner\u00e4hn' });
    expect(rarestBirds(['Mustr\u00e4hn', 'Laaner\u00e4hn'], SPECIES, [{ name: 'Mustr\u00e4hn', date: '2026-01-01' }]).rarest).toBe('Mustr\u00e4hn');
    expect(rarestBirds(['Tundmatu'], SPECIES, []).rarest).toBeUndefined();
  });
  it('writes a streak and a flock', () => {
    expect(rangeText('2025-10-11', '2025-10-15')).toBe('11.\u201315.10.2025');
    expect(rangeText('2025-09-30', '2025-10-02')).toBe('30.09.2025 \u2013 02.10.2025');
    expect(flockText(500, 1)).toBe('Siin on 500 lindu, just nii palju neid oli.');
    expect(flockText(4800, 5)).toContain('umbes 5 lindu');
  });
  it('gives one egg per achievement, only when a level is not claimed yet', () => {
    expect(eggs(sample())).toEqual(['liigid:0:3', 'rahnid:0:3', 'uued:2026:3', 'kuud:2026:2']);
    expect(eggs(sample({ claims: [claim('liigid', 2), claim('rahnid', 3)] }))).toEqual(['liigid:0:3', 'uued:2026:3', 'kuud:2026:2']);
  });
  it('has no eggs while the history is being read, and no new-species egg when records are missing', () => {
    expect(eggs(sample({ state: 'loading' }))).toEqual([]);
    expect(eggs(sample({ partial: true }))).not.toContain('uued:2026:3');
  });
  it('shows years before claiming began as earned, without eggs', () => {
    const a = achievement(sample(), 'kuud', 2025);
    expect([a.shown, a.waiting]).toEqual([3, false]);
  });
  it('keeps an unclaimed egg of last year in the next year', () => {
    const d = sample({ year: 2027 });
    expect(eggs(d)).toContain('kuud:2026:2');
    expect(levelStatus(achievement(d, 'kuud', 2026), 3, 2027).tone).toBe('left');
    expect(totals(d)).toEqual({ got: 0, all: 20 });
  });
  it('keeps a claimed level when the number falls', () => {
    const d = sample({ values: [{ id: 'liigid', period: 0, value: 90 }], claims: [claim('liigid', 3)] });
    const a = achievement(d, 'liigid');
    expect([a.value, a.shown, a.waiting]).toEqual([90, 3, false]);
    expect(levelStatus(a, 3, 2026).tone).toBe('got');
    expect(levelStatus(a, 4, 2026).text).toBe('Puudu 210');
  });
  it('lists all 15 counties, most species first', () => {
    const rows = countyList(sample(), 0);
    expect(rows).toHaveLength(15);
    expect(rows.slice(0, 2)).toEqual([{ name: 'Tartumaa', species: 146 }, { name: 'L\u00e4\u00e4ne-Virumaa', species: 1 }]);
    expect(countyList(sample(), 2026).every((r) => r.species === 0)).toBe(true);
  });
  it('ranks rarities by the number of observers and lists what is missing, protected species too', () => {
    const finds = [{ name: 'Veetallaja', date: '2026-05-23' }, { name: 'Tundmatu', date: '2026-01-01' }, { name: 'Halltsiitsitaja', date: '2025-06-06' }];
    expect(rarestFirst(finds, COUNTS.data).map((r) => r.name)).toEqual(['Halltsiitsitaja', 'Veetallaja', 'Tundmatu']);
    expect(missingRarities(finds, COUNTS.data).map((r) => r.name)).toEqual(['Punakurk-kaur', 'Must-toonekurg']);
  });
  it('lists the missing species of a group, the most recorded ones first', () => {
    const d = sample();
    expect(missingSpecies(d, 'rahnid', SPECIES)).toEqual(['Mustr\u00e4hn', 'Laaner\u00e4hn']);
    expect(missingSpecies(d, 'kaitse', SPECIES)).toEqual(['Must-toonekurg', 'Laaner\u00e4hn']);
    expect(missingSpecies(d, 'liigid', SPECIES)).toEqual(['Mustr\u00e4hn', 'Must-toonekurg', 'Laaner\u00e4hn']);
    expect(missingSpecies(d, 'talv', SPECIES)).toEqual([]);
    expect(missingSpecies(d, 'rahnid', undefined)).toEqual([]);
    for (const over of [{ partial: true }, { state: 'loading' }, { state: 'not_found' }] as const) expect(missingSpecies(sample(over), 'rahnid', SPECIES)).toEqual([]);
  });
  it('has a name and a picture for every group', () => {
    expect(GROUP_IDS).toHaveLength(29);
    expect(new Set(GROUP_IDS.map(plainName)).size).toBe(29);
  });
  it('says what the next level needs', () => {
    expect(nextLevelText(achievement(sample(), 'rahnid'))).toBe('Merikotkani on puudu 1 liik');
    expect(nextLevelText(achievement(sample(), 'rahnid'), true)).toBe('Merikotkani j\u00e4i puudu 1 liik');
    // The claimed level stays when the number falls, so the text is about the level after it.
    expect(nextLevelText(achievement(sample({ values: [], claims: [claim('liigid', 2)] }), 'liigid'))).toBe('Rongani on puudu 200 liiki');
    expect(nextLevelText({ ...achievement(sample(), 'rahnid'), value: 9 })).toBe('K\u00f5ik tasemed on k\u00e4es');
    // P236: every level has its name form.
    const six = { ...achievement(sample(), 'rahnid'), levels: [1, 2, 3, 4, 5, 6], shown: 0 };
    expect(six.levels.map((_, i) => nextLevelText({ ...six, value: i }).replace(/ on .*/, ''))).toEqual(
      ['P\u00f6ialpoisini', 'Paskn\u00e4\u00e4rini', 'Rongani', 'Merikotkani', 'Kassikakuni', 'Suitsup\u00e4\u00e4sukeseni']);
  });
  it('gives each county the bird of its level and finds the one closest to the next', () => {
    expect([0, 1, 24, 25, 75, 149, 150].map(countyLevel)).toEqual([0, 1, 1, 2, 3, 3, 4]);
    expect(nearestCounty([{ species: 200 }, { species: 146 }, { species: 24 }, { species: 0 }])).toEqual({ species: 24 });
    expect(nearestCounty([{ species: 150 }, { species: 0 }])).toBeUndefined();
    expect(discoveredText([])).toBe('Oled k\u00f5ik maakonnad avastanud.');
    expect(discoveredText(['Raplamaa', 'Valgamaa', 'V\u00f5rumaa'])).toBe('Sinu esimest lindu ootavad veel Raplamaa, Valgamaa ja V\u00f5rumaa.');
  });
  it('tells the story of a year', () => {
    const before = [{ date: '2025-01-04', n: 4 }, { date: '2025-03-01', n: 20 }, { date: '2025-10-25', n: 30 }];
    const race = raceOf([{ date: '2026-01-01', n: 11 }, { date: '2026-04-01', n: 28 }, { date: '2026-11-07', n: 37 }], before, '2026-12-26');
    expect(race).toEqual({ now: 37, then: 30, lead: { date: '2026-11-07', again: true }, most: { date: '2026-01-01', n: 11 } });
    expect([raceTitle(race, 2026, false), raceText(race, 2026, false), leadText(race.lead!), mostText(race.most!)])
      .toEqual(['Oled 7 liiki ees', '2025. aastal oli sul selleks ajaks 30 liiki.', 'L\u00e4ksid viimati ette 7. novembril.', 'Suurim edu oli 11 liiki, 1. jaanuaril.']);
    const spring = raceOf([{ date: '2026-01-01', n: 11 }], before, '2026-03-02');
    expect([spring.then, spring.lead, raceTitle(spring, 2026, false)]).toEqual([20, null, 'Oled 9 liiki taga']);
    expect(raceTitle(race, 2026, true)).toBe('7 liiki rohkem kui 2025. aastal');
    expect(raceTitle(raceOf([], [], '2026-12-31'), 2026, false)).toBe('Praegu on viik');
    expect([dayOfYear('2026-01-01'), dayOfYear('2024-02-29'), dayOfYear('2024-12-31'), daysLeft('2026-12-26'), daysLeft('2026-12-31')]).toEqual([1, 60, 365, 5, 0]);
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(missedText(2026, false, 5)).toBe('2025. aastal n\u00e4gid neid, t\u00e4navu veel mitte. Aasta l\u00f5puni on 5 p\u00e4eva.');
    expect(missedText(2026, false, 200)).not.toContain('l\u00f5puni');
    expect(missedText(2025, true, 5)).toBe('2024. aastal n\u00e4gid neid, 2025. aastal mitte.');
    expect(monthsText(sample().years[0].months)).toBe('Liike kuude kaupa. Parim kuu oli mai.');
    expect(dayWhere(sample().years[0].best!)).toBe('23.05.2026, L\u00e4\u00e4nemaa ja P\u00e4rnumaa');
  });
  it('writes the notes in Estonian', () => {
    const d = sample();
    expect(describeAchievement(d, { ...achievement(d, 'liigid'), id: 'yhelpaeval' })).toContain('Sinu rekord on 9. aprillist 2022.');
    expect(describeAchievement(d, { ...achievement(d, 'liigid'), id: 'maakonnas' })).toContain('on Tartumaa.');
  });
});

function Page() {
  const [view, setView] = useState<PesaView>(readPesaView);
  useEffect(() => {
    const onPop = () => setView(readPesaView());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><PesaTab view={view} onNavigate={(v) => { if (goToPesaView(v)) setView(v); }} onOpenMap={openMap} /></QueryClientProvider>;
}
const openMap = vi.fn();
const COUNTS = {
  data: [
    { name: 'Punakurk-kaur', observers: 684, protected: false }, { name: 'Must-toonekurg', observers: 524, protected: true },
    { name: 'Veetallaja', observers: 356, protected: false }, { name: 'Halltsiitsitaja', observers: 59, protected: false },
  ],
  error: null as { message: string } | null,
};
const BIRDS: BirdCounts = {
  birds: 8717, records: 991, months: [931, 286, 1280, 1635, 551, 49, 168, 497, 796, 1759, 443, 322],
  species: [{ name: 'Sookurg', n: 617, times: 21 }, { name: 'Vares', n: 507, times: 1 }],
  days: [{ date: '2021-01-30', n: 621, species: 6, counties: ['Tartu maakond'] }, { date: '2020-10-03', n: 575, species: 7, counties: [] }],
  dayBirds: [{ name: 'K\u00fcnnivares', n: 50 }],
};
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const back = () => act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 30)); });
const counties = () => screen.getAllByRole('button', { name: /maa\s*\d+/ }).map((b) => b.textContent);
const openPage = async () => { fireEvent.click(await button(/^Pesakast/)); await screen.findByRole('heading', { name: 'Pesakast', level: 1 }); };
let server: PesakastData;
let story: Story | null = null;
let details: YearDetails | null = null;
let targets: Target[] = [];
let birds: BirdCounts | null = null;
let user = 0;

describe('titles', () => {
  it('keeps the title at New Year: the best year counts', () => {
    const claims = [claim('liigid', 3), claim('uued', 3, 2026), claim('kuud', 2, 2026)];
    expect(totals(sample({ claims }))).toEqual({ got: 8, all: 20 });
    expect(totals(sample({ claims, year: 2027 }))).toEqual({ got: 8, all: 20 });
    expect(totals(sample({ claims: [...claims, claim('uued', 4, 2027), claim('kuud', 4, 2027)], year: 2027 }))).toEqual({ got: 11, all: 20 });
  });
  it('gives a title from the first level on', () => {
    expect([0, 14, 15, 99, 126, 130, 189, 190, 200].map((n) => RANK_NAMES[rankOf(n)])).toEqual(['Algaja', 'Algaja', 'Linnus\u00f5ber', 'Kogenud vaatleja', 'Linnutundja', 'Meister', 'Suurmeister', 'Legend', 'Legend']);
    expect(RANK_NAMES).toHaveLength(RANKS.length);
  });
  it('writes thousands apart', () => {
    expect([0, 999, 1000, 8717, 200000, 1234567].map(num)).toEqual(['0', '999', '1\u00a0000', '8\u00a0717', '200\u00a0000', '1\u00a0234\u00a0567']);
  });
});

describe('the yearly sheets', () => {
  it('counts days in a row, the longest break and the calendar', () => {
    const days = ['2026-01-01', '2026-03-23', '2026-03-24', '2026-03-25', '2026-06-24', '2026-11-01'];
    expect(longestStreak(days)).toBe(3);
    expect(longestStreak([])).toBe(0);
    expect(longestBreak(days)).toEqual({ from: '2026-06-25', to: '2026-10-31', days: 129 });
    expect(longestBreak(['2026-01-01', '2026-01-02'])).toBeNull();
    expect([weekdayOf('2026-05-01'), weekdayOf('2026-12-26'), weekdayOf('2026-06-01')]).toEqual([4, 5, 0]);
    expect([daysInMonth(2024, 2), daysInMonth(2026, 2), daysInMonth(2026, 12)]).toEqual([29, 28, 31]);
    expect([lastDay(2025, true, '2026-12-26'), lastDay(2026, false, '2026-12-26'), lastDay(2027, false, '2026-12-31')]).toEqual(['2025-12-31', '2026-12-26', '2027-01-01']);
  });
  it('finds the milestones and the biggest days of the year', () => {
    const race = [{ date: '2026-01-01', n: 11 }, { date: '2026-03-08', n: 27 }, { date: '2026-04-03', n: 55 }];
    expect(milestones(race, 55)).toEqual([{ date: '2026-03-08', n: 25 }, { date: '2026-04-03', n: 50 }]);
    expect(milestones(race, 50)).toEqual([{ date: '2026-03-08', n: 25 }]);
    expect(biggestDays(race).map((d) => d.n)).toEqual([28, 16, 11]);
  });
  it('writes the dates to look for a bird', () => {
    expect(shortRange('2026-12-29', '2027-01-07')).toBe('29.\u00a0dets \u2013 7.\u00a0jaan');
    expect(shortRange('2027-01-11', '2027-01-20')).toBe('11.\u201320.\u00a0jaan');
    expect(shortRange('2027-05-01', '2027-05-01')).toBe('1.\u00a0mai');
    expect([...monthsAhead('2026-12-27')]).toEqual([12, 1]);
    expect([...monthsAhead('2027-01-31')]).toEqual([1, 2, 3]);
  });
  it('calls a month missed only when it is over', () => {
    const months = [1, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const earlier = [{ year: 2024, months: [0, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, { year: 2025, months: [0, 7, 0, 9, 0, 0, 0, 0, 0, 0, 0, 0] }, { year: 2027, months: Array(12).fill(50) }];
    expect(missedMonths(2026, months, earlier, '2026-04-20', false)).toEqual([{ month: 2, best: 7, years: [2024, 2025] }]);
    expect(missedMonths(2026, months, earlier, '2026-12-31', true)).toHaveLength(10);
    expect(missedMonths(2026, months, earlier, '2026-12-31', false)).toHaveLength(9); // December is still open
    expect(missedMonths(2020, [0, 0, 3, 0, ...Array(8).fill(1)], earlier, '2020-12-31', true).map((m) => m.month)).toEqual([4]);
    expect(missedMonths(2026, months, earlier, '2026-12-31', true)[0]).toEqual({ month: 4, best: 9, years: [2025] });
  });
});

describe('Pesakast page', () => {
  beforeEach(() => {
    window.history.pushState(null, '', '/');
    user += 1; // the page keeps the last result per user
    h.auth = { role: 'user_level_2', permissions: ['pesakast.view'], user: { id: `user${user}` }, loading: false };
    h.name = 'Mari Mets';
    server = sample();
    story = STORY;
    details = YEAR;
    birds = BIRDS;
    targets = [{ name: 'Kr\u00fc\u00fcsel', years: 10, county: 'Saare maakond', from: '2026-12-27', to: '2027-01-05', months: [30, 10, 49, 95, 127, 61, 77, 61, 46, 118, 56, 21] }, { name: 'J\u00e4\u00e4kajakas', years: 4, county: null, from: null, to: null }];
    openMap.mockReset();
    h.save.mockReset().mockResolvedValue('account');
    h.rpc.mockReset().mockImplementation(async (fn: string, args: { p_id?: string; p_period: number; p_level: number }) => {
      if (fn === 'get_rarity_observer_counts') return COUNTS;
      if (fn === 'get_pesakast_species') return { data: SPECIES, error: null };
      if (fn === 'get_pesakast_year') { if (!details) throw new Error('offline'); return { data: details, error: null }; }
      if (fn === 'get_pesakast_birds') { if (!birds) throw new Error('offline'); return { data: birds, error: null }; }
      if (fn === 'get_pesakast_targets') return { data: targets, error: null };
      if (fn === 'get_pesakast_story') { if (!story) throw new Error('offline'); return { data: story, error: null }; }
      if (fn === 'get_pesakast_county') return { data: ['Metsvint', 'Merikotkas'], error: null };
      if (fn === 'get_my_pesakast') return { data: server, error: null };
      const add = args.p_id ? [claim(args.p_id, args.p_level, args.p_period)] : waitingEggs(server).map((a) => claim(a.id, a.earned, a.period));
      server = { ...server, claims: [...server.claims, ...add] };
      return { data: server.claims, error: null };
    });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  const LEVELS = [1, 5, 100000, 200000];
  const STORY_IDS = ['liigid', 'vaatlused', 'paevad', 'yhelpaeval', 'maakonnas', 'ringreis', 'aastad', 'talv', 'saared', 'parv'] as const;
  const collected = (over: Partial<PesakastData> = {}) => sample({
    defs: STORY_IDS.map((id) => ({ id, yearly: false, levels: LEVELS })), values: STORY_IDS.map((id) => ({ id, period: 0, value: 14 })),
    claims: STORY_IDS.map((id) => claim(id, 2)), ...over,
  });
  const openTile = async (id: (typeof STORY_IDS)[number]) => {
    fireEvent.click(await button(new RegExp(`^${tileName(id)}\\s*14/`)));
    return screen.findByRole('dialog');
  };
  const TOLD: Record<(typeof STORY_IDS)[number], string[]> = {
    liigid: ['Sinu teekond', 'Ohakalind', 'Kes see on?', '28.11.2026, k\u00f5ige uuem'], vaatlused: ['Aastate kaupa', 'K\u00f5ige tihedamad p\u00e4evad', '600'],
    paevad: ['Sinu kalender', 'Laup\u00e4ev, 67 p\u00e4eval', 'Aprill, 19 p\u00e4eval', '11.\u201315.10.2025'],
    yhelpaeval: ['9. aprill 2022', 'P\u00e4eva haruldasem lind', 'N\u00e4gid seda siis esimest korda.', 'Rekordi teekond', 'Tundmatu', '06.04.2024'],
    maakonnas: ['Tartumaa', '146', 'Rasvatihane'], ringreis: ['Sinu matkapass', '05.2020', 'Tartumaa, 19.05.2020', 'L\u00e4\u00e4ne-Virumaa, 02.09.2022'],
    aastad: ['Aasta esimene lind', 'Hall\u00f5gija', '01.01, aasta jooksul 119 liiki'], talv: ['Jaanuar', '34', 'N\u00e4htud 6 talvisel p\u00e4eval.', 'Kirjuhahk'],
    saared: ['Saaremaal', '54', 'V\u00e4iketiir'], parv: ['Siin on 500 lindu, just nii palju neid oli.', '500 isendit. 30.01.2021, Tartumaa', 'Sookurg'],
  };
  it('tells how far a long history is and keeps looking without a limit until it is ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const done = collected({ updatedAt: '2026-12-28T13:41:00Z', nextAt: '2026-12-28T19:41:00Z' });
    server = sample({ state: 'loading', records: 0, values: [], updatedAt: null, progress: { read: 85000, total: 234797, readyAt: new Date(2026, 11, 28, 16, 40).toISOString() } });
    render(<Page />);
    await openPage();
    expect(await screen.findByText('Loen sinu vaatlusi Elurikkusest: 85 000 / 234 797. Valmis umbes kell 16.40. V\u00f5id lehe sulgeda, lugemine j\u00e4tkub.')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000 * 60); });
    expect(screen.queryByText('Elurikkus vastab praegu aeglaselt.')).toBeNull();
    server = done;
    await act(async () => { await vi.advanceTimersByTimeAsync(31_000); });
    expect(screen.queryByText(/Loen sinu vaatlusi/)).toBeNull();
    expect(screen.getByText(/^Uuendatud /)).toBeTruthy();
  });
  it('puts every find of a long career on the shelf, a plank for every ten years', () => {
    const finds = [...Array.from({ length: 20 }, (_, i) => ({ name: `Lind ${i}`, date: '2002-05-01', times: 1, days: 1, county: null })), { name: 'Roher\u00e4hn', date: '1992-05-01', times: 1, days: 1, county: null }];
    const { container } = render(<QueryClientProvider client={new QueryClient()}><Shelf finds={finds} year={2026} frameOf={() => '#fff'} /></QueryClientProvider>);
    const years = [...container.querySelectorAll('.pk-shelf-year')].map((x) => x.textContent?.trim());
    expect(years.length).toBe(40);
    expect([years[0], years[36], years[37]]).toEqual(['1990', '2026', '']);
    expect(container.querySelectorAll('.pk-shelf-bird').length).toBe(21);
    expect(container.querySelectorAll('.pk-shelf-far').length).toBe(0);
  });
  it('marks a group with a new species until the group is opened', async () => {
    localStorage.clear();
    const base = sample();
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
    const fresh = [{ name: 'Tamme-kirjur\u00e4hn', date: day(10), rare: false }, { name: 'V\u00e4\u00e4nkael', date: day(200), rare: false }, { name: 'Urvalind', date: day(5), rare: false }];
    server = sample({ seen: { rahnid: ['V\u00e4\u00e4nkael', 'Tamme-kirjur\u00e4hn'] }, years: [{ ...base.years[0], fresh }], claims: [1, 2, 3].map((n) => claim('rahnid', n)) });
    expect(newBirds(server, 'rahnid', []).map((b) => b.name)).toEqual(['Tamme-kirjur\u00e4hn']); // old finds and other groups are no news
    expect(newBirds({ ...server, values: [{ id: 'rahnid', period: 0, value: 4 }] }, 'rahnid', [])).toEqual([]); // 4 of 9 is not half
    expect(newBirds({ ...server, partial: true }, 'rahnid', [])).toEqual([]);
    const { container, unmount } = render(<Page />);
    await openPage();
    await waitFor(() => expect(container.querySelectorAll('.pk-new').length).toBe(1));
    fireEvent.click(container.querySelector('.pk-new')!.closest('button')!);
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText('Uus liik')).toBeTruthy();
    expect(sheet.getByText(`Esimest korda n\u00e4htud ${day(10).split('-').reverse().join('.')}`)).toBeTruthy();
    expect(container.querySelectorAll('.pk-new').length).toBe(0);
    unmount();
    const again = render(<Page />); // still on Pesakast
    await screen.findByText('Linnur\u00fchmad');
    expect(again.container.querySelectorAll('.pk-new').length).toBe(0);
  });
  it('shows thin bars and the best year for a long career', () => {
    render(<Bars height={90} items={Array.from({ length: 37 }, (_, i) => ({ key: String(1990 + i), n: i === 30 ? 18819 : i, label: [] }))} />);
    expect(screen.getByText('K\u00f5ige rohkem aastal 2020: 18\u00a0819', { normalizer: (x) => x })).toBeTruthy();
    expect(screen.getAllByRole('listitem').length).toBe(37);
  });
  it('tells when the sightings were read and when they are read again', () => {
    const at = (h: number, m: number, d = 28) => new Date(2026, 11, d, h, m);
    expect(updatedText(at(15, 41).toISOString(), at(21, 41).toISOString(), at(16, 0))).toBe('Uuendatud t\u00e4na kell 15.41. J\u00e4rgmine uuendus p\u00e4rast kella 21.41. Tulemusi n\u00e4ed ainult sina.');
    expect(updatedText(at(9, 5, 27).toISOString(), at(15, 5, 27).toISOString(), at(16, 0))).toBe('Uuendatud 27.12.2026 kell 9.05. Tulemusi n\u00e4ed ainult sina.');
  });
  it.each(STORY_IDS)('tells the story of %s above the levels', async (id) => {
    server = collected();
    render(<Page />);
    await openPage();
    const sheet = await openTile(id);
    for (const text of TOLD[id]) expect((await within(sheet).findAllByText(text)).length).toBeGreaterThan(0);
    expect(within(sheet).getByText('Tasemed')).toBeTruthy();
  });
  it.each(STORY_IDS)('shows the levels of %s when the story is empty or part of the history is missing', async (id) => {
    server = collected({ partial: true, counties: [], countyCards: [] });
    story = EMPTY;
    render(<Page />);
    await openPage();
    const sheet = await openTile(id);
    await waitFor(() => expect(within(sheet).queryByText(/Loeme/)).toBeNull());
    expect(within(sheet).getByText('Tasemed')).toBeTruthy();
    for (const text of ['Sinu teekond', 'Aasta esimene lind', 'Rekordi teekond', 'Ainult talvel n\u00e4htud', 'Ainult saartelt']) expect(within(sheet).queryByText(text)).toBeNull();
  });
  it('offers a retry when the story does not load, and asks nothing while the history is being read', async () => {
    server = collected();
    story = null;
    render(<Page />);
    await openPage();
    const sheet = await openTile('talv');
    const again = await within(sheet).findByRole('button', { name: 'Proovi uuesti' }, { timeout: 4000 });
    expect(within(sheet).getByText('Tasemed')).toBeTruthy();
    story = STORY;
    fireEvent.click(again);
    expect(await within(sheet).findByText('Kirjuhahk')).toBeTruthy();
    cleanup();
    h.rpc.mockClear();
    act(() => { goToPesaView('hub'); });
    await waitFor(() => expect(readPesaView()).toBe('hub'));
    server = collected({ state: 'loading' });
    render(<Page />);
    await openPage();
    await openTile('talv');
    await waitFor(() => expect(h.rpc.mock.calls.map((c) => c[0])).toContain('get_my_pesakast'));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(h.rpc.mock.calls.map((c) => c[0])).not.toContain('get_pesakast_story');
  });
  it('opens an unvisited county from the passport, and Back returns to the tile', async () => {
    server = collected();
    render(<Page />);
    await openPage();
    act(() => { screen.getByRole('button', { name: /^Ringreis/ }).focus(); }); // a real click does this too
    const sheet = await openTile('ringreis');
    fireEvent.click(within(sheet).getByRole('button', { name: 'V\u00f5rumaa ootab' }));
    await waitFor(() => expect(readPesaView()).toBe('pesakast/maakonnad/leht'));
    const county = await screen.findByRole('dialog');
    expect(within(county).getByRole('heading', { name: 'V\u00f5rumaa' })).toBeTruthy();
    expect(await within(county).findByText('Metsvint')).toBeTruthy();
    act(() => { window.history.back(); });
    await waitFor(() => expect(readPesaView()).toBe('pesakast/maakonnad'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(await button('Tagasi'));
    await waitFor(() => expect(readPesaView()).toBe('pesakast'));
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Ringreis Eestis'));
  });

  it('hatches an egg, saves the level and goes on to the next egg', async () => {
    render(<Page />);
    expect(await screen.findByText('4 muna on valmis kooruma')).toBeTruthy();
    await openPage();
    fireEvent.click(await button(/: Eesti liigid$/));
    fireEvent.click(await button(/^V\u00f5ta vastu$/));
    expect(await screen.findByRole('heading', { name: 'Koorus!' }, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByText('Ronk, 213 liiki')).toBeTruthy();
    expect(h.rpc).toHaveBeenCalledWith('claim_pesakast', { p_id: 'liigid', p_period: 0, p_level: 3 });
    fireEvent.click(await button(/^J\u00e4rgmine muna$/));
    expect(await screen.findByRole('heading', { name: 'Muna on valmis!' })).toBeTruthy();
    await back();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('3/20 taset')).toBeTruthy();
    expect(screen.getByText('3 muna on valmis kooruma')).toBeTruthy();
    await back();
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
  });

  it('claims all eggs at once', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/^V\u00f5ta k\u00f5ik vastu$/));
    expect(await screen.findByRole('heading', { name: 'Koorus!' })).toBeTruthy();
    expect(h.rpc).toHaveBeenCalledWith('claim_pesakast', {});
    fireEvent.click(await button('Pesakasti'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(/valmis kooruma/)).toBeNull();
  });

  it('keeps the egg and says so when saving fails', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/: Eesti liigid$/));
    h.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PT409', message: 'history loading' } });
    fireEvent.click(await button(/^V\u00f5ta vastu$/));
    expect(await screen.findByText(/Vaatlusi alles loetakse/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Muna on valmis!' })).toBeTruthy();
  });

  it('asks again while the server reads the history', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server = sample({ state: 'loading' });
    render(<Page />);
    await openPage();
    expect(await screen.findByText(/Loeme sinu vaatlusi Elurikkusest/)).toBeTruthy();
    expect(screen.queryByText(/valmis kooruma/)).toBeNull();
    server = sample();
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    expect(await screen.findByText('4 muna on valmis kooruma')).toBeTruthy();
    const calls = h.rpc.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(h.rpc.mock.calls.length).toBe(calls);
  });

  it('asks for the name first and loads after it is saved', async () => {
    server = { ...sample({ state: 'no_name', values: [], records: 0 }) };
    h.name = '';
    render(<Page />);
    await openPage();
    fireEvent.change(await screen.findByLabelText('Vaatleja nimi'), { target: { value: 'Mari Mets' } });
    h.save.mockResolvedValueOnce('device');
    fireEvent.click(await button('Salvesta'));
    expect(await screen.findByText(/Nime ei saanud salvestada/)).toBeTruthy();
    h.save.mockImplementation(async () => { h.name = 'Mari Mets'; server = sample(); return 'account'; });
    fireEvent.click(await button('Salvesta'));
    expect(await screen.findByText('4 muna on valmis kooruma')).toBeTruthy();
    expect(screen.queryByLabelText('Vaatleja nimi')).toBeNull();
  });

  it('offers a retry when the page cannot be loaded', async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } });
    render(<Page />);
    await openPage();
    fireEvent.click(await button('Proovi uuesti'));
    expect(await screen.findByText('4 muna on valmis kooruma')).toBeTruthy();
  });

  it('shows the lock without Premium and asks the server nothing', async () => {
    h.auth = { ...h.auth, role: 'user_level_1', permissions: [] };
    render(<Page />);
    fireEvent.click(await button(/^Pesakast/));
    expect(await screen.findByText('Pesakast on Premiumi osa')).toBeTruthy();
    expect(h.rpc).not.toHaveBeenCalled();
    expect(readPesaView()).toBe('hub');
  });

  it('a reload with an open egg shows the page, one step from Pesa', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/: Eesti liigid$/));
    await screen.findByRole('dialog');
    cleanup();
    render(<Page />);
    await waitFor(() => expect(readPesaView()).toBe('pesakast'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await back();
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
  });

  it('does not celebrate a level the server did not save', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/: Eesti liigid$/));
    h.rpc.mockResolvedValueOnce({ data: [claim('liigid', 2)], error: null });
    server = sample({ values: [{ id: 'liigid', period: 0, value: 120 }], claims: [claim('liigid', 2)] });
    fireEvent.click(await button(/^V\u00f5ta vastu$/));
    expect(await screen.findByText(/on vahepeal muutunud/)).toBeTruthy();
    expect(screen.queryByText('Koorus!')).toBeNull();
    fireEvent.click(await button('Pesakasti'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('120/200')).toBeTruthy();
  });

  it('starts asking again after a claim during reading, and the retry works', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/: Eesti liigid$/));
    const before = h.rpc.mock.calls.length;
    h.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PT409', message: 'history loading' } });
    fireEvent.click(await button(/^V\u00f5ta vastu$/));
    await screen.findByText(/Vaatlusi alles loetakse/);
    await waitFor(() => expect(h.rpc.mock.calls.slice(before).map((c) => c[0])).toContain('get_my_pesakast'));
    fireEvent.click(await button(/^V\u00f5ta vastu$/));
    expect(await screen.findByRole('heading', { name: 'Koorus!' }, { timeout: 2000 })).toBeTruthy();
  });

  it('a higher level of the same achievement is a new, closed egg', async () => {
    server = sample({ values: [{ id: 'liigid', period: 0, value: 120 }] });
    render(<Page />);
    await screen.findByText(/valmis kooruma/);
    cleanup();
    h.rpc.mockImplementationOnce(() => new Promise(() => {})); // the refresh is still on its way when the egg is claimed
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/: Eesti liigid$/));
    fireEvent.click(await button(/^V\u00f5ta vastu$/));
    server = { ...server, values: [{ id: 'liigid', period: 0, value: 213 }] };
    await screen.findByText('Paskn\u00e4\u00e4r, 120 liiki', {}, { timeout: 2000 });
    fireEvent.click(await button(/^J\u00e4rgmine muna$/));
    expect(await screen.findByRole('heading', { name: 'Muna on valmis!' })).toBeTruthy();
  });

  it('drops an answer about the old name when the new name reaches the account', async () => {
    let old: (v: unknown) => void = () => {};
    h.rpc.mockImplementationOnce(() => new Promise((r) => { old = r; }));
    render(<Page />);
    await openPage();
    server = sample({ values: [{ id: 'liigid', period: 0, value: 51 }] });
    act(() => { h.name = 'Uus Nimi'; window.dispatchEvent(new Event('saved')); });
    expect(await screen.findByText('51/100')).toBeTruthy();
    await act(async () => { old({ data: sample(), error: null }); });
    expect(screen.queryByText('213/300')).toBeNull();
  });

  it('gives the focus back to the button that opened the sheet', async () => {
    server = sample({ claims: [claim('liigid', 3)] });
    render(<Page />);
    await openPage();
    const tile = await button(/^Eesti liigid/);
    tile.focus();
    fireEvent.click(tile);
    await screen.findByRole('dialog');
    fireEvent.click(await button('Sulge'));
    await waitFor(() => expect(document.activeElement).toBe(tile));
  });

  it('opens the counties from Pesa and from Pesakast, and Back returns to the same place', async () => {
    server = sample({ counties: [...sample().counties, { period: 2025, county: 'P\u00e4rnu maakond', species: 9 }] });
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti\s*213 liiki, 2 maakonda/));
    expect(await screen.findByRole('heading', { name: 'Minu liigid maakonniti' })).toBeTruthy();
    expect(counties()[0]).toBe('Tartumaa146Rasvatihane, 13 p\u00e4eval3 liiki ainult siitMerikotkani on puudu 4 liiki');
    expect(counties()).toHaveLength(2);
    fireEvent.click(await button('2026'));
    fireEvent.click(await button('Eelmine aasta'));
    expect(counties()).toEqual(['P\u00e4rnumaa9Paskn\u00e4\u00e4rini j\u00e4i puudu 16 liiki']);
    await back();
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
    await openPage();
    fireEvent.click(await button('Minu liigid maakonniti'));
    expect(readPesaView()).toBe('pesakast/maakonnad');
    fireEvent.click(await button('Tagasi'));
    await waitFor(() => expect(readPesaView()).toBe('pesakast'));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Minu liigid maakonniti' })).toBeNull());
  });

  it('claiming everything does not pull the user off the county page', async () => {
    let answer: (v: unknown) => void = () => {};
    render(<Page />);
    await openPage();
    h.rpc.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    fireEvent.click(await button(/^V\u00f5ta k\u00f5ik vastu$/));
    fireEvent.click(await button('Minu liigid maakonniti'));
    await act(async () => { answer({ data: waitingEggs(server).map((a) => claim(a.id, a.earned, a.period)), error: null }); });
    expect(readPesaView()).toBe('pesakast/maakonnad');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(await button('Tagasi'));
    await waitFor(() => expect(readPesaView()).toBe('pesakast'));
    expect(screen.queryByText(/valmis kooruma/)).toBeNull();
  });

  it('leads to the name form when the county page opened before the answer', async () => {
    let answer: (v: unknown) => void = () => {};
    h.rpc.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    server = sample({ state: 'no_name', values: [], counties: [], records: 0 });
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    await act(async () => { answer({ data: server, error: null }); });
    fireEvent.click(await button('Vaatleja nimi'));
    expect(await screen.findByLabelText('Vaatleja nimi')).toBeTruthy();
    await back();
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
  });

  it('asks for the name instead of showing empty counties', async () => {
    server = sample({ state: 'no_name', values: [], counties: [], records: 0 });
    render(<Page />);
    fireEvent.click(await button(/Vajab vaatleja nime/));
    expect(await screen.findByLabelText('Vaatleja nimi')).toBeTruthy();
  });

  it('shows the rarest find first, opens a find and sorts by date', async () => {
    server = sample({ rarities: [
      { name: 'Veetallaja', date: '2026-05-23', county: 'P\u00e4rnu maakond', times: 4, days: 2 },
      { name: 'Halltsiitsitaja', date: '2025-06-06', county: 'Harju maakond', times: 1, days: 1 },
    ] });
    render(<Page />);
    await openPage();
    fireEvent.click(await button('Haruldused'));
    const rarest = await button(/haruldasem leid/);
    expect(rarest.textContent).toContain('Halltsiitsitaja');
    expect(rarest.textContent).toContain('06.06.2025, Harjumaa');
    expect(rarest.textContent).toContain('N\u00e4htud 1 kord');
    const cards = () => screen.getAllByRole('button', { name: /^\S+\s*N\u00e4htud \d+ kor\w+\s*\d\d\.\d\d\.\d{4}$/ }).map((b) => b.textContent);
    expect(cards()[0]).toContain('Halltsiitsitaja');
    expect(cards()[0]).not.toContain('vaatlejat');
    fireEvent.click(await button('Uuemad ees'));
    expect(cards()[0]).toContain('Veetallaja');
    expect(screen.getByText('Punakurk-kaur')).toBeTruthy();
    expect(screen.getByText('Must-toonekurg')).toBeTruthy();
    fireEvent.click(await button(/^Veetallaja/));
    const sheet = await screen.findByRole('dialog', { name: 'Veetallaja' });
    expect(sheet.textContent).toContain('P\u00e4rnumaa');
    expect(sheet.textContent).toContain('N\u00e4htud kokku4 korda');
    expect(sheet.textContent).toContain('356');
    await back();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('marks the rarities like the maps do, on the page and in the sheet of one', async () => {
    server = sample({ rarities: [{ name: 'V\u00e4\u00e4nkael', date: '2026-05-23', times: 1 }, { name: 'Veetallaja', date: '2026-05-22', times: 1 }] });
    COUNTS.data.push({ name: 'Laaner\u00e4hn', observers: 900, protected: false });
    try {
      render(<Page />);
      await openPage();
      fireEvent.click(await button('Haruldused'));
      const legend = await screen.findByText('M\u00e4rgid:');
      expect(legend.parentElement?.textContent).toBe('M\u00e4rgid:RHaruldaneMRPeaaegu v\u00f5imatu leida'); // no SR on this page
      expect(screen.getByText('Laaner\u00e4hn').closest('li')?.textContent).toBe('MRLaaner\u00e4hn, Peaaegu v\u00f5imatu leida');
      expect((await button(/^Veetallaja/)).textContent).toBe('VeetallajaN\u00e4htud 1 kord22.05.2026');
      fireEvent.click(await button(/^V\u00e4\u00e4nkael/));
      expect((await screen.findByRole('dialog', { name: 'V\u00e4\u00e4nkael' })).textContent).toContain('V\u00e4\u00e4nkaelRHaruldane');
    } finally { COUNTS.data.pop(); }
  });

  it('lists nothing as missing while the history is being read', async () => {
    server = sample({ state: 'loading' });
    render(<Page />);
    await openPage();
    fireEvent.click(await button('Haruldused'));
    expect(await button(/haruldasem leid/)).toBeTruthy();
    expect(screen.queryByText('Punakurk-kaur')).toBeNull();
  });

  it('still shows the finds when the observer counts cannot be loaded', async () => {
    h.rpc.mockImplementation(async (fn: string) => (fn === 'get_my_pesakast' ? { data: server, error: null } : { data: null, error: { message: 'x' } }));
    render(<Page />);
    await openPage();
    fireEvent.click(await button('Haruldused'));
    expect(await screen.findByText(/Vaatlejate arvu ei saanud laadida/, {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText('Veetallaja')).toBeTruthy();
  });

  const openOwn = async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(screen.getByRole('button', { name: /^Eesti liigid/ }));
    return screen.findByRole('dialog');
  };
  const claimed = [claim('liigid', 3), claim('rahnid', 3)];

  it('adds birds seen without a record: pick them, give a day or a year, change and delete them', async () => {
    server = sample({ own: [], claims: claimed });
    const known = h.rpc.getMockImplementation()!;
    const calls: unknown[] = [];
    h.rpc.mockImplementation(async (fn: string, args) => {
      if (fn === 'save_pesakast_own') {
        calls.push(args.p_items);
        const names = args.p_items.map((b: { name: string }) => b.name);
        server = { ...server, own: [...server.own!.filter((b) => !names.includes(b.name)), ...args.p_items] };
        return { data: server.own, error: null };
      }
      if (fn === 'delete_pesakast_own') { server = { ...server, own: server.own!.filter((b) => b.name !== args.p_name) }; return { data: server.own, error: null }; }
      return known(fn, args);
    });
    await openOwn();
    fireEvent.click(await button(/^\+?Lisa n\u00e4htud liike/));
    expect(await button('Vali linnud')).toBeDisabled();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'LAANE' } });
    expect(screen.queryByRole('button', { name: /^Mustr\u00e4hn/ })).toBeNull();
    fireEvent.click(await button(/^Laaner\u00e4hn/));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(await button(/^Mustr\u00e4hn/));
    expect(screen.queryByRole('button', { name: /^V\u00e4\u00e4nkael/ })).toBeNull(); // already seen
    fireEvent.click(await button('Edasi, valitud 2'));
    expect(await button('Puudu 2 aega')).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'K\u00f5igile sama aasta' }), { target: { value: '2018' } });
    const first = within(screen.getByRole('group', { name: 'Laaner\u00e4hn' }));
    fireEvent.click(first.getByRole('button', { name: 'Kuup\u00e4ev' }));
    expect(await button('Puudu 1 aeg')).toBeDisabled();
    fireEvent.change(first.getByLabelText(/^Kuup\u00e4ev:/), { target: { value: '2999-01-01' } });
    expect(await button('Puudu 1 aeg')).toBeDisabled();
    fireEvent.change(first.getByLabelText(/^Kuup\u00e4ev:/), { target: { value: '2019-04-07' } });
    fireEvent.click(await button('Lisa 2 liiki'));
    await screen.findByText('N\u00e4htud 07.04.2019');
    expect(calls).toEqual([[{ name: 'Laaner\u00e4hn', date: '2019-04-07' }, { name: 'Mustr\u00e4hn', date: '2018' }]]);
    expect(screen.getByText('N\u00e4htud aastal 2018')).toBeInTheDocument();

    fireEvent.click(await button('Muuda: Mustr\u00e4hn'));
    fireEvent.change(await screen.findByRole('combobox', { name: /^Ainult aasta/ }), { target: { value: '2015' } });
    fireEvent.click(await button('Salvesta'));
    await screen.findByText('N\u00e4htud aastal 2015');
    fireEvent.click(await button('Kustuta: Mustr\u00e4hn'));
    await waitFor(() => expect(screen.queryByText('N\u00e4htud aastal 2015')).toBeNull());
  });

  it('says so when a bird cannot be saved, and keeps what was typed', async () => {
    server = sample({ own: [{ name: 'Laaner\u00e4hn', date: '2018' }], claims: claimed });
    const known = h.rpc.getMockImplementation()!;
    h.rpc.mockImplementation(async (fn: string, args) => (/_own$/.test(fn) ? { data: null, error: { message: 'x' } } : known(fn, args)));
    await openOwn();
    fireEvent.click(await button(/^Kustuta/));
    await screen.findByText(/Muudatust ei saanud salvestada/);
    fireEvent.click(await button(/^Muuda/));
    fireEvent.click(await button('Salvesta'));
    await screen.findByText(/Muudatust ei saanud salvestada/);
    expect(screen.getByRole('combobox')).toHaveValue('2018');
  });

  it('stays closed when the sheet is closed while a bird is being saved', async () => {
    server = sample({ own: [{ name: 'Laaner\u00e4hn', date: '2018' }], claims: claimed });
    const known = h.rpc.getMockImplementation()!;
    let saved: (v: unknown) => void = () => {};
    h.rpc.mockImplementation(async (fn: string, args) => (fn === 'save_pesakast_own' ? new Promise((r) => { saved = r; }) : known(fn, args)));
    await openOwn();
    fireEvent.click(await button(/^Muuda/));
    fireEvent.click(await button('Salvesta'));
    fireEvent.click(await button('Sulge'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { saved({ data: server.own, error: null }); await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readPesaView()).toBe('pesakast');
  });

  it('offers no adding with an older server or a part of the history', async () => {
    server = sample({ claims: claimed });
    await openOwn();
    expect(screen.queryByText('Lisa n\u00e4htud liike')).toBeNull();
    cleanup();
    window.history.pushState(null, '', '/');
    h.auth.user = { id: 'other' };
    server = sample({ own: [], partial: true, claims: claimed });
    await openOwn();
    expect(screen.queryByText('Lisa n\u00e4htud liike')).toBeNull();
  });

  it('shows which species of a group are missing and which were seen', async () => {
    server = sample({ claims: [claim('rahnid', 3)] });
    render(<Page />);
    await openPage();
    expect(screen.queryByRole('button', { name: /^Kanalised/ })).toBeNull(); // this server does not know the group
    fireEvent.click(await button(/^R\u00e4hnid/));
    const sheet = await screen.findByRole('dialog', { name: 'R\u00e4hnid' });
    await waitFor(() => expect(sheet.textContent).toContain('Veel n\u00e4gemata 2'));
    expect(sheet.textContent).toContain('Merikotkani on puudu 1 liik');
    expect(sheet.textContent).toMatch(/Mustr\u00e4hn.*Laaner\u00e4hn.*N\u00e4htud 1.*V\u00e4\u00e4nkael/);
  });

  it('marks the rare species like the maps do and explains the marks in the list', async () => {
    server = sample({ claims: [claim('rahnid', 3)] });
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/^R\u00e4hnid/));
    const sheet = await screen.findByRole('dialog', { name: 'R\u00e4hnid' });
    await waitFor(() => expect(sheet.textContent).toContain('Veel n\u00e4gemata 2MRPeaaegu v\u00f5imatu leida')); // only the level in the list, not R
    const bird = (name: string) => [...sheet.querySelectorAll('li')].find((li) => li.textContent?.includes(name))?.textContent;
    expect(bird('Laaner\u00e4hn')).toBe('MRLaaner\u00e4hn, Peaaegu v\u00f5imatu leida');
    expect(bird('Mustr\u00e4hn')).toBe('Mustr\u00e4hn');
    expect(bird('V\u00e4\u00e4nkael')).toBe('RV\u00e4\u00e4nkael, Haruldane'); // seen, without the explanation
    expect(within(sheet).getAllByText('MR')).toHaveLength(2);
    expect(within(sheet).getAllByText('R')).toHaveLength(1);
  });

  it('shows the birds without marks when the storage is full', async () => {
    h.full = true;
    try {
      server = sample({ claims: [claim('rahnid', 3)] });
      render(<Page />);
      await openPage();
      fireEvent.click(await button(/^R\u00e4hnid/));
      const sheet = await screen.findByRole('dialog', { name: 'R\u00e4hnid' });
      await waitFor(() => expect(sheet.textContent).toContain('Veel n\u00e4gemata 2Mustr\u00e4hnLaaner\u00e4hn'));
    } finally { h.full = false; }
  });

  it('says so when the species list does not load, and asks again', async () => {
    let fail = true;
    const known = h.rpc.getMockImplementation()!;
    h.rpc.mockImplementation(async (fn: string, args) => (fn === 'get_pesakast_species' && fail ? { data: null, error: { message: 'x' } } : known(fn, args)));
    server = sample({ claims: [claim('rahnid', 3)] });
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/^R\u00e4hnid/));
    const sheet = await screen.findByRole('dialog', { name: 'R\u00e4hnid' });
    expect(sheet.textContent).toContain('Puudu 1');
    expect(sheet.textContent).not.toContain('Veel n\u00e4gemata');
    const retry = await within(sheet).findByRole('button', { name: 'Proovi uuesti' }, { timeout: 3000 });
    expect(sheet.textContent).toContain('Liikide nimekirja ei saanud laadida.');
    fail = false;
    fireEvent.click(retry);
    await waitFor(() => expect(sheet.textContent).toContain('Veel n\u00e4gemata 2'));
  });

  it('leaves out achievements it does not know', async () => {
    const base = sample();
    server = sample({ defs: [...base.defs, { id: 'tulevik', yearly: false, levels: [1, 2, 3, 4] }], values: [...base.values, { id: 'tulevik', period: 0, value: 4 }] });
    render(<Page />);
    expect(await screen.findByText('4 muna on valmis kooruma')).toBeTruthy();
    await openPage();
    expect(screen.getByText('0/20 taset')).toBeTruthy();
  });

  it('opens one county, and the phone Back closes only that', async () => {
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    fireEvent.click(await button(/^Tartumaa/));
    const sheet = await screen.findByRole('dialog', { name: 'Tartumaa' });
    expect(readPesaView()).toBe('maakonnad/leht');
    expect(sheet.textContent).toContain('Ronk, 146 liiki');
    expect(sheet.textContent).toContain('19.05.2020');
    expect(sheet.textContent).toContain('Ainult siit 3');
    expect(sheet.textContent).toContain('V\u00e4ike-konnakotkas');
    await back();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Minu liigid maakonniti' })).toBeTruthy();
  });

  it('shows what is missing in a county, also in an undiscovered one', async () => {
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    fireEvent.click(await button(/^Tartumaa/));
    let sheet = await screen.findByRole('dialog', { name: 'Tartumaa' });
    await waitFor(() => expect(sheet.textContent).toMatch(/Veel n\u00e4gemata 2Teised on neid siin n\u00e4inud.*MetsvintMerikotkas.*Ainult siit 3/));
    expect(h.rpc).toHaveBeenCalledWith('get_pesakast_county', { p_county: 'Tartumaa', p_period: 0 });
    await back();
    fireEvent.click(await button('2026'));
    fireEvent.click(await button(/^\??V\u00f5rumaa/));
    sheet = await screen.findByRole('dialog', { name: 'V\u00f5rumaa' });
    expect(sheet.textContent).toContain('Avastamata');
    await waitFor(() => expect(sheet.textContent).toContain('sina 2026. aastal veel mitte'));
    expect(h.rpc).toHaveBeenCalledWith('get_pesakast_county', { p_county: 'V\u00f5rumaa', p_period: 2026 });
    await back();
    fireEvent.click(await button('Eelmine aasta'));
    expect(screen.queryByRole('button', { name: /V\u00f5rumaa/ })).toBeNull(); // a past year is over
  });

  it('says so when nothing is missing in a county', async () => {
    const known = h.rpc.getMockImplementation()!;
    h.rpc.mockImplementation(async (fn: string, args) => (fn === 'get_pesakast_county' ? { data: [], error: null } : known(fn, args)));
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    fireEvent.click(await button(/^Tartumaa/));
    expect(await screen.findByText('Uusi liike meil siin praegu n\u00e4idata ei ole.')).toBeTruthy();
    expect(screen.queryByText(/Veel n\u00e4gemata/)).toBeNull();
  });

  it('asks nothing about a county while the history is not whole', async () => {
    server = sample({ partial: true });
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    expect(screen.queryByRole('button', { name: /V\u00f5rumaa/ })).toBeNull();
    fireEvent.click(await button(/^Tartumaa/));
    const sheet = await screen.findByRole('dialog', { name: 'Tartumaa' });
    expect(sheet.textContent).not.toContain('Loeme liikide');
    expect(h.rpc.mock.calls.map((c) => c[0])).not.toContain('get_pesakast_county');
  });

  it('offers a retry when the list of a county does not load', async () => {
    let fail = true;
    const known = h.rpc.getMockImplementation()!;
    h.rpc.mockImplementation(async (fn: string, args) => (fn === 'get_pesakast_county' && fail ? { data: null, error: { message: 'x' } } : known(fn, args)));
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    fireEvent.click(await button(/^Tartumaa/));
    const sheet = await screen.findByRole('dialog', { name: 'Tartumaa' });
    const retry = await within(sheet).findByRole('button', { name: 'Proovi uuesti' }, { timeout: 3000 });
    fail = false;
    fireEvent.click(retry);
    await waitFor(() => expect(sheet.textContent).toContain('Veel n\u00e4gemata 2'));
  });

  it('names the favourite bird, how many times and where', async () => {
    const base = sample();
    server = sample({
      defs: [{ id: 'lemmik', yearly: false, levels: [5, 15, 30, 100] }], values: [{ id: 'lemmik', period: 0, value: 25 }], claims: [claim('lemmik', 2)],
      notes: { ...base.notes, favouritePlaces: [{ county: 'Tartu maakond', times: 24 }, { county: null, times: 1 }] },
    });
    render(<Page />);
    await openPage();
    const tile = await button(/^Lemmiklind/);
    expect(tile.textContent).toBe('LemmiklindHiireviu25 korda');
    fireEvent.click(tile);
    const sheet = await screen.findByRole('dialog', { name: 'Lemmiklind' });
    expect(sheet.textContent).toContain('HiireviuN\u00e4htud 25 korda');
    expect(sheet.textContent).toContain('Tartumaa24 kordaMaakond teadmata1 kord');
    expect(sheet.textContent).toContain('Puudu 5');
  });

  it('a reload with an open county shows the map', async () => {
    render(<Page />);
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    fireEvent.click(await button(/^Tartumaa/));
    await screen.findByRole('dialog');
    cleanup();
    render(<Page />);
    await waitFor(() => expect(readPesaView()).toBe('maakonnad'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([['partial', { partial: true }], ['not_found', { state: 'not_found' }]] as const)('shows the bird year, and nothing as the first or only one when the history is not whole (%s)', async (label, over) => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    expect(screen.getByText('12 liiki \u00fche p\u00e4evaga')).toBeTruthy();
    expect(screen.getByText('N\u00e4htud 8 p\u00e4eval')).toBeTruthy();
    expect(screen.queryByText('Randkiur')).toBeNull();
    fireEvent.click(await button('N\u00e4ita k\u00f5iki 7'));
    expect(screen.getByText('Randkiur')).toBeTruthy();
    cleanup();
    window.history.pushState(null, '', '/');
    h.auth = { ...h.auth, user: { id: `user${user}-${label}` } };
    server = sample(over);
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    expect(screen.getByText('12 liiki \u00fche p\u00e4evaga')).toBeTruthy();
    expect(screen.queryByText(/Esimest korda elus/)).toBeNull();
    expect(screen.queryByText('Aasta algus')).toBeNull();
    await back();
    fireEvent.click(await button(/^Minu liigid maakonniti/));
    expect(counties()[0]).not.toContain('ainult siit');
    fireEvent.click(await button(/^Tartumaa/));
    const sheet = await screen.findByRole('dialog', { name: 'Tartumaa' });
    expect(sheet.textContent).toContain('Vaatlusp\u00e4evi108');
    expect(sheet.textContent).not.toMatch(/Esimest korda siin|Ainult siit/);
  });

  it('tells the year: its days, the race, the rarest bird, the seasons, life numbers and what is not seen yet', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    for (const text of ['V\u00f5idujooks iseendaga', 'K\u00f5ige haruldasem', 'Halltsiitsitaja', '18.04.2026, P\u00f5lvamaa. Eestis on seda n\u00e4inud 59 vaatlejat.', '196 isendit',
      'Suurr\u00fcdi, 30.05.2026, Saaremaa', 'Talv', 'N\u00e4htud 4 p\u00e4eval', '3 p\u00e4eva, 2 uut', 'Sinu 213. liik', 'Tuuletallaja', '2025. aastal 8 p\u00e4eval', 'N\u00e4gid uut liiki']) expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByRole('img', { name: /^jaanuar 15, veebruar 7/ })).toBeTruthy();
    expect(h.rpc).toHaveBeenCalledWith('get_pesakast_year', { p_year: 2026 });
  });
  it('tells a story in each yearly sheet', async () => {
    const now = sample();
    server = { ...now, defs: yearlyDefs, claims: [claim('uued', 3, 2026), claim('kuud', 2, 2026)], years: [...now.years, { ...now.years[0], year: 2025, months: [0, 0, 0, 0, 0, 0, 5, 22, 13, 36, 0, 0], fresh: [] }] };
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    const texts: [RegExp, string[]][] = [
      [/^Aasta liigid/, ['Aasta teekond', 'K\u00f5ige rohkem lisa \u00fche p\u00e4evaga']], [/^P\u00e4evad aastas/, ['Sinu aasta kalender', 'K\u00f5ige usinam n\u00e4dalap\u00e4ev']],
      [/^Uued liigid/, ['K\u00f5ige uuem', 'Sinu 213. liik. 28.11.2026.']], [/^Mai liigid/, ['Sinu mai']],
      [/^Vaatluskuud/, ['Sinu kuud', 'Vahele j\u00e4\u00e4nud kuud']], [/^Haruldused aastas/, ['Sinu harulduste aasta', 'Halltsiitsitaja', 'Esimest korda elus.']],
    ];
    for (const [name, expected] of texts) {
      fireEvent.click(await button(name));
      const sheet = await screen.findByRole('dialog');
      for (const text of [...expected, 'Tasemed']) expect((await within(sheet).findAllByText(text, { exact: false })).length).toBeGreaterThan(0);
      await back();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
  it('tells a past year as finished', async () => {
    const past = sample();
    server = { ...past, defs: [...past.defs, { id: 'aastaliigid', yearly: true, levels: [50, 100, 150, 200] }], values: [...past.values, { id: 'aastaliigid', period: 2025, value: 40 }], years: [...past.years, { ...past.years[0], year: 2025, best: null, first: null, fresh: [] }] };
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    fireEvent.click(await button('Eelmine aasta'));
    for (const [name, text] of [[/^Aasta liigid/, 'Selle arvuga aasta l\u00f5ppes'], [/^Vaatluskuud/, 'Sinu kuud']] as const) {
      fireEvent.click(await button(name));
      const sheet = await screen.findByRole('dialog');
      await within(sheet).findByText(text);
      expect(within(sheet).queryByText('j\u00e4rgmise tasemeni')).toBeNull();
      expect(within(sheet).queryByText('ees')).toBeNull();
      await back();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
  it('the yearly sheets claim nothing as new or missed from a part of the history', async () => {
    server = sample({ partial: true, defs: yearlyDefs, claims: [claim('uued', 3, 2026), claim('kuud', 2, 2026)] });
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    for (const name of [/^Aasta liigid/, /^P\u00e4evad aastas/, /^Uued liigid/, /^Mai liigid/, /^Vaatluskuud/, /^Haruldused aastas/]) {
      fireEvent.click(await button(name));
      const sheet = await screen.findByRole('dialog');
      await within(sheet).findByText('Tasemed');
      expect(sheet.textContent).not.toMatch(/K\u00f5ige uuem|esimest korda elus\.|Mais esimest|Pikim vaheaeg|K\u00f5ige rohkem lisa|Vahele j\u00e4\u00e4nud|uut elus/i);
      await back();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
  it('claims no first or missing birds from a part of the history', async () => {
    server = sample({ partial: true });
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    expect(await screen.findByText('Neli aastaaega')).toBeTruthy();
    for (const text of ['V\u00f5idujooks iseendaga', 'N\u00e4gid uut liiki', 'Tuuletallaja', 'Sinu 213. liik']) expect(screen.queryByText(text)).toBeNull();
    fireEvent.click(await button('Haruldused'));
    expect(await screen.findByText('Sinu kogu', { exact: false })).toBeTruthy();
    for (const text of ['Otsi praegu', 'veel leidmata', 'Veel leidmata', 'Harulduste riiul']) expect(screen.queryByText(text)).toBeNull();
    expect(h.rpc.mock.calls.map((c) => c[0])).not.toContain('get_pesakast_targets');
  });
  it('shows the months as bars and a retry when the year does not load', async () => {
    details = null;
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    const again = await screen.findByRole('button', { name: 'Proovi uuesti' }, { timeout: 4000 });
    expect(screen.getByRole('img', { name: /^jaanuar 15/ })).toBeTruthy();
    expect(screen.getByText('Aasta saavutused')).toBeTruthy();
    details = YEAR;
    fireEvent.click(again);
    expect(await screen.findByText('Neli aastaaega')).toBeTruthy();
  });
  const counted = (over: Partial<PesakastData> = {}) => {
    const d = sample();
    return {
      ...d,
      defs: [...d.defs, { id: 'isendid', yearly: false, levels: [1000, 10000, 50000, 200000] }, { id: 'isendipaev', yearly: false, levels: [100, 500, 2500, 10000] }, { id: 'aastaisendid', yearly: true, levels: [500, 2500, 10000, 50000] }],
      values: [...d.values, { id: 'isendid', period: 0, value: 8717 }, { id: 'isendipaev', period: 0, value: 621 }, { id: 'aastaisendid', period: 2025, value: 1362 }, { id: 'aastaisendid', period: 2026, value: 1140 }],
      claims: [claim('isendid', 1), claim('isendipaev', 2), claim('aastaisendid', 1, 2026), claim('liigid', 3), claim('rahnid', 3), claim('uued', 3, 2026), claim('kuud', 2, 2026)],
      ...over,
    };
  };
  it('shows the title with the big numbers, and all titles in a sheet', async () => {
    server = counted();
    render(<Page />);
    await openPage();
    const card = await button(/^Sinu tiitel/);
    expect(card.textContent).toContain('Linnus\u00f5ber');
    expect(card.textContent).toContain('15/32 taset');
    expect(card.textContent).toContain('Linnuvaatlejani 25');
    expect(screen.getByText('lindu kokku').parentElement?.textContent).toBe('8\u00a0717lindu kokku');
    fireEvent.click(card);
    const sheet = await screen.findByRole('dialog', { name: 'Sinu tiitel' });
    const rows = within(sheet).getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toHaveLength(9);
    expect(rows.slice(-3)).toEqual(['LinnuvaatlejaPuudu 25 taset40', 'Linnus\u00f5berSiin oled praegu15', 'AlgajaK\u00e4es0']);
    await back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('tells about the birds as numbers: all, the biggest day and one year', async () => {
    server = counted();
    render(<Page />);
    await openPage();
    const told: [RegExp, string[], number][] = [
      [/^Linde kokku/, ['Keda k\u00f5ige rohkem', 'Sookurg', '21 vaatlust', '1 vaatlus', '\u00fches vaatluses keskmiselt', '1\u00a0283', 'Aastate kaupa', '200\u00a0000 lindu'], 0],
      [/^Linde \u00fchel p\u00e4eval/, ['30. jaanuar 2021', 'Tartumaa', 'K\u00fcnnivares', '03.10.2020', '1\u00a0879'], 0],
      [/^Linde aastas/, ['parimal p\u00e4eval', 'Linde kuude kaupa', 'Aasta suurimad hulgad', '1\u00a0360'], 2026],
    ];
    for (const [name, texts, year] of told) {
      if (year) fireEvent.click(await button('2026'));
      fireEvent.click(await button(name));
      const sheet = await screen.findByRole('dialog');
      await within(sheet).findByText(texts[0]);
      for (const text of [...texts, 'Tasemed']) expect(sheet.textContent).toContain(text);
      expect(h.rpc).toHaveBeenCalledWith('get_pesakast_birds', { p_year: year });
      await back();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
  it('leaves the bird counts out when the server does not know them', async () => {
    render(<Page />);
    await openPage();
    expect(screen.queryByText(/^Linde/)).toBeNull();
    fireEvent.click(await button('2026'));
    expect(screen.queryByRole('button', { name: /^Linde aastas/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Uued liigid/ })).toBeTruthy();
  });
  it('offers a retry when the bird counts do not load', async () => {
    server = counted();
    birds = null;
    render(<Page />);
    await openPage();
    fireEvent.click(await button(/^Linde kokku/));
    const again = await screen.findByRole('button', { name: 'Proovi uuesti' }, { timeout: 4000 });
    birds = BIRDS;
    fireEvent.click(again);
    expect(await screen.findByText('Keda k\u00f5ige rohkem')).toBeTruthy();
  });
  it('says which rarities to look for now and puts the finds on a shelf', async () => {
    server = sample({ rarities: [{ name: 'Veetallaja', date: '2026-05-23' }, { name: 'Halltsiitsitaja', date: '2024-06-06' }] });
    render(<Page />);
    await openPage();
    fireEvent.click(await button('Haruldused'));
    expect(await screen.findByText('Kr\u00fc\u00fcsel')).toBeTruthy();
    expect(screen.getByText('K\u00f5ige sagedamini Saaremaal')).toBeTruthy();
    expect(screen.getAllByText('K\u00f5ige rohkem n\u00e4htud')).toHaveLength(1);
    expect(screen.getByText('27. dets \u2013 5. jaan')).toBeTruthy();
    expect(screen.getByText('mai')).toBeTruthy();
    expect(screen.getByRole('img', { name: /^jaanuar 30/ })).toBeTruthy();
    expect(screen.getAllByText('haruldust leitud')).toHaveLength(1);
    const shelf = screen.getByRole('heading', { name: 'Harulduste riiul' }).closest('section')!;
    expect(within(shelf).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1Halltsiitsitaja2024', '\u20132025', '1Veetallaja2026']);
  });

  it('works with a server that does not send the new numbers yet', async () => {
    server = { ...sample(), years: undefined, countyCards: undefined } as unknown as PesakastData;
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    expect(screen.getByText('Aasta saavutused')).toBeTruthy();
    fireEvent.click(await button('Karj\u00e4\u00e4r'));
    fireEvent.click(await button('Minu liigid maakonniti'));
    fireEvent.click(await button(/^Tartumaa\s*146/));
    expect((await screen.findByRole('dialog')).textContent).toContain('Ronk, 146 liiki');
  });

  it('shows another year and the rarities', async () => {
    render(<Page />);
    await openPage();
    fireEvent.click(await button('2026'));
    fireEvent.click(await button('Eelmine aasta'));
    expect(await screen.findByText('10/12')).toBeTruthy();
    fireEvent.click(await button('Haruldused'));
    expect(screen.getAllByText(/23\.05\.2026/).length).toBeGreaterThan(0);
    fireEvent.click(await button('Kaardile'));
    expect(openMap).toHaveBeenCalled();
  });
});
