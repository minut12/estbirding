// supabase/functions/compute-ennustus/rateLayer.ts
// P189d Toenaosuse kaart v2: years-based measure. Per grid cell and month, which years since 2016
// had real birding there (public.prob_grid_years, >= 3 species) and which years this species was
// recorded (GBIF + Elurikkus, GBIF 1 January placeholders dropped). Stored as year bitmasks so the
// map can pool an area ("umbruses") and pick months in the browser. Pure functions, no imports.
// Keep every constant identical to the SQL view: gi = floor(lat / size), gj = floor(lon / size),
// month 0..11, bit k = year RATE_Y0 + k, bbox 57.3-59.9 / 21.3-28.5.

export type YearRow = { gi: number; gj: number; month: number; yr_mask: number };
export type SpeciesObs = { lat: number; lon: number; date: string; source: 'gbif' | 'elurikkus' };

// [gi, gj, anyHex, spHex]: 12 months x 4 hex chars each (16 bits = years Y0..Y0+15).
// anyHex = effort years OR species years. spHex = '' when the species was never recorded in the cell.
export type RateCellV2 = [number, number, string, string];

export type RateMetaV2 = {
  v: 2;
  cellSize: number;
  y0: number;
  yearLast: number;
  minYears: number;
  radius: number;
  seasonMonths: number[];
  seasonLabel: string;
  monthYears: number[];
  cells: RateCellV2[];
  fresh?: FreshMeta;
  recent30?: number[][];
  // P193a: first year counted (both "years with data" and "years with the species"); RATE_Y0 when complete.
  coverageY0?: number;
};

export type FreshTier = 'rare' | 'scarce' | 'common';
export type FreshMeta = { tier: FreshTier; days: number; r: number[][] };

// P189e backtest 2026-11-28: eElurikkus 2023+, 0.15 deg cells. r[k-1][ds] = % of birds
// re-reported in the same cell within the next 2 days; k = days seen in the 7 days up to
// the last report (index 2 = 3 or more), ds = days since the last report (0..3).
export const FRESH_RATES: Record<FreshTier, number[][]> = {
  rare: [[15, 6, 4, 3], [47, 17, 9, 9], [57, 33, 21, 16]],
  scarce: [[13, 9, 8, 7], [25, 19, 16, 14], [54, 38, 31, 26]],
  common: [[12, 9, 7, 7], [25, 19, 16, 15], [63, 41, 33, 29]],
};
export const FRESH_SINCE = '2023-01-01';
const FRESH_RARE_MAX_DAYS = 60;
const FRESH_SCARCE_MAX_DAYS = 400;

// Tier from the number of distinct Elurikkus report days since `since`.
export function freshTierFrom(eluDates: string[], since: string = FRESH_SINCE): { tier: FreshTier; days: number } {
  const set = new Set<string>();
  for (const d of eluDates) {
    if (!d || d.length < 10) continue;
    const day = d.slice(0, 10);
    if (day >= since) set.add(day);
  }
  const days = set.size;
  const tier: FreshTier = days < FRESH_RARE_MAX_DAYS ? 'rare' : days < FRESH_SCARCE_MAX_DAYS ? 'scarce' : 'common';
  return { tier, days };
}

export const RATE_BBOX = { minLat: 57.3, maxLat: 59.9, minLon: 21.3, maxLon: 28.5 };
export const RATE_Y0 = 2016;
export const RATE_MIN_YEARS = 4;
export const RATE_SEASON_SHARE = 0.97;
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LAST_DAY = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const EN_DASH = '\u2013';

// Area radius in cells: same physical distance for every cell size (2 at 0.1, 1 at 0.15 / 0.2).
export function radiusFor(cellSize: number): number {
  return cellSize < 0.125 ? 2 : 1;
}

// 'YYYY-MM-DD' of "now" in Europe/Tallinn (the runtime clock is UTC).
export function tallinnToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function popcount(n: number): number {
  let c = 0;
  let v = n >>> 0;
  while (v) { v &= v - 1; c++; }
  return c;
}

// P189g: [lat, lon] (3 decimals, deduped, newest first) of this species' records in the last
// RECENT_DAYS days up to `today`. The map uses it for "reported within 30 km this season".
export const RECENT_DAYS = 30;
export const RECENT_CAP = 400;
export function recentPointsFrom(obs: SpeciesObs[], today: string, days: number = RECENT_DAYS, cap: number = RECENT_CAP): number[][] {
  const t = Date.parse(today + 'T00:00:00Z');
  if (!Number.isFinite(t)) return [];
  const cutoff = new Date(t - days * 86400000).toISOString().slice(0, 10);
  const rows = obs
    .filter((o) => {
      const d = String(o.date || '').slice(0, 10);
      return d.length === 10 && d >= cutoff && d <= today && Number.isFinite(o.lat) && Number.isFinite(o.lon) && inBbox(o.lat, o.lon);
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const o of rows) {
    const lat = Math.round(o.lat * 1000) / 1000;
    const lon = Math.round(o.lon * 1000) / 1000;
    const k = lat + ',' + lon;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push([lat, lon]);
    if (out.length >= cap) break;
  }
  return out;
}

function inBbox(lat: number, lon: number): boolean {
  return lat >= RATE_BBOX.minLat && lat <= RATE_BBOX.maxLat && lon >= RATE_BBOX.minLon && lon <= RATE_BBOX.maxLon;
}

// GBIF coerces partial dates to 1 January; the view drops those for GBIF only.
function keepObs(o: SpeciesObs): { y: number; m: number; d: string } | null {
  const d = String(o.date || '').slice(0, 10);
  const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!mm) return null;
  const y = Number(mm[1]);
  const m = Number(mm[2]) - 1;
  if (y < RATE_Y0 || y > RATE_Y0 + 15) return null;
  if (o.source === 'gbif' && m === 0 && mm[3] === '01') return null;
  return { y, m, d };
}

export function encodeMasks(masks: number[]): string {
  return masks.map((v) => (v & 0xffff).toString(16).padStart(4, '0')).join('');
}

export function decodeMasks(hex: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < 12; i++) out.push(hex ? parseInt(hex.slice(i * 4, i * 4 + 4), 16) || 0 : 0);
  return out;
}

// P193a: gbif_occurrences holds only the newest ~3,000 rows per species (gbif-bulk-refresh page cap), so a
// common species' GBIF history can start in 2024-2025 while the birding years come from every species since
// 2016. Such a species could never score more than a few years out of ten. When the history is cut, count
// only the years it covers: from the first full GBIF year, or 2023 (Elurikkus era) if that is earlier.
export const GBIF_CAP_ROWS = 2500;
export const ELU_FULL_FROM = 2023;
export function coverageStartYear(gbifDates: string[]): number {
  let first = 0;
  for (const d of gbifDates) {
    const y = Number(String(d || '').slice(0, 4));
    if (y >= RATE_Y0 && (!first || y < first)) first = y;
  }
  if (gbifDates.length < GBIF_CAP_ROWS || !first || first <= RATE_Y0) return RATE_Y0;
  return Math.min(ELU_FULL_FROM, first + 1);
}
function coverageMask(y0: number): number {
  let m = 0;
  for (let y = Math.max(y0, RATE_Y0); y <= RATE_Y0 + 15; y++) m |= 1 << (y - RATE_Y0);
  return m;
}

// Shortest circular run of months holding at least `share` of the species' month-years.
export function seasonMonthsFrom(monthYears: number[], share: number = RATE_SEASON_SHARE): number[] {
  const total = monthYears.reduce((s, v) => s + v, 0);
  const all = Array.from({ length: 12 }, (_, i) => i);
  if (total <= 0) return all;
  for (let len = 1; len <= 12; len++) {
    let bestStart = -1;
    let bestSum = -1;
    for (let start = 0; start < 12; start++) {
      let sum = 0;
      for (let k = 0; k < len; k++) sum += monthYears[(start + k) % 12];
      if (sum >= share * total && sum > bestSum) { bestSum = sum; bestStart = start; }
    }
    if (bestStart >= 0) return Array.from({ length: len }, (_, k) => (bestStart + k) % 12);
  }
  return all;
}

// Same "Mon D - Mon D" format as the old label (the map translates it).
export function seasonLabelFrom(months: number[]): string {
  if (months.length >= 12) return 'Jan 1 ' + EN_DASH + ' Dec 31';
  const first = months[0];
  const last = months[months.length - 1];
  return MONTHS_EN[first] + ' 1 ' + EN_DASH + ' ' + MONTHS_EN[last] + ' ' + MONTH_LAST_DAY[last];
}

const key = (gi: number, gj: number): string => gi + '|' + gj;

// Species year masks per cell (12 months) and Estonia-wide month-years (for the season label).
export function speciesMasks(obs: SpeciesObs[], cellSize: number): { byCell: Map<string, number[]>; monthYears: number[] } {
  const byCell = new Map<string, number[]>();
  const monthMask = new Array(12).fill(0);
  for (const o of obs) {
    const lat = Number(o.lat);
    const lon = Number(o.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBbox(lat, lon)) continue;
    const k = keepObs(o);
    if (!k) continue;
    const bit = 1 << (k.y - RATE_Y0);
    const ck = key(Math.floor(lat / cellSize), Math.floor(lon / cellSize));
    const arr = byCell.get(ck) || new Array(12).fill(0);
    arr[k.m] |= bit;
    byCell.set(ck, arr);
    monthMask[k.m] |= bit;
  }
  return { byCell, monthYears: monthMask.map(popcount) };
}

export function effortMasks(rows: YearRow[]): Map<string, number[]> {
  const byCell = new Map<string, number[]>();
  for (const r of rows) {
    const k = key(r.gi, r.gj);
    const arr = byCell.get(k) || new Array(12).fill(0);
    arr[r.month] |= Number(r.yr_mask) || 0;
    byCell.set(k, arr);
  }
  return byCell;
}

// meta v2 for ennustus_cells_cache.meta. Null when the species has no usable record since 2016.
// P193b-4: extraMasks = the species' own years per cell and month from gbif_cell_years (full GBIF history,
// already rolled up to cellSize by the gbif_cell_years_for RPC). ORed into the masks from point records.
export function mergeExtraMasks(byCell: Map<string, number[]>, extra: YearRow[]): void {
  for (const r of extra) {
    const m = Number(r.month);
    if (!(m >= 0 && m <= 11)) continue;
    const k = key(r.gi, r.gj);
    const arr = byCell.get(k) || new Array(12).fill(0);
    arr[m] |= Number(r.yr_mask) || 0;
    byCell.set(k, arr);
  }
}

export function buildRateMetaV2(args: { cellSize: number; yearRows: YearRow[]; obs: SpeciesObs[]; today: string; eluDates?: string[]; coverageY0?: number; extraMasks?: YearRow[] }): RateMetaV2 | null {
  const { cellSize, yearRows, obs, today, eluDates } = args;
  const cov = args.coverageY0 && args.coverageY0 > RATE_Y0 ? args.coverageY0 : RATE_Y0;
  const keep = coverageMask(cov);
  const masked = speciesMasks(obs, cellSize);
  if (args.extraMasks && args.extraMasks.length) mergeExtraMasks(masked.byCell, args.extraMasks);
  const sp = new Map<string, number[]>();
  for (const [k, arr] of masked.byCell) sp.set(k, arr.map((v) => v & keep));
  const monthYears = masked.byCell.size ? new Array(12).fill(0).map((_, m) => {
    let mm = 0;
    for (const arr of sp.values()) mm |= arr[m];
    return popcount(mm);
  }) : masked.monthYears;
  if (monthYears.reduce((s, v) => s + v, 0) === 0) return null;
  const eff = effortMasks(yearRows);
  const keys = new Set<string>([...eff.keys(), ...sp.keys()]);
  const cells: RateCellV2[] = [];
  for (const k of keys) {
    const e = eff.get(k) || new Array(12).fill(0);
    const s = sp.get(k);
    // A real record of this species always makes that year count (Kristian's rule).
    const any = e.map((v, m) => (v & keep) | (s ? s[m] : 0));
    if (any.every((v) => v === 0)) continue;
    const [gi, gj] = k.split('|').map(Number);
    cells.push([gi, gj, encodeMasks(any), s && s.some((v) => v) ? encodeMasks(s) : '']);
  }
  cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const seasonMonths = seasonMonthsFrom(monthYears);
  const meta: RateMetaV2 = {
    v: 2,
    cellSize,
    y0: RATE_Y0,
    yearLast: Number(today.slice(0, 4)),
    minYears: RATE_MIN_YEARS,
    radius: radiusFor(cellSize),
    seasonMonths,
    seasonLabel: seasonLabelFrom(seasonMonths),
    monthYears,
    cells,
  };
  meta.recent30 = recentPointsFrom(obs, today);
  if (cov > RATE_Y0) meta.coverageY0 = cov;
  if (eluDates) {
    const { tier, days } = freshTierFrom(eluDates);
    meta.fresh = { tier, days, r: FRESH_RATES[tier].map((row) => [...row]) };
  }
  return meta;
}
