// supabase/functions/_shared/kevadranneKind.ts
// P197c-2: "is it a spring migrant" for the Kevadranne arrivals, from the same Randeajad rule the map panel
// uses (window.__randeajadKind). A species_meta is_migrant override, when set, wins.
import { R } from "./randeajad.ts";

export type HistRow = [number, number] | [number, number, number, number];
export type SpringWin = { a: number; b: number; pk?: number } | { diffuse: true } | null;
export type KevadKind = { migrant: boolean; spring: SpringWin; source: "manual" | "randeajad" | "none" };

type AnalyseResult = { kind: "few" | "resident" | "winter" | "migrant"; spring?: SpringWin };

interface RandeajadApi {
  analyse: (rows: HistRow[], opts: { resident: boolean }) => AnalyseResult;
  isResident: (name: string) => boolean;
  yearPeak: (wk: number[], win: SpringWin, lastWeek?: number) => number | null;
}

const api = R as unknown as RandeajadApi;

function springOf(res: AnalyseResult | null): SpringWin {
  return res && res.kind === "migrant" ? (res.spring ?? null) : null;
}

export function kevadranneKind(
  name: string,
  rows: HistRow[] | undefined,
  override: boolean | undefined,
): KevadKind {
  const res: AnalyseResult | null = rows && rows.length
    ? api.analyse(rows, { resident: api.isResident(name) })
    : null;
  if (override === true) return { migrant: true, spring: springOf(res), source: "manual" };
  if (override === false) return { migrant: false, spring: null, source: "manual" };
  if (!res) return { migrant: false, spring: null, source: "none" };
  return { migrant: res.kind === "migrant", spring: springOf(res), source: "randeajad" };
}
