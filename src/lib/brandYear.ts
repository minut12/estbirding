// src/lib/brandYear.ts
// P203: which yearly brand set (public/brand/<year>/: app icon, favicon, map
// sidebar icon, og image) a build ships. The set of the latest year that is not
// after the build's year wins; with no set, the default files in public/ stay.
// The build's year is the Europe/Tallinn calendar year, or ICON_YEAR if set
// (netlify.toml sets it for the main branch deploy to preview next year's set).

export const tallinnYear = (now: Date): number =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric' }).format(now));

export const resolveBrandYear = (override: string | undefined, now: Date): number => {
  const n = override ? Number(override) : Number.NaN;
  return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : tallinnYear(now);
};

export const pickBrandYear = (available: readonly number[], year: number): number | null => {
  const ok = available.filter((y) => y <= year);
  return ok.length ? Math.max(...ok) : null;
};
