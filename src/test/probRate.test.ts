// src/test/probRate.test.ts
// P189d: public/maps/shared/prob-rate.js v2 (years-based), loaded like randeajad.js.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

type Cell = [number, number, string, string];
type Meta = {
  v: 2; cellSize: number; y0: number; yearLast: number; minYears: number; radius: number;
  seasonMonths: number[]; seasonLabel: string; monthYears: number[]; cells: Cell[]; recent30?: number[][];
};
type Shown = { src: 'own' | 'area' | 'none'; sp: number; any: number; ownAny: number; share: number; m?: number };
type ProbRate = {
  hasMeta: (m: unknown) => boolean;
  popcount: (n: number) => number;
  shown: (meta: Meta, gi: number, gj: number, m: number, dropMask?: number) => Shown;
  bestMonth: (meta: Meta, gi: number, gj: number) => Shown | null;
  binOf: (sp: number, any: number) => number;
  styleFor: (r: Shown) => { fillColor: string; fillOpacity: number };
  candidates: (meta: Meta) => number[][];
  seasonLabelEt: (m: number[]) => string;
  tallinnMonth: (d: Date) => number;
  popupHtml: (o: Record<string, unknown>) => string;
  legendHtml: (view: string, nowM: number) => string;
  setView: (v: string) => void;
  getView: () => string;
  forget: () => void;
  render: (o: Record<string, unknown>) => { count: number; withSp: number };
  freshIndex: (meta: Meta, obs: Obs[], today: string) => Record<string, Fresh>;
  freshPct: (meta: Meta, f: Fresh | null) => number;
  chanceFor: (meta: Meta, gi: number, gj: number, m: number, f: Fresh | null, pres?: boolean) => Chance | null;
  seasonPresence: (meta: Meta, gi: number, gj: number, recent?: Obs[]) => boolean | undefined;
  ownMasks: (meta: Meta, gi: number, gj: number, m: number) => Masks;
  yearChipsHtml: (meta: Meta, r: Masks) => string;
  tallinnDay: (d: Date) => string;
};
type Obs = { d: string; lat: number; lon: number };
type Masks = { spMask: number; anyMask: number };
type Fresh = { gi: number; gj: number; k: number; ds: number; last: string; days: string[] };
type Chance = { pct: number; fresh: number; hist: number; r: Shown; full: Shown; f: Fresh | null; drop: boolean; cut: boolean };

function load(): ProbRate {
  const code = fs.readFileSync(path.resolve(__dirname, '../../public/maps/shared/prob-rate.js'), 'utf8');
  const mod = { exports: {} as ProbRate };
  vm.runInNewContext(code, { module: mod, localStorage: { getItem: () => null, setItem: () => undefined }, Intl, Number });
  return mod.exports;
}
const R = load();

// 12 months x 4 hex chars from per-month masks.
const hex = (m: number[]): string => m.map((v) => v.toString(16).padStart(4, '0')).join('');
const months = (set: Record<number, number>): number[] => Array.from({ length: 12 }, (_, i) => set[i] || 0);
const Y = (...ys: number[]): number => ys.reduce((a, y) => a | (1 << (y - 2016)), 0);
const ALL11 = Y(2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026);

// Tait-like cell 577|260: April 10 of 11, November 0 of 7. Neighbour 579|262 has the species in November.
// Kaeblik-like cell 588|225: November only 1 year own -> area.
const meta: Meta = {
  v: 2, cellSize: 0.1, y0: 2016, yearLast: 2026, minYears: 4, radius: 2,
  seasonMonths: [2, 3, 4, 5, 6, 7, 8, 9], seasonLabel: 'Mar 1 - Oct 31', monthYears: [],
  cells: [
    [577, 260, hex(months({ 3: ALL11, 10: Y(2019, 2020, 2021, 2022, 2023, 2024, 2025) })), hex(months({ 3: ALL11 & ~Y(2016) }))],
    [579, 262, hex(months({ 10: Y(2018) })), hex(months({ 10: Y(2018) }))],
    [588, 225, hex(months({ 10: Y(2024) })), ''],
    [589, 225, hex(months({ 10: Y(2016, 2017, 2018, 2019, 2020, 2021) })), hex(months({ 10: Y(2017, 2020) }))],
    [590, 226, hex(months({ 10: Y(2022, 2023) })), hex(months({ 10: Y(2023) }))],
  ],
};

// P189g area-average fixture: cell 100|100 has no data of its own; 4 neighbours (radius 1) in May,
// one with the species 3 of 5 years, three 0 of 5.
const Y5 = Y(2020, 2021, 2022, 2023, 2024);
const aMeta: Meta = {
  ...meta, radius: 1, cells: [
    [99, 99, hex(months({ 4: Y5 })), hex(months({ 4: Y(2020, 2021, 2022) }))],
    [99, 100, hex(months({ 4: Y5 })), ''],
    [101, 101, hex(months({ 4: Y5 })), ''],
    [100, 101, hex(months({ 4: Y5 })), ''],
  ],
};

describe('own vs area', () => {
  it('Tait April: own cell, 10 of 11', () => {
    const r = R.shown(meta, 577, 260, 3);
    expect([r.src, r.sp, r.any]).toEqual(['own', 10, 11]);
  });
  it('Tait November: own 0 of 7 -> "pole nahtud" style (grey), not area', () => {
    const r = R.shown(meta, 577, 260, 10);
    expect([r.src, r.sp, r.any]).toEqual(['own', 0, 7]);
    expect(R.binOf(r.sp, r.any)).toBe(-1);
    expect(R.styleFor(r).fillColor).toBe('#cfd6d1');
  });
  it('Kaeblik November: own 1 year -> pooled area over 2 cells each way', () => {
    const r = R.shown(meta, 588, 225, 10);
    expect(r.src).toBe('area');
    expect(r.ownAny).toBe(1);
    // sp / any are still the ORed year masks (year chips): years 2016-2024 = 9; sp = 2017, 2020, 2023 = 3
    expect([r.sp, r.any]).toEqual([3, 9]);
    // P189g: share is the area average = sum of species cell-years / sum of birding cell-years
    // (588|225: 0/1, 589|225: 2/6, 590|226: 1/2 -> 3/9).
    expect(r.share).toBeCloseTo(3 / 9, 10);
    expect(R.styleFor(r).fillOpacity).toBe(0.45);
  });
  it('too little data anywhere -> none', () => {
    expect(R.shown(meta, 300, 100, 5).src).toBe('none');
  });
  // P189g: the area is averaged over its cells, not OR-combined.
  it('shown area = average: 1 cell 3/5 + 3 cells 0/5 -> 0.15 (OR would be 0.6)', () => {
    const r = R.shown(aMeta, 100, 100, 4);
    expect(r.src).toBe('area');
    expect(r.share).toBeCloseTo(0.15, 10);
    expect(r.share).not.toBeCloseTo(0.6, 2);
  });
});

describe('seasonPresence (P189g)', () => {
  // Cell 390|160 at 0.15 deg: centre 58.575, 24.075.
  const base: Meta = { ...meta, cellSize: 0.15, radius: 1, cells: [] };
  const lat0 = 390.5 * 0.15, lon0 = 160.5 * 0.15;
  it('point 10 km away -> true', () => {
    expect(R.seasonPresence({ ...base, recent30: [[lat0 + 10 / 110.57, lon0]] }, 390, 160)).toBe(true);
  });
  it('point 45 km away -> false', () => {
    expect(R.seasonPresence({ ...base, recent30: [[lat0 + 45 / 110.57, lon0]] }, 390, 160)).toBe(false);
  });
  it('meta without recent30 -> undefined', () => {
    expect(R.seasonPresence(base, 390, 160)).toBeUndefined();
  });
});

describe('best month and colour bands', () => {
  it('best month skips thin months and picks the highest share', () => {
    const b = R.bestMonth(meta, 577, 260);
    expect(b?.m).toBe(3);
    expect([b?.sp, b?.any]).toEqual([10, 11]);
  });
  it('fixed bands of the shown fraction', () => {
    expect(R.binOf(1, 10)).toBe(0);
    expect(R.binOf(3, 9)).toBe(1);
    expect(R.binOf(5, 10)).toBe(2);
    expect(R.binOf(7, 10)).toBe(3);
    expect(R.binOf(10, 11)).toBe(4);
    expect(R.binOf(0, 7)).toBe(-1);
  });
  it('season label', () => {
    expect(R.seasonLabelEt([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])).toBe('aastaringne');
    expect(R.seasonLabelEt([9, 10, 11, 0, 1, 2, 3]).startsWith('oktoober')).toBe(true);
  });
  it('Tallinn month at the UTC month edge', () => {
    expect(R.tallinnMonth(new Date('2026-11-30T22:30:00Z'))).toBe(11);
  });
});

describe('popup', () => {
  it('own cell shows years and the chance from past years', () => {
    const h = R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 3, old: { gbifCount: 200, eluCount: 36 } });
    // P189g: years are shown as chips, not as 'N aastal M-st'.
    expect(h).toContain('title="2017: n\u00e4htud"');
    expect(h).toContain('title="2016: vaadeldud, pole n\u00e4htud"');
    expect(h).toContain('>200<');
    expect(h).toContain('~91%');
  });
  it('area popup carries the explanation note', () => {
    const h = R.popupHtml({ meta, gi: 588, gj: 225, species: 'Kaeblik', now: 10, old: null });
    expect(h).toContain('~33%');
    expect(h).toContain('vaid 1 aastal');
    expect(h).toContain('\u00fcmbruse ruutude keskmist');
  });
  it('no popup contains "aastal N-st"; every popup has the year chips row', () => {
    const hs = [
      R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 3, old: null }),
      R.popupHtml({ meta, gi: 588, gj: 225, species: 'Kaeblik', now: 10, old: null }),
      R.popupHtml({ meta: fMeta, gi: 395, gj: 160, species: 'x', now: 10, old: null, f: R.freshIndex(fMeta, laokulaObs, '2026-11-28')['395|160'] }),
    ];
    for (const h of hs) {
      expect(h).not.toMatch(/aastal \d+-st/);
      expect(h).toContain('see ruut</span>');
      expect(h).toMatch(/title="20\d\d: /);
    }
    // P189h: chips show the clicked cell. Tait and the fresh cell have own species years;
    // Kaeblik's own cell (588|225) was birded only in 2024 and never had the species.
    expect(hs[0]).toMatch(/title="20\d\d: n\u00e4htud"/);
    expect(hs[2]).toContain('title="2021: n\u00e4htud"');
    expect(hs[1]).not.toMatch(/title="20\d\d: n\u00e4htud"/);
    expect(hs[1]).toContain('title="2024: vaadeldud, pole n\u00e4htud"');
  });
  // P189h: year chips = the clicked cell's own years, not the area's.
  it('area-fallback cell without own data: every chip is "andmeid pole", % is the area value', () => {
    const h = R.popupHtml({ meta: aMeta, gi: 100, gj: 100, species: 'x', now: 4, old: null });
    expect(h).toContain('~15%');
    const titles = h.match(/title="20\d\d: [^"]*"/g) || [];
    expect(titles.length).toBe(11);
    for (const t of titles) expect(t).toMatch(/^title="20\d\d: andmeid pole"$/);
  });
  it('own cell with the species in 2024 -> chip "2024: n\u00e4htud"', () => {
    const oMeta: Meta = { ...meta, cells: [[500, 200, hex(months({ 4: Y5 })), hex(months({ 4: Y(2024) }))]] };
    const h = R.popupHtml({ meta: oMeta, gi: 500, gj: 200, species: 'x', now: 4, old: null });
    expect(h).toContain('title="2024: n\u00e4htud"');
    expect(h).toContain('title="2023: vaadeldud, pole n\u00e4htud"');
    expect(h).toContain('title="2016: andmeid pole"');
  });
  it('chips row is labelled "see ruut"', () => {
    const row = R.yearChipsHtml(meta, R.ownMasks(meta, 577, 260, 3));
    expect(row).toContain('see ruut');
    expect(row).toContain('title="2017: n\u00e4htud"');
  });
  it('cut popup carries the 30 km note', () => {
    const h = R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 3, old: null, pres: false });
    expect(h).toContain('30 km raadiuses');
    expect(R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 3, old: null })).not.toContain('30 km raadiuses');
  });
  it('zero own shows the observed-years text', () => {
    const h = R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 10, old: null });
    expect(h).toContain('vaadeldud 7 aastal');
  });
  it('escapes the species name', () => {
    const h = R.popupHtml({ meta, gi: 577, gj: 260, species: '<b>x</b>', now: 3, old: null });
    expect(h).not.toContain('<b>x</b>');
  });
});

describe('render', () => {
  it('draws own and area cells, skips cells with too little data, dot on fresh cells', () => {
    const added: string[] = [];
    const L = {
      rectangle: () => ({ bindPopup: () => undefined, kind: 'rect' }),
      circleMarker: () => ({ bindPopup: () => undefined, kind: 'dot' }),
      divIcon: (o: { className: string }) => o,
      marker: () => ({ kind: 'crown' }),
    };
    const group = { clearLayers: () => undefined, addLayer: (x: { kind: string }) => added.push(x.kind) };
    const legendEl = { innerHTML: '' };
    const res = R.render({ L, group, meta, species: 'Tait', now: 10, legendEl, oldCells: [{ latMin: 57.7, lonMin: 26.0, markerInCell: true }] });
    expect(res.count).toBeGreaterThan(0);
    expect(added.filter((k) => k === 'dot').length).toBe(1);
    expect(legendEl.innerHTML).toContain('Praegu');
    expect(R.hasMeta(meta)).toBe(true);
    expect(R.hasMeta({ v: 1, w6: {}, season: {} })).toBe(false);
  });
});

// P189e: fresh reports (eElurikkus 7-day payload) + past years -> one chance.
// Laokula-like cell: lat 59.325, lon 24.112, size 0.15 -> 395|160.
const RARE = [[15, 6, 4, 3], [47, 17, 9, 9], [57, 33, 21, 16]];
const NOV7 = Y(2019, 2020, 2021, 2022, 2023, 2024, 2025);
const NOV10 = Y(2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025);
type FreshMetaT = Meta & { fresh?: { tier: string; days: number; r: number[][] } };
const fMeta: FreshMetaT = {
  v: 2, cellSize: 0.15, y0: 2016, yearLast: 2026, minYears: 4, radius: 1,
  seasonMonths: [9, 10], seasonLabel: 'Oct 1 - Nov 30', monthYears: [],
  fresh: { tier: 'rare', days: 5, r: RARE },
  cells: [
    [395, 160, hex(months({ 10: NOV7 })), hex(months({ 10: Y(2021) }))],
    [380, 170, hex(months({ 10: NOV10 })), hex(months({ 10: NOV10 }))],
    [370, 150, hex(months({ 10: NOV7 })), ''],
  ],
};
const LAT = 59.325, LON = 24.112;
const laokulaObs: Obs[] = [
  { d: '2026-11-26', lat: LAT, lon: LON },
  { d: '2026-11-27', lat: LAT, lon: LON },
  { d: '2026-11-28', lat: LAT, lon: LON },
  { d: '2026-11-28', lat: LAT, lon: LON },
  { d: '2026-11-20', lat: LAT, lon: LON },
];

describe('freshIndex', () => {
  it('Laokula 26/27/28 Nov, today 28 Nov -> k 3, ds 0; duplicate day once; 8-day-old ignored', () => {
    const fi = R.freshIndex(fMeta, laokulaObs, '2026-11-28');
    const f = fi['395|160'];
    expect(f.k).toBe(3);
    expect(f.ds).toBe(0);
    expect(f.last).toBe('2026-11-28');
    expect([...f.days]).toEqual(['2026-11-28', '2026-11-27', '2026-11-26']);
    expect(Object.keys(fi)).toEqual(['395|160']);
  });
  it('only an 8-day-old report -> no entry', () => {
    const fi = R.freshIndex(fMeta, [{ d: '2026-11-20', lat: LAT, lon: LON }], '2026-11-28');
    expect(Object.keys(fi).length).toBe(0);
  });
  it('Tallinn day at the UTC day edge', () => {
    expect(R.tallinnDay(new Date('2026-11-27T22:30:00Z'))).toBe('2026-11-28');
  });
});

describe('freshPct', () => {
  const f = (k: number, ds: number): Fresh => ({ gi: 0, gj: 0, k, ds, last: '2026-11-28', days: [] });
  it('ds 4 -> 0', () => {
    expect(R.freshPct(fMeta, f(3, 4))).toBe(0);
  });
  it('k 5 uses row index 2', () => {
    expect(R.freshPct(fMeta, f(5, 1))).toBe(RARE[2][1]);
  });
  it('no meta.fresh -> 0', () => {
    expect(R.freshPct(meta, f(3, 0))).toBe(0);
  });
});

describe('chanceFor', () => {
  const fresh = (): Fresh => R.freshIndex(fMeta, laokulaObs, '2026-11-28')['395|160'];
  it('rare, k3 ds0, cell 1 of 7 years -> 63', () => {
    const c = R.chanceFor(fMeta, 395, 160, 10, fresh());
    expect(c?.pct).toBe(63);
    expect(c?.fresh).toBe(57);
  });
  it('hist 10 of 10 -> capped at 95', () => {
    const f: Fresh = { gi: 380, gj: 170, k: 3, ds: 0, last: '2026-11-28', days: ['2026-11-28'] };
    expect(R.chanceFor(fMeta, 380, 170, 10, f)?.pct).toBe(95);
  });
  it('this year (yearLast 2026) is the bird itself: dropped with fresh, counted without', () => {
    // Own November sp mask holds only 2026 (the fresh bird); any = 2019-2025 (7 years).
    const selfMeta: FreshMetaT = { ...fMeta, cells: [[395, 160, hex(months({ 10: NOV7 })), hex(months({ 10: Y(2026) }))]] };
    const c = R.chanceFor(selfMeta, 395, 160, 10, fresh());
    expect(c?.pct).toBe(57);
    expect(c?.hist).toBe(0);
    expect(c?.drop).toBe(true);
    const n = R.chanceFor(selfMeta, 395, 160, 10, null);
    expect(n?.hist).toBe(14);
    expect(n?.drop).toBe(false);
  });
  // P189g: nothing reported within 30 km in 30 days -> past years x0.25.
  it('pres false without fresh -> history x0.25 and cut true', () => {
    const base = R.chanceFor(meta, 577, 260, 3, null);
    const c = R.chanceFor(meta, 577, 260, 3, null, false);
    expect(base?.hist).toBe(91);
    expect(base?.cut).toBe(false);
    expect(c?.cut).toBe(true);
    expect(c?.hist).toBe(Math.round((10 / 11) * 0.25 * 100));
    expect(c?.pct).toBe(23);
  });
  it('pres false with a fresh entry -> no cut', () => {
    const c = R.chanceFor(fMeta, 395, 160, 10, fresh(), false);
    expect(c?.cut).toBe(false);
    expect(c?.pct).toBe(63);
  });
});

describe('chance popup', () => {
  it('Laokula case shows ~63% and the headline', () => {
    const f = R.freshIndex(fMeta, laokulaObs, '2026-11-28')['395|160'];
    const h = R.popupHtml({ meta: fMeta, gi: 395, gj: 160, species: 'Laokula test', now: 10, old: null, f });
    expect(h).toContain('~63%');
    expect(h).toContain('V\u00f5imalus praegu');
  });
  it('pct 0 never prints ~0%', () => {
    const c = R.chanceFor(fMeta, 370, 150, 10, null);
    expect(c?.pct).toBe(0);
    const h = R.popupHtml({ meta: fMeta, gi: 370, gj: 150, species: 'x', now: 10, old: null, f: null, c });
    expect(h).not.toContain('~0%');
    expect(h).not.toContain('>0%<');
  });
  it('best month == now month -> no best-month line', () => {
    const h = R.popupHtml({ meta: fMeta, gi: 395, gj: 160, species: 'x', now: 10, old: null });
    expect(h).not.toContain('Tippkuu');
    // Control: Tait best month is April, now November -> the line is shown.
    expect(R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 10, old: null })).toContain('Tippkuu');
  });
  it('legend best view says Tippkuu', () => {
    const h = R.legendHtml('best', 10);
    expect(h).toContain('Tippkuu');
    expect(h).toContain('Iga ruudu tippkuu');
  });
  // P189f: every month bar with data carries its own percentage.
  it('month bar with 3 of 7 years shows 43%', () => {
    const pMeta: FreshMetaT = { ...fMeta, cells: [[400, 165, hex(months({ 10: NOV7 })), hex(months({ 10: Y(2019, 2021, 2023) }))]] };
    const r = R.shown(pMeta, 400, 165, 10);
    expect([r.src, r.sp, r.any]).toEqual(['own', 3, 7]);
    const h = R.popupHtml({ meta: pMeta, gi: 400, gj: 165, species: 'x', now: 10, old: null });
    expect(h).toContain('>43%<');
  });
  it('month bar with sp 0 shows no 0% label', () => {
    const r = R.shown(meta, 577, 260, 10);
    expect([r.sp, r.any]).toEqual([0, 7]);
    const h = R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 10, old: null });
    expect(h).not.toContain('>0%<');
  });
});

describe('render with getRecent', () => {
  it('draws a rectangle in a fresh-only cell absent from meta.cells', () => {
    const bounds: number[][][] = [];
    const L = {
      rectangle: (b: number[][]) => { bounds.push(b); return { bindPopup: () => undefined, kind: 'rect' }; },
      circleMarker: () => ({ bindPopup: () => undefined, kind: 'dot' }),
      divIcon: (o: { className: string }) => o,
      marker: () => ({ kind: 'crown' }),
    };
    const group = { clearLayers: () => undefined, addLayer: () => undefined };
    // 58.0 / 0.15 -> 386, 22.0 / 0.15 -> 146: far from every meta cell.
    const obs: Obs[] = [{ d: '2026-11-27', lat: 58.0, lon: 22.0 }];
    R.render({ L, group, meta: fMeta, species: 'x', now: 10, nowDate: new Date('2026-11-28T10:00:00Z'), getRecent: () => obs });
    expect(fMeta.cells.some((c) => c[0] === 386 && c[1] === 146)).toBe(false);
    expect(bounds.some((b) => b[0][0] === 386 * 0.15 && b[0][1] === 146 * 0.15)).toBe(true);
  });
});

// P189j: one crown on the best cell (top-right corner marker, className 'prob-cell-crown').
describe('best-cell crown', () => {
  type Crown = { ll: number[]; cls: string };
  const Y5c = Y(2020, 2021, 2022, 2023, 2024);
  // 0.15 deg cells, far apart. May (4) / June (5):
  // A 380|150: May 2/5, June 5/5 -> now (May) 40%, best month June 100%.
  // B 390|170: May 4/5          -> now 80%, best month May 80%.
  // C 370|180: May 1/5          -> now 20%.
  const cMeta: Meta = {
    v: 2, cellSize: 0.15, y0: 2016, yearLast: 2026, minYears: 4, radius: 1,
    seasonMonths: [4, 5], seasonLabel: 'May 1 - Jun 30', monthYears: [],
    cells: [
      [380, 150, hex(months({ 4: Y5c, 5: Y5c })), hex(months({ 4: Y(2020, 2021), 5: Y5c }))],
      [390, 170, hex(months({ 4: Y5c })), hex(months({ 4: Y(2020, 2021, 2022, 2023) }))],
      [370, 180, hex(months({ 4: Y5c })), hex(months({ 4: Y(2024) }))],
    ],
  };
  const zeroMeta: Meta = { ...cMeta, cells: cMeta.cells.map((c): Cell => [c[0], c[1], c[2], '']) };

  function draw(m: Meta, view: 'now' | 'best'): Crown[] {
    const crowns: Crown[] = [];
    const L = {
      rectangle: () => ({ bindPopup: () => undefined }),
      circleMarker: () => ({ bindPopup: () => undefined }),
      divIcon: (o: { className: string }) => o,
      marker: (ll: number[], opts: { icon: { className: string } }) => { crowns.push({ ll, cls: opts.icon.className }); return {}; },
    };
    const group = { clearLayers: () => undefined, addLayer: () => undefined };
    R.forget();
    R.setView(view);
    try {
      R.render({ L, group, meta: m, species: 'x', now: 4 });
    } finally {
      R.forget();
      R.setView('now');
    }
    return crowns;
  }
  const cellOf = (c: Crown, size: number): number[] => [Math.floor(c.ll[0] / size), Math.floor(c.ll[1] / size)];

  it('view now: exactly one crown, on the highest-chance cell (B 390|170)', () => {
    expect(R.chanceFor(cMeta, 390, 170, 4, null)?.pct).toBe(80);
    expect(R.chanceFor(cMeta, 380, 150, 4, null)?.pct).toBe(40);
    const cr = draw(cMeta, 'now');
    expect(cr.length).toBe(1);
    expect(cr[0].cls).toBe('prob-cell-crown');
    expect(cellOf(cr[0], 0.15)).toEqual([390, 170]);
  });
  it('view best: exactly one crown, on the highest best-month share (A 380|150)', () => {
    expect(R.bestMonth(cMeta, 380, 150)?.share).toBe(1);
    expect(R.bestMonth(cMeta, 390, 170)?.share).toBe(0.8);
    const cr = draw(cMeta, 'best');
    expect(cr.length).toBe(1);
    expect(cr[0].cls).toBe('prob-cell-crown');
    expect(cellOf(cr[0], 0.15)).toEqual([380, 150]);
  });
  it('all-zero meta -> no crown in either view', () => {
    expect(draw(zeroMeta, 'now').length).toBe(0);
    expect(draw(zeroMeta, 'best').length).toBe(0);
  });
  it('legend contains Kroon', () => {
    expect(R.legendHtml('now', 4)).toContain('Kroon');
    expect(R.legendHtml('best', 4)).toContain('Kroon');
  });
});
