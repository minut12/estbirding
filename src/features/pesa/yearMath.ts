// src/features/pesa/yearMath.ts
// P218n: days of a year and the race against the year before. Dates are compared by month and day.
/** The first day of every month (1 = 1 January) and the end; 29 February shares its place with 1 March. */
export const MONTH_STARTS = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366] as const;
export const dayOfYear = (iso: string) => Math.min(365, MONTH_STARTS[Number(iso.slice(5, 7)) - 1] + Number(iso.slice(8, 10)) - 1);

/** The number of species after that day. */
export type RacePoint = { date: string; n: number };
const monthDay = (iso: string) => iso.slice(5, 10);
const at = (points: readonly RacePoint[], day: string) => points.reduce((n, p) => (monthDay(p.date) <= day ? p.n : n), 0);

export type Race = {
  now: number;
  then: number;
  /** The day the lead was last taken, when the year is ahead; again = not for the first time. */
  lead: { date: string; again: boolean } | null;
  most: { date: string; n: number } | null;
};
/** end = the last day that counts: today, or 31 December of a past year. Points are oldest first. */
export function raceOf(points: readonly RacePoint[], before: readonly RacePoint[], end: string): Race {
  const last = monthDay(end);
  const year = end.slice(0, 4);
  const days = [...new Set([...points, ...before].map((p) => monthDay(p.date)))].filter((d) => d <= last).sort();
  let lead: Race['lead'] = null;
  let most: Race['most'] = null;
  let ahead = false;
  let times = 0;
  for (const day of days) {
    const diff = at(points, day) - at(before, day);
    if (diff > 0 && !ahead) { times += 1; lead = { date: `${year}-${day}`, again: times > 1 }; }
    ahead = diff > 0;
    if (diff > (most?.n ?? 0)) most = { date: `${year}-${day}`, n: diff };
  }
  return { now: at(points, last), then: at(before, last), lead: ahead ? lead : null, most };
}

const two = (n: number) => String(n).padStart(2, '0');
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
/** Days left in the year after today. */
export const daysLeft = (iso: string) => Math.round((Date.UTC(Number(iso.slice(0, 4)), 11, 31) - Date.parse(`${iso}T00:00:00Z`)) / 86_400_000);
