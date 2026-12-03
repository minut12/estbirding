// gbif-bulk-refresh / lib.ts
// Pure helpers for the GBIF ingest: no network, no Deno.serve, no env reads —
// so they can be imported by a test without starting a server (P3 D0).

export type CountryCode = "EE" | "FI" | "SE" | "LV" | "LT" | "RU";
export type RarityTier = "none" | "rare" | "super" | "mega";

export const COUNTRIES: readonly CountryCode[] = ["EE", "FI", "SE", "LV", "LT", "RU"];
export const FOREIGN_TIERS: readonly RarityTier[] = ["rare", "super", "mega"];
// NW Russia only: lon 19–40 E, lat 55–70 N. Ring is counter-clockwise (GBIF requirement).
export const RU_BBOX_WKT = "POLYGON((19 55,40 55,40 70,19 70,19 55))";
export const YEAR_FROM_MIN = 2000;

export const DENSITY_YEAR_FROM = 2010; // fixed window for the density check, independent of mode
export const MAX_CELL_ROWS_DEFAULT = 3000; // = page_cap 10 × 300: a cell under this is always pulled complete

export const isCountry = (v: unknown): v is CountryCode =>
  typeof v === "string" && (COUNTRIES as readonly string[]).includes(v);

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const geometryParam = (country: CountryCode): string =>
  country === "RU" ? `&geometry=${encodeURIComponent(RU_BBOX_WKT)}` : "";

export function buildOccurrenceUrl(
  taxonKey: number,
  country: CountryCode,
  yFrom: number,
  yTo: number,
  page: number,
): string {
  return `https://api.gbif.org/v1/occurrence/search?taxonKey=${taxonKey}&country=${country}&hasCoordinate=true${
    geometryParam(country)
  }` + `&year=${yFrom},${yTo}&limit=300&offset=${page * 300}`;
}

// /occurrence/count rejects hasCoordinate ("Invalid parameter name"), so the
// density probe reads `count` off a search with limit=0 instead.
export function buildCountUrl(
  taxonKey: number,
  country: CountryCode,
  yFrom: number,
  yTo: number,
): string {
  return `https://api.gbif.org/v1/occurrence/search?taxonKey=${taxonKey}&country=${country}&hasCoordinate=true${
    geometryParam(country)
  }` + `&year=${yFrom},${yTo}&limit=0`;
}

export interface SelectedSpecies {
  species_name: string;
  species_lat: string;
  tier: string;
}

// EE takes every species that has a scientific name (unchanged from v22).
// Foreign countries take rare+ only.
export function selectSpecies(
  items: Record<string, unknown>,
  country: CountryCode,
): SelectedSpecies[] {
  return Object.entries(items)
    .map(([estKey, v]) => {
      const item = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const lat = item.scientificName;
      return {
        species_name: cap(estKey),
        species_lat: (lat ? String(lat) : "").trim(),
        tier: String(item.rarityLevel ?? "none"),
      };
    })
    .filter((s) => s.species_lat)
    .filter((s) => country === "EE" || (FOREIGN_TIERS as readonly string[]).includes(s.tier))
    .sort((a, b) => a.species_name.localeCompare(b.species_name));
}

// ---------------------------------------------------------------------------
// P193b-2: "cellyears" backfill. GBIF pages for one species and one year are folded
// into 0.05 deg cell x month year masks (public.gbif_cell_years, bit k = 2016 + k).
// 0.05 deg cells nest exactly in the 0.10 / 0.15 / 0.20 cells of prob_grid_years.
export const CELL_DEG = 0.05;
export const CELL_Y0 = 2016;
export const CELL_BBOX = { minLat: 57.3, maxLat: 59.9, minLon: 21.3, maxLon: 28.5 };
export const GBIF_OFFSET_MAX = 100000; // GBIF search: offset + limit must stay <= 100,000

export interface GbifRecord {
  decimalLatitude?: number | null;
  decimalLongitude?: number | null;
  year?: number | null;
  month?: number | null;
  day?: number | null;
  eventDate?: string | null;
}

export interface CellYearRow {
  species_name: string;
  gi: number;
  gj: number;
  month: number;
  yr_mask: number;
}

export function cellIndex(v: number): number {
  return Math.floor(v / CELL_DEG + 1e-9);
}

export function buildYearPageUrl(taxonKey: number, year: number, offset: number): string {
  return `https://api.gbif.org/v1/occurrence/search?taxonKey=${taxonKey}&country=EE&hasCoordinate=true` +
    `&year=${year}&limit=300&offset=${offset}`;
}

// Year and month (1..12) of a record; null when unusable. GBIF turns partial dates into
// 1 January, so 1 January is dropped exactly like the prob_grid_years view does for GBIF.
export function recordYearMonth(o: GbifRecord): { y: number; m: number } | null {
  let y = Number(o.year), m = Number(o.month), d = Number(o.day);
  if (!(y > 0) || !(m >= 1 && m <= 12)) {
    const s = String(o.eventDate || "").slice(0, 10);
    const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!mm) return null;
    y = Number(mm[1]); m = Number(mm[2]); d = Number(mm[3]);
  }
  if (!(m >= 1 && m <= 12)) return null;
  if (m === 1 && (d === 1 || !(d >= 1))) return null;
  if (y < CELL_Y0 || y > CELL_Y0 + 15) return null;
  return { y, m };
}

export function aggregateCellYears(speciesName: string, records: GbifRecord[]): CellYearRow[] {
  const byKey = new Map<string, CellYearRow>();
  for (const o of records) {
    const lat = Number(o.decimalLatitude), lon = Number(o.decimalLongitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (lat < CELL_BBOX.minLat || lat > CELL_BBOX.maxLat || lon < CELL_BBOX.minLon || lon > CELL_BBOX.maxLon) continue;
    const ym = recordYearMonth(o);
    if (!ym) continue;
    const gi = cellIndex(lat), gj = cellIndex(lon), month = ym.m - 1;
    const k = gi + "|" + gj + "|" + month;
    const row = byKey.get(k) || { species_name: speciesName, gi, gj, month, yr_mask: 0 };
    row.yr_mask |= 1 << (ym.y - CELL_Y0);
    byKey.set(k, row);
  }
  return [...byKey.values()];
}

// Next state after one page: done at endOfRecords, when the count is reached, or at GBIF's offset ceiling.
export function nextPageState(
  prevOffset: number,
  pageLen: number,
  count: number,
  endOfRecords: boolean,
): { nextOffset: number; done: boolean; capped: boolean } {
  const nextOffset = prevOffset + pageLen;
  const capped = !endOfRecords && nextOffset + 300 > GBIF_OFFSET_MAX && nextOffset < count;
  return { nextOffset, done: endOfRecords || pageLen === 0 || nextOffset >= count || capped, capped };
}
