// src/test/rateLayer.test.ts
// P189d: pure functions of supabase/functions/compute-ennustus/rateLayer.ts (years-based meta v2)
import { describe, expect, it } from 'vitest';
import {
  buildRateMetaV2,
  decodeMasks,
  effortMasks,
  encodeMasks,
  FRESH_RATES,
  freshTierFrom,
  popcount,
  radiusFor,
  recentPointsFrom,
  coverageStartYear,
  GBIF_CAP_ROWS,
  seasonLabelFrom,
  seasonMonthsFrom,
  speciesMasks,
  tallinnToday,
} from '../../supabase/functions/compute-ennustus/rateLayer';

const yb = (y: number): number => 1 << (y - 2016);

describe('basics', () => {
  it('popcount and hex masks round-trip', () => {
    expect(popcount(2046)).toBe(10);
    const m = [2046, 0, 1, 0xffff, 5, 0, 0, 0, 0, 0, 0, 1536];
    expect(decodeMasks(encodeMasks(m))).toEqual(m);
    expect(encodeMasks(m).length).toBe(48);
    expect(decodeMasks('')).toEqual(new Array(12).fill(0));
  });
  it('radius keeps the same distance across cell sizes', () => {
    expect(radiusFor(0.1)).toBe(2);
    expect(radiusFor(0.15)).toBe(1);
    expect(radiusFor(0.2)).toBe(1);
  });
  it('tallinnToday uses Europe/Tallinn', () => {
    expect(tallinnToday(new Date('2026-11-25T22:30:00Z'))).toBe('2026-11-26');
  });
});

describe('season (circular, from month-years)', () => {
  it('winter species wraps New Year', () => {
    const m = seasonMonthsFrom([9, 9, 8, 4, 1, 0, 0, 0, 0, 6, 8, 7]);
    expect(m[0]).toBe(9);
    expect(m[m.length - 1]).toBe(3);
    expect(seasonLabelFrom(m)).toBe('Oct 1 \u2013 Apr 30');
  });
  it('resident is year-round', () => {
    expect(seasonLabelFrom(seasonMonthsFrom([9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9]))).toBe('Jan 1 \u2013 Dec 31');
  });
});

describe('speciesMasks', () => {
  it('sets one bit per year, drops GBIF 1 January, pre-2016 and out-of-bbox rows', () => {
    const { byCell, monthYears } = speciesMasks([
      { lat: 57.75, lon: 26.05, date: '2024-04-10', source: 'gbif' },
      { lat: 57.76, lon: 26.04, date: '2024-04-20', source: 'elurikkus' }, // same cell, same year
      { lat: 57.75, lon: 26.05, date: '2025-04-02', source: 'elurikkus' },
      { lat: 57.75, lon: 26.05, date: '2023-01-01', source: 'gbif' },      // GBIF placeholder
      { lat: 57.75, lon: 26.05, date: '2023-01-01', source: 'elurikkus' }, // real Elurikkus 1 Jan kept
      { lat: 57.75, lon: 26.05, date: '2015-04-02', source: 'elurikkus' }, // before 2016
      { lat: 49.2, lon: -2.2, date: '2024-04-10', source: 'gbif' },        // outside bbox
    ], 0.1);
    const c = byCell.get('577|260');
    expect(c?.[3]).toBe(yb(2024) | yb(2025));
    expect(c?.[0]).toBe(yb(2023));
    expect(monthYears[3]).toBe(2);
    expect(monthYears[0]).toBe(1);
  });
  it('cell edge matches floor(lat / size) like the SQL view', () => {
    const { byCell } = speciesMasks([{ lat: 58.3, lon: 25.5, date: '2024-05-01', source: 'elurikkus' }], 0.1);
    expect([...byCell.keys()]).toEqual([Math.floor(58.3 / 0.1) + '|' + Math.floor(25.5 / 0.1)]);
  });
});

describe('buildRateMetaV2', () => {
  // Tait-like cell: effort April = 10 years (2017..2026), species seen in 10 of them.
  const aprilEffort = 2046; // bits 1..10 = 2017..2026
  const rows = [
    { gi: 577, gj: 260, month: 3, yr_mask: aprilEffort },
    { gi: 577, gj: 260, month: 10, yr_mask: yb(2025) | yb(2026) },
    { gi: 588, gj: 225, month: 10, yr_mask: yb(2024) },
  ];
  const obs: { lat: number; lon: number; date: string; source: 'gbif' | 'elurikkus' }[] = [];
  for (let y = 2017; y <= 2026; y++) obs.push({ lat: 57.75, lon: 26.05, date: y + '-04-15', source: 'gbif' });
  obs.push({ lat: 57.75, lon: 26.05, date: '2016-07-03', source: 'elurikkus' }); // lone record of this species

  const meta = buildRateMetaV2({ cellSize: 0.1, yearRows: rows, obs, today: '2026-11-27' });

  it('header', () => {
    expect(meta?.v).toBe(2);
    expect(meta?.radius).toBe(2);
    expect(meta?.minYears).toBe(4);
    expect(meta?.yearLast).toBe(2026);
  });
  it('own April = 10 of 10, and the species own year always counts as a year with data', () => {
    const c = meta?.cells.find((x) => x[0] === 577 && x[1] === 260);
    const any = decodeMasks(c?.[2] || '');
    const sp = decodeMasks(c?.[3] || '');
    expect(popcount(sp[3])).toBe(10);
    expect(popcount(any[3])).toBe(10);
    expect(popcount(any[6])).toBe(1); // July: only the species' own lone record
    expect(popcount(sp[6])).toBe(1);
    expect(popcount(any[10])).toBe(2);
  });
  it('cells without the species carry an empty species mask', () => {
    const c = meta?.cells.find((x) => x[0] === 588 && x[1] === 225);
    expect(c?.[3]).toBe('');
  });
  it('null without usable records', () => {
    expect(buildRateMetaV2({ cellSize: 0.1, yearRows: rows, obs: [], today: '2026-11-27' })).toBeNull();
  });
  it('effortMasks ORs rows of the same cell and month', () => {
    const e = effortMasks([{ gi: 1, gj: 1, month: 0, yr_mask: 1 }, { gi: 1, gj: 1, month: 0, yr_mask: 4 }]);
    expect(e.get('1|1')?.[0]).toBe(5);
  });
  it('fresh set from eluDates and equal to FRESH_RATES[tier]', () => {
    const m = buildRateMetaV2({ cellSize: 0.1, yearRows: rows, obs, today: '2026-11-27', eluDates: nDates(70) });
    expect(m?.fresh?.tier).toBe('scarce');
    expect(m?.fresh?.days).toBe(70);
    expect(m?.fresh?.r).toEqual(FRESH_RATES.scarce);
    expect(m?.fresh?.r).not.toBe(FRESH_RATES.scarce);
  });
  it('fresh undefined without eluDates', () => {
    expect(meta?.fresh).toBeUndefined();
  });
  // P189g
  it('sets recent30: empty without records in the last 30 days, points with them', () => {
    expect(meta?.recent30).toEqual([]);
    const m = buildRateMetaV2({
      cellSize: 0.1, yearRows: rows, today: '2026-11-27',
      obs: [...obs, { lat: 58.12345, lon: 25.54321, date: '2026-11-20', source: 'elurikkus' }],
    });
    expect(m?.recent30).toEqual([[58.123, 25.543]]);
  });
});

// P193a: capped GBIF history -> count only the covered years
describe('coverageStartYear + coverageY0', () => {
  const dates = (n: number, first: string): string[] => [first, ...new Array(n - 1).fill('2025-06-01')];
  it('complete history (few rows, or starts in 2016) keeps 2016', () => {
    expect(coverageStartYear(dates(400, '2021-05-01'))).toBe(2016);
    expect(coverageStartYear(dates(GBIF_CAP_ROWS + 100, '2016-04-01'))).toBe(2016);
    expect(coverageStartYear([])).toBe(2016);
  });
  it('capped history starting 2025 -> 2023 (Elurikkus era); starting 2021 -> 2022', () => {
    expect(coverageStartYear(dates(GBIF_CAP_ROWS, '2025-03-09'))).toBe(2023);
    expect(coverageStartYear(dates(GBIF_CAP_ROWS + 500, '2021-01-01'))).toBe(2022);
  });
  it('masks years before coverageY0 out of both the birding and the species years', () => {
    const rows = [{ gi: 577, gj: 260, month: 3, yr_mask: 2047 }]; // April 2016..2026 birded
    const obs: { lat: number; lon: number; date: string; source: 'gbif' | 'elurikkus' }[] = [];
    for (const y of [2018, 2023, 2024, 2025]) obs.push({ lat: 57.75, lon: 26.05, date: y + '-04-15', source: 'gbif' });
    const full = buildRateMetaV2({ cellSize: 0.1, yearRows: rows, obs, today: '2026-12-03' });
    const cut = buildRateMetaV2({ cellSize: 0.1, yearRows: rows, obs, today: '2026-12-03', coverageY0: 2023 });
    const cf = full?.cells.find((x) => x[0] === 577 && x[1] === 260);
    const cc = cut?.cells.find((x) => x[0] === 577 && x[1] === 260);
    expect([popcount(decodeMasks(cf?.[3] || '')[3]), popcount(decodeMasks(cf?.[2] || '')[3])]).toEqual([4, 11]);
    expect([popcount(decodeMasks(cc?.[3] || '')[3]), popcount(decodeMasks(cc?.[2] || '')[3])]).toEqual([3, 4]);
    expect(cut?.coverageY0).toBe(2023);
    expect(full?.coverageY0).toBeUndefined();
    expect(cut?.monthYears[3]).toBe(3);
  });
});

describe('extraMasks (P193b-4)', () => {
  it('ORs gbif_cell_years masks into the species years without a coverage cut', () => {
    const rows = [{ gi: 577, gj: 260, month: 3, yr_mask: 2047 }]; // April 2016..2026 birded
    const obs: { lat: number; lon: number; date: string; source: 'gbif' | 'elurikkus' }[] = [
      { lat: 57.75, lon: 26.05, date: '2025-04-15', source: 'gbif' },
    ];
    // full history says the species was there in April 2016..2023 (bits 0..7)
    const extra = [{ gi: 577, gj: 260, month: 3, yr_mask: 0xff }, { gi: 577, gj: 260, month: 12, yr_mask: 1 }];
    const m = buildRateMetaV2({ cellSize: 0.1, yearRows: rows, obs, today: '2026-12-05', extraMasks: extra });
    const c = m?.cells.find((x) => x[0] === 577 && x[1] === 260);
    expect(popcount(decodeMasks(c?.[3] || '')[3])).toBe(9); // 2016..2023 + 2025
    expect(popcount(decodeMasks(c?.[2] || '')[3])).toBe(11);
    expect(m?.monthYears[3]).toBe(9);
    expect(m?.coverageY0).toBeUndefined();
  });
  it('extra masks alone are enough for a meta (species with no capped points)', () => {
    const m = buildRateMetaV2({ cellSize: 0.1, yearRows: [], obs: [], today: '2026-12-05', extraMasks: [{ gi: 580, gj: 250, month: 4, yr_mask: 3 }] });
    expect(m?.monthYears[4]).toBe(2);
  });
});

describe('recentPointsFrom (P189g)', () => {
  type O = { lat: number; lon: number; date: string; source: 'gbif' | 'elurikkus' };
  const o = (lat: number, lon: number, date: string): O => ({ lat, lon, date, source: 'elurikkus' });
  const TODAY = '2026-11-29';
  it('keeps 29.11 and 01.11, drops 20.10', () => {
    const r = recentPointsFrom([o(58.1, 25.1, '2026-11-29'), o(58.2, 25.2, '2026-11-01'), o(58.3, 25.3, '2026-10-20')], TODAY);
    expect(r).toEqual([[58.1, 25.1], [58.2, 25.2]]);
  });
  it('drops out-of-bbox points', () => {
    const r = recentPointsFrom([o(49.2, -2.2, '2026-11-28'), o(60.5, 25.0, '2026-11-28'), o(58.5, 25.0, '2026-11-28')], TODAY);
    expect(r).toEqual([[58.5, 25]]);
  });
  it('dedupes the same point at 3-decimal precision', () => {
    const r = recentPointsFrom([o(58.12341, 25.54321, '2026-11-28'), o(58.12344, 25.54324, '2026-11-27'), o(58.124, 25.543, '2026-11-26')], TODAY);
    expect(r).toEqual([[58.123, 25.543], [58.124, 25.543]]);
  });
  it('returns newest first', () => {
    const r = recentPointsFrom([o(58.1, 25.1, '2026-11-05'), o(58.2, 25.2, '2026-11-28'), o(58.3, 25.3, '2026-11-15')], TODAY);
    expect(r).toEqual([[58.2, 25.2], [58.3, 25.3], [58.1, 25.1]]);
  });
  it('respects the cap', () => {
    const many = Array.from({ length: 10 }, (_, i) => o(58 + i / 100, 25, '2026-11-2' + i));
    expect(recentPointsFrom(many, TODAY, 30, 3).length).toBe(3);
    expect(recentPointsFrom(many, TODAY).length).toBe(10);
  });
});

// N distinct 'YYYY-MM-DD' days starting at 2023-01-01.
function nDates(n: number): string[] {
  const base = Date.UTC(2023, 0, 1);
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(new Date(base + i * 86400000).toISOString().slice(0, 10));
  return out;
}

describe('freshTierFrom', () => {
  it('tier thresholds 60 / 400 distinct days', () => {
    expect(freshTierFrom(nDates(59))).toEqual({ tier: 'rare', days: 59 });
    expect(freshTierFrom(nDates(60))).toEqual({ tier: 'scarce', days: 60 });
    expect(freshTierFrom(nDates(399))).toEqual({ tier: 'scarce', days: 399 });
    expect(freshTierFrom(nDates(400))).toEqual({ tier: 'common', days: 400 });
  });
  it('duplicate dates count once', () => {
    const d = nDates(59);
    expect(freshTierFrom([...d, ...d, d[0] + 'T10:00:00']).days).toBe(59);
  });
  it('dates before 2023-01-01 and short / empty entries are ignored', () => {
    const r = freshTierFrom([...nDates(59), '2022-12-31', '2020-05-05', '', '2023-05']);
    expect(r).toEqual({ tier: 'rare', days: 59 });
  });
});
