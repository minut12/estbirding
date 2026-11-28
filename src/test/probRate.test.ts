// src/test/probRate.test.ts
// P189d: public/maps/shared/prob-rate.js v2 (years-based), loaded like randeajad.js.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

type Cell = [number, number, string, string];
type Meta = {
  v: 2; cellSize: number; y0: number; yearLast: number; minYears: number; radius: number;
  seasonMonths: number[]; seasonLabel: string; monthYears: number[]; cells: Cell[];
};
type Shown = { src: 'own' | 'area' | 'none'; sp: number; any: number; ownAny: number; m?: number };
type ProbRate = {
  hasMeta: (m: unknown) => boolean;
  popcount: (n: number) => number;
  shown: (meta: Meta, gi: number, gj: number, m: number) => Shown;
  bestMonth: (meta: Meta, gi: number, gj: number) => Shown | null;
  binOf: (sp: number, any: number) => number;
  styleFor: (r: Shown) => { fillColor: string; fillOpacity: number };
  candidates: (meta: Meta) => number[][];
  seasonLabelEt: (m: number[]) => string;
  tallinnMonth: (d: Date) => number;
  popupHtml: (o: Record<string, unknown>) => string;
  render: (o: Record<string, unknown>) => { count: number; withSp: number };
};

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
    // any = 2016..2024 except none missing -> years 2016-2024 = 9; sp = 2017, 2020, 2023 = 3
    expect([r.sp, r.any]).toEqual([3, 9]);
    expect(R.styleFor(r).fillOpacity).toBe(0.45);
  });
  it('too little data anywhere -> none', () => {
    expect(R.shown(meta, 300, 100, 5).src).toBe('none');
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
  it('own cell shows years, never a percentage', () => {
    const h = R.popupHtml({ meta, gi: 577, gj: 260, species: 'Tait', now: 3, old: { gbifCount: 200, eluCount: 36 } });
    expect(h).toContain('aastal 11-st');
    expect(h).toContain('>10<');
    expect(h).toContain('>200<');
    expect(h.replace(/style="[^"]*"/g, "")).not.toMatch(/\d%/);
  });
  it('area popup carries the explanation note', () => {
    const h = R.popupHtml({ meta, gi: 588, gj: 225, species: 'Kaeblik', now: 10, old: null });
    expect(h).toContain('aastal 9-st');
    expect(h).toContain('vaid 1 aastal');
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
