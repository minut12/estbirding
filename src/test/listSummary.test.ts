// src/test/listSummary.test.ts
// P190a/b: ennustus_cache.list_summary (compute-ennustus listSummary.ts) + prob-rate.js listChance must give
// the same crown and % as the map's "Praegu" view (prob-rate.js candidates / chanceFor / seasonPresence).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildListSummary, listCandidates, type ListSummaryV1 } from '../../supabase/functions/compute-ennustus/listSummary';
import { FRESH_RATES, type RateMetaV2, type RateCellV2 } from '../../supabase/functions/compute-ennustus/rateLayer';

type Obs = { d: string; lat: number; lon: number };
type Fresh = { gi: number; gj: number; k: number; ds: number; last: string; days: string[] };
type Chance = { pct: number; hist: number; r: { src: string }; f: Fresh | null };
type ListResult = { pct: number | null; gi: number | null; gj: number | null; group: string; freshDs: number | null; freshK: number };
type ProbRate = {
  candidates: (meta: RateMetaV2) => number[][];
  freshIndex: (meta: RateMetaV2, obs: Obs[], today: string) => Record<string, Fresh>;
  chanceFor: (meta: RateMetaV2, gi: number, gj: number, m: number, f: Fresh | null, pres?: boolean) => Chance | null;
  seasonPresence: (meta: RateMetaV2, gi: number, gj: number, recent?: Obs[]) => boolean | undefined;
  listChance: (s: ListSummaryV1 | null, recent: Obs[], today: string) => ListResult | null;
};

function load(): ProbRate {
  const code = fs.readFileSync(path.resolve(__dirname, '../../public/maps/shared/prob-rate.js'), 'utf8');
  const mod = { exports: {} as ProbRate };
  vm.runInNewContext(code, { module: mod, localStorage: { getItem: () => null, setItem: () => undefined }, Intl, Number });
  return mod.exports;
}
const R = load();

// Seeded PRNG so failures reproduce.
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const hex = (m: number[]): string => m.map((v) => (v & 0xffff).toString(16).padStart(4, '0')).join('');

function randomMeta(seed: number): { meta: RateMetaV2; recent: Obs[] } {
  const r = rng(seed);
  const cells: RateCellV2[] = [];
  for (let gi = 580; gi < 590; gi++) {
    for (let gj = 220; gj < 232; gj++) {
      if (r() < 0.45) continue;
      const any: number[] = [], sp: number[] = [];
      let hasSp = false;
      for (let m = 0; m < 12; m++) {
        let a = 0, s = 0;
        for (let b = 0; b < 11; b++) {
          if (r() < 0.5) { a |= 1 << b; if (r() < 0.35) { s |= 1 << b; hasSp = true; } }
        }
        any.push(a); sp.push(s);
      }
      cells.push([gi, gj, hex(any), hasSp ? hex(sp) : '']);
    }
  }
  const recent30: number[][] = [];
  const recent: Obs[] = [];
  const n = Math.floor(r() * 12);
  for (let i = 0; i < n; i++) {
    const lat = Math.round((58.0 + r() * 1.0) * 1000) / 1000;
    const lon = Math.round((22.0 + r() * 1.2) * 1000) / 1000;
    recent30.push([lat, lon]);
    if (r() < 0.6) recent.push({ d: '2026-11-' + String(30 - Math.floor(r() * 7)).padStart(2, '0'), lat, lon });
  }
  const tier = (['rare', 'scarce', 'common'] as const)[Math.floor(r() * 3)];
  const meta: RateMetaV2 = {
    v: 2, cellSize: 0.1, y0: 2016, yearLast: 2026, minYears: 4, radius: 2,
    seasonMonths: [], seasonLabel: '', monthYears: [], cells, recent30,
    fresh: { tier, days: 100, r: FRESH_RATES[tier].map((row) => [...row]) },
  };
  return { meta, recent };
}

// The map's "Praegu" crown (prob-rate.js render without Leaflet).
function mapCrown(meta: RateMetaV2, recent: Obs[], today: string, m: number): { pct: number; gi: number; gj: number } | null {
  const fi = R.freshIndex(meta, recent, today);
  const list = R.candidates(meta);
  const inList = new Set(list.map((c) => c[0] + '|' + c[1]));
  for (const k of Object.keys(fi)) if (!inList.has(k)) list.push([fi[k].gi, fi[k].gj]);
  let top: { sc: number[]; gi: number; gj: number } | null = null;
  for (const [gi, gj] of list) {
    const f = fi[gi + '|' + gj] || null;
    const c = R.chanceFor(meta, gi, gj, m, f, R.seasonPresence(meta, gi, gj, recent));
    if (!c) continue;
    const sc = [c.pct, c.r.src === 'own' ? 1 : 0, c.f ? c.f.k : 0, c.hist];
    const better = (a: number[], b: number[]): boolean => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
    if (sc[0] > 0 && (!top || better(sc, top.sc))) top = { sc, gi, gj };
  }
  return top ? { pct: top.sc[0], gi: top.gi, gj: top.gj } : null;
}

describe('list summary matches the map crown', () => {
  it('candidates in the same order as prob-rate.js', () => {
    const { meta } = randomMeta(7);
    const dec = new Map(meta.cells.map((c) => [c[0] + '|' + c[1], { gi: c[0], gj: c[1], any: [], sp: [] }]));
    // listCandidates only needs keys and gi/gj
    expect(listCandidates(dec as never)).toEqual(R.candidates(meta));
  });
  for (let seed = 1; seed <= 60; seed++) {
    it('random meta #' + seed + ': same % and cell as the map', () => {
      const { meta, recent } = randomMeta(seed);
      const today = '2026-11-30';
      const s = buildListSummary(meta, 10);
      const got = R.listChance(JSON.parse(JSON.stringify(s)), recent, today);
      const want = mapCrown(meta, recent, today, 10);
      expect(got && got.pct).toBe(want ? want.pct : null);
      if (want) expect([got && got.gi, got && got.gj]).toEqual([want.gi, want.gj]);
    });
  }
});

describe('groups', () => {
  const base = randomMeta(3).meta;
  it('report within 3 days -> fresh', () => {
    const lat = base.recent30![0]?.[0] ?? 58.5, lon = base.recent30![0]?.[1] ?? 22.5;
    const s = buildListSummary({ ...base, recent30: [[lat, lon]] }, 10);
    const res = R.listChance(s, [{ d: '2026-11-29', lat, lon }], '2026-11-30');
    expect(res && res.group).toBe('fresh');
    expect(res && res.freshDs).toBe(1);
  });
  it('reports in 30 days but none fresh -> season', () => {
    const s = buildListSummary({ ...base, recent30: [[58.5, 22.5]] }, 10);
    expect(R.listChance(s, [], '2026-11-30')?.group).toBe('season');
  });
  it('nothing in 30 days -> off', () => {
    const s = buildListSummary({ ...base, recent30: [] }, 10);
    expect(R.listChance(s, [], '2026-11-30')?.group).toBe('off');
    expect(s.n30).toBe(0);
  });
  it('no summary -> null', () => {
    expect(R.listChance(null, [], '2026-11-30')).toBeNull();
  });
  it('month strip has 12 values and the year line for the month', () => {
    const s = buildListSummary(base, 10);
    expect(s.mo.length).toBe(12);
    expect(s.yrs && s.yrs.length).toBe(3);
  });
});
