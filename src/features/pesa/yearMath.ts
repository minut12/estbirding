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

/** The last day of the year that counts. The device can still be in the old year when Estonia is in the new one. */
export function lastDay(year: number, over: boolean, today = todayIso()): string {
  if (over || today > `${year}-12-31`) return `${year}-12-31`;
  return today < `${year}-01-01` ? `${year}-01-01` : today;
}

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const isoOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
/** The months from that day to 30 days later, 1 to 12. */
export const monthsAhead = (iso: string) => new Set([0, 15, 30].map((n) => Number(isoOf(dayNumber(iso) + n).slice(5, 7))));
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
/** 0 = Monday */
export const weekdayOf = (iso: string) => (dayNumber(iso) + 3) % 7;
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The most days in a row. Dates are oldest first and different. */
export function longestStreak(dates: readonly string[]): number {
  let run = 0;
  let most = 0;
  dates.forEach((date, i) => { run = i > 0 && daysBetween(dates[i - 1], date) === 1 ? run + 1 : 1; most = Math.max(most, run); });
  return most;
}
/** The longest time without sightings between two days with them. */
export function longestBreak(dates: readonly string[]): { from: string; to: string; days: number } | null {
  let most: { from: string; to: string; days: number } | null = null;
  dates.forEach((date, i) => {
    const days = i > 0 ? daysBetween(dates[i - 1], date) - 1 : 0;
    if (days > (most?.days ?? 0)) most = { from: isoOf(dayNumber(dates[i - 1]) + 1), to: isoOf(dayNumber(date) - 1), days };
  });
  return most;
}

/** When every 25th species of the year came (every 50th in a long list), before the number the year has now. */
export function milestones(race: readonly RacePoint[], value: number): RacePoint[] {
  const step = value > 150 ? 50 : 25;
  const out: RacePoint[] = [];
  for (let n = step; n < value; n += step) {
    const point = race.find((p) => p.n >= n);
    if (point) out.push({ date: point.date, n });
  }
  return out;
}
/** The days that added most species to the year, at most three. */
export const biggestDays = (race: readonly RacePoint[]): RacePoint[] =>
  race.map((p, i) => ({ date: p.date, n: p.n - (race[i - 1]?.n ?? 0) })).sort((a, b) => b.n - a.n || a.date.localeCompare(b.date)).slice(0, 3);

/** Months without sightings that are over, and the best result of an earlier year in each. months = 12 numbers.
 * In the very first year nothing is missed before the first sighting. */
export function missedMonths(year: number, months: readonly number[], earlier: readonly { year: number; months: readonly number[] }[], end: string, over: boolean): { month: number; best: number; years: number[] }[] {
  const now = Number(end.slice(5, 7));
  const rows = earlier.filter((y) => y.year < year);
  const start = rows.length > 0 ? 0 : months.findIndex((n) => n > 0);
  return months.flatMap((n, i) => {
    if (n > 0 || i < start || (i + 1 >= now && !over)) return [];
    const best = Math.max(0, ...rows.map((y) => y.months[i]));
    return [{ month: i + 1, best, years: best ? rows.filter((y) => y.months[i] === best).map((y) => y.year).sort() : [] }];
  }).sort((a, b) => b.best - a.best || a.month - b.month);
}
