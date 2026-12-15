// Scheduled: at 00:00 Tallinn on 1 January, rebuild production so the build
// picks the new year's brand set (P203; public/brand/<year>/, vite/brandYearPlugin.ts).
// NEW_YEAR_BUILD_HOOK = Netlify build hook URL for the `release` branch
// (Netlify env, functions scope; never inlined). Unset = no-op.
import { withCronLog } from '../lib/ebird.js';

export default async (req) => {
  const { next_run } = await req.json().catch(() => ({}));
  const hook = process.env.NEW_YEAR_BUILD_HOOK;
  if (!hook) {
    console.log(JSON.stringify({ fn: 'new-year-rebuild', next_run, skipped: 'NEW_YEAR_BUILD_HOOK not set' }));
    return;
  }
  const result = await withCronLog('new-year-rebuild', async () => {
    const r = await fetch(hook + '?trigger_title=' + encodeURIComponent('P203 new year brand switch'), { method: 'POST' });
    return r.ok ? { ok: true, status: r.status } : { ok: false, stage: 'build-hook', status: r.status };
  });
  console.log(JSON.stringify({ fn: 'new-year-rebuild', next_run, ...result }));
};

export const config = { schedule: '0 22 31 12 *' }; // 22:00 UTC 31 Dec = 00:00 Tallinn (UTC+2) 1 Jan
