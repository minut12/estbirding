// supabase/functions/_shared/birdOfYear.ts
// P204d: server copy of the bird of the year table (src/lib/birdOfYear.ts; src/test/birdOfYearShared.test.ts
// keeps the two equal) and the pure rule for the one "first bird of the year" push sent by batch-driver.

export type ServerBirdOfYear = { readonly year: number; readonly nameEt: string; readonly migrant: boolean };

export const SERVER_BIRDS_OF_YEAR: readonly ServerBirdOfYear[] = [
  { year: 2026, nameEt: "Piiritaja", migrant: true },
  { year: 2027, nameEt: "Peoleo", migrant: true },
];

export type FirstOfYearCandidate = { readonly species_name: string; readonly t: string };
export type FirstOfYearPick = { readonly year: number; readonly species_name: string; readonly obs_date: string };

/** Today in Europe/Tallinn as YYYY-MM-DD. */
export const tallinnYmd = (now: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Tallinn", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/**
 * The bird of the year (a migrant) has a record dated in the current Tallinn year that is at most
 * maxAgeDays old: returns its earliest such date, else null. Rows are elurikkus_cache / ebird_cache
 * candidates (latest record per species and source).
 */
export const pickFirstOfYear = (
  candidates: readonly FirstOfYearCandidate[],
  now: Date,
  maxAgeDays: number,
): FirstOfYearPick | null => {
  const today = tallinnYmd(now);
  const year = Number(today.slice(0, 4));
  const bird = SERVER_BIRDS_OF_YEAR.find((b) => b.year === year);
  if (!bird || !bird.migrant) return null;
  const dates = candidates
    .filter((c) => c.species_name === bird.nameEt)
    .map((c) => String(c.t ?? "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d.startsWith(`${year}-`) && d <= today)
    .sort();
  const first = dates[0];
  if (!first) return null;
  const latest = dates[dates.length - 1];
  if ((Date.parse(today) - Date.parse(latest)) / 864e5 > maxAgeDays) return null;
  return { year, species_name: bird.nameEt, obs_date: first };
};

export const firstOfYearMessage = (p: FirstOfYearPick): { title: string; body: string; tag: string } => ({
  title: `Aasta lind ${p.year}`,
  body: `Esimene ${p.species_name.toLowerCase()} on kohal! Vaadeldud ${p.obs_date.slice(8, 10)}.${p.obs_date.slice(5, 7)}.`,
  tag: `aasta-lind-${p.year}`,
});
