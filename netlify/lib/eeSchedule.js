// P210d: Estonian eBird data is read 3 times a day, and 6 times a day in migration time.
// A cron line cannot change with the season, so it fires 6 times all year and the extra runs stop here.
const EXTRA_HOURS_UTC = [8, 14, 20];
const MIGRATION = [['03-15', '05-31'], ['08-15', '10-31']]; // MM-DD, first and last day included

export function shouldRunEeRefresh(now) {
  if (!EXTRA_HOURS_UTC.includes(now.getUTCHours())) return true;
  const day = now.toISOString().slice(5, 10);
  return MIGRATION.some(([from, to]) => day >= from && day <= to);
}
