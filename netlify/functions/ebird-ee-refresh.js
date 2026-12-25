// Scheduled: Estonian recent observations -> Supabase `ebird_cache`.
// Port of the n8n workflow "My workflow 2" (a2ee1WpJsb63Jlyc).
import { runEeRefresh, withCronLog } from '../lib/ebird.js';
import { shouldRunEeRefresh } from '../lib/eeSchedule.js';

export default async (req) => {
  if (!shouldRunEeRefresh(new Date())) return; // P210d: extra run outside migration time
  const { next_run } = await req.json().catch(() => ({}));
  const result = await withCronLog('ebird-ee', () => runEeRefresh()); // P181e: logged in cron_runs
  console.log(JSON.stringify({ fn: 'ebird-ee-refresh', next_run, ...result }));
};

// 07/11/14/17/21/23 Tallinn (summer), an hour earlier in winter. P210d: 08, 14 and 20 UTC only in migration time.
export const config = { schedule: '0 4,8,11,14,18,20 * * *' };
