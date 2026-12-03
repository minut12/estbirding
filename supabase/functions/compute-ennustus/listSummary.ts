// supabase/functions/compute-ennustus/listSummary.ts
// P190a: compact per-species summary for the Toenaosus list popup (ennustus_cache.list_summary).
// Mirrors public/maps/shared/prob-rate.js shown() / candidates() / seasonPresence() / bestMonth()
// so the list's crown cell and past-years part match the map's "Praegu" view. The browser adds
// the fresh-report part from the 7-day payload (prob-rate.js listChance). Pure, no I/O.
import { decodeMasks, popcount, type RateMetaV2 } from './rateLayer.ts';

export const LIST_SEASON_KM = 30;
export const LIST_SEASON_CUT = 0.25;
export const LIST_CHANCE_CAP = 95;
export const LIST_RC_CAP = 120;

type Cell = { gi: number; gj: number; any: number[]; sp: number[] };
type Dec = Map<string, Cell>;
export type ListShown = { src: 'own' | 'area' | 'none'; sp: number; any: number; share: number };

export type ListSummaryV1 = {
  v: 1;
  m: number;
  cs: number;
  // Past-years crown for month m (no fresh part): gi, gj, pct, own 1/0, cut 1/0, hist %, share x10000.
  top: [number, number, number, number, number, number, number] | null;
  // Cell the month strip and year line describe (top, else the best-month cell): gi, gj.
  at: [number, number] | null;
  // Years at `at` for month m: with the species, with data, own 1/0.
  yrs: [number, number, number] | null;
  // Share x1000 per month at `at`; -1 = too little data.
  mo: number[];
  // Cells with a report in the last 30 days: gi, gj, share x10000 without this year, own 1/0.
  rc: number[][];
  n30: number;
  fresh: { tier: string; days: number; r: number[][] } | null;
};

const key = (gi: number, gj: number): string => gi + '|' + gj;

function decode(meta: RateMetaV2): Dec {
  const map: Dec = new Map();
  for (const c of meta.cells) map.set(key(c[0], c[1]), { gi: c[0], gj: c[1], any: decodeMasks(c[2]), sp: decodeMasks(c[3]) });
  return map;
}

export function listShown(meta: RateMetaV2, dec: Dec, gi: number, gj: number, m: number, dropMask?: number): ListShown {
  const R = meta.radius || 1;
  const min = meta.minYears || 4;
  const keep = typeof dropMask === 'number' ? ~dropMask : -1;
  const own = dec.get(key(gi, gj));
  const ownAny = own ? popcount(own.any[m] & keep) : 0;
  if (own && ownAny >= min) {
    const osp = popcount(own.sp[m] & keep);
    return { src: 'own', sp: osp, any: ownAny, share: osp / ownAny };
  }
  let a = 0, s = 0, sumA = 0, sumS = 0;
  for (let di = -R; di <= R; di++) {
    for (let dj = -R; dj <= R; dj++) {
      const c = dec.get(key(gi + di, gj + dj));
      if (!c) continue;
      a |= c.any[m] & keep;
      s |= c.sp[m] & keep;
      sumA += popcount(c.any[m] & keep);
      sumS += popcount(c.sp[m] & keep);
    }
  }
  const aa = popcount(a);
  if (aa >= min && sumA > 0) return { src: 'area', sp: popcount(s), any: aa, share: sumS / sumA };
  return { src: 'none', sp: 0, any: aa, share: 0 };
}

// Same order as prob-rate.js candidates(): data cells in meta order, then empty cells with >= 3 data neighbours.
export function listCandidates(dec: Dec): number[][] {
  const out = new Map<string, number[]>();
  const hits = new Map<string, number>();
  for (const c of dec.values()) {
    out.set(key(c.gi, c.gj), [c.gi, c.gj]);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        if (di === 0 && dj === 0) continue;
        const nk = key(c.gi + di, c.gj + dj);
        if (dec.has(nk)) continue;
        hits.set(nk, (hits.get(nk) || 0) + 1);
      }
    }
  }
  for (const [h, n] of hits) if (n >= 3 && !out.has(h)) out.set(h, h.split('|').map(Number));
  return [...out.values()];
}

export function listPresence(meta: RateMetaV2, gi: number, gj: number): boolean | undefined {
  if (!Array.isArray(meta.recent30)) return undefined;
  const size = meta.cellSize;
  const lat0 = (gi + 0.5) * size;
  const lon0 = (gj + 0.5) * size;
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180);
  const lim = LIST_SEASON_KM * LIST_SEASON_KM;
  for (const p of meta.recent30) {
    const dy = (Number(p[0]) - lat0) * 110.57;
    const dx = (Number(p[1]) - lon0) * kx;
    if (dx * dx + dy * dy <= lim) return true;
  }
  return false;
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
}

const pm = (x: number): number => Math.round(x * 1000);
const bp = (x: number): number => Math.round(x * 10000);

export function buildListSummary(meta: RateMetaV2, m: number): ListSummaryV1 {
  const dec = decode(meta);
  const cands = listCandidates(dec);
  // 1. Past-years crown, scored exactly like prob-rate.js render() without a fresh entry.
  let top: { gi: number; gj: number; sc: number[]; share: number; own: number; cut: number } | null = null;
  for (const [gi, gj] of cands) {
    const r = listShown(meta, dec, gi, gj, m);
    if (r.src === 'none') continue;
    const cut = listPresence(meta, gi, gj) === false;
    const hist = r.share * (cut ? LIST_SEASON_CUT : 1);
    const pct = Math.min(LIST_CHANCE_CAP, Math.round(hist * 100));
    const own = r.src === 'own' ? 1 : 0;
    const sc = [pct, own, 0, Math.round(hist * 100)];
    if (sc[0] > 0 && (!top || cmp(sc, top.sc) > 0)) top = { gi, gj, sc, share: r.share, own, cut: cut ? 1 : 0 };
  }
  // 2. Cell for the month strip: the crown, else the best-month crown (Tippkuu tie rule).
  let at: [number, number] | null = top ? [top.gi, top.gj] : null;
  if (!at) {
    let best: number[] | null = null;
    for (const [gi, gj] of cands) {
      for (let mm = 0; mm < 12; mm++) {
        const r = listShown(meta, dec, gi, gj, mm);
        if (r.src === 'none' || r.share <= 0) continue;
        const sc = [r.share, r.sp, r.any];
        if (!best || cmp(sc, best) > 0) { best = sc; at = [gi, gj]; }
      }
    }
  }
  const mo: number[] = [];
  let yrs: [number, number, number] | null = null;
  if (at) {
    for (let mm = 0; mm < 12; mm++) {
      const r = listShown(meta, dec, at[0], at[1], mm);
      mo.push(r.src === 'none' ? -1 : pm(r.share));
      if (mm === m) yrs = [r.sp, r.any, r.src === 'own' ? 1 : 0];
    }
  }
  // 3. Cells with a report in the last 30 days (candidates for a fresh crown in the browser).
  const thisYear = 1 << ((meta.yearLast || new Date().getFullYear()) - (meta.y0 || 2016));
  const rc: number[][] = [];
  const seen = new Set<string>();
  for (const p of meta.recent30 || []) {
    const gi = Math.floor(Number(p[0]) / meta.cellSize);
    const gj = Math.floor(Number(p[1]) / meta.cellSize);
    const k = key(gi, gj);
    if (seen.has(k) || !Number.isFinite(gi) || !Number.isFinite(gj)) continue;
    seen.add(k);
    const r0 = listShown(meta, dec, gi, gj, m, thisYear);
    rc.push([gi, gj, r0.src === 'none' ? 0 : bp(r0.share), r0.src === 'own' ? 1 : 0]);
    if (rc.length >= LIST_RC_CAP) break;
  }
  return {
    v: 1,
    m,
    cs: meta.cellSize,
    top: top ? [top.gi, top.gj, top.sc[0], top.own, top.cut, top.sc[3], bp(top.share)] : null,
    at,
    yrs,
    mo,
    rc,
    n30: (meta.recent30 || []).length,
    fresh: meta.fresh ? { tier: meta.fresh.tier, days: meta.fresh.days, r: meta.fresh.r.map((row) => [...row]) } : null,
  };
}

// Month 0..11 of "now" in Europe/Tallinn.
export function tallinnMonthIdx(now: Date = new Date()): number {
  const s = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Tallinn', month: 'numeric' }).format(now);
  const n = Number(s);
  return n >= 1 && n <= 12 ? n - 1 : now.getUTCMonth();
}
