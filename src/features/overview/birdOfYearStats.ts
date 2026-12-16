// src/features/overview/birdOfYearStats.ts
// P204c: pure helpers for the Ulevaade "Aasta lind" card (get_species_year_stats rows -> bars).

export type YearStatRow = { readonly year: number; readonly obs_count: number; readonly first_date: string | null };
export type YearBar = { readonly year: number; readonly count: number; readonly first: string | null; readonly current: boolean };

const MONTHS_SHORT = ['jaan', 'veebr', 'm\u00e4rts', 'apr', 'mai', 'juuni', 'juuli', 'aug', 'sept', 'okt', 'nov', 'dets'] as const;

/** "2026-05-02" -> "2. mai"; anything else -> null. */
export const shortDayMonth = (iso: string | null): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return null;
  const month = MONTHS_SHORT[Number(m[2]) - 1];
  return month ? `${Number(m[3])}. ${month}` : null;
};

/** "2026-05-02" -> "02.05.2026"; anything else -> null. */
export const fullDate = (iso: string | null): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
};

/** The last `span` years up to `year`, missing years as 0. */
export const buildYearBars = (rows: readonly YearStatRow[], year: number, span = 4): YearBar[] => {
  const byYear = new Map(rows.map((r) => [r.year, r]));
  const out: YearBar[] = [];
  for (let y = year - span + 1; y <= year; y++) {
    const r = byYear.get(y);
    out.push({ year: y, count: r?.obs_count ?? 0, first: r?.first_date ?? null, current: y === year });
  }
  return out;
};

/** Parses the RPC payload defensively (it crosses the network as plain JSON). */
export const parseYearStats = (data: unknown): YearStatRow[] =>
  Array.isArray(data)
    ? data.flatMap((r: unknown) => {
        if (!r || typeof r !== 'object') return [];
        const o = r as Record<string, unknown>;
        const year = Number(o.year);
        const count = Number(o.obs_count);
        if (!Number.isInteger(year) || !Number.isFinite(count)) return [];
        return [{ year, obs_count: count, first_date: typeof o.first_date === 'string' ? o.first_date : null }];
      })
    : [];
