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
