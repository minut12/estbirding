-- P222c: every 2 minutes, call the eBird checklist reader when there is something to read (P222a, P222b).
-- ebird_lists_tick() does nothing when nobody has the setting on, when nothing is due, or during a pause after a 429.
select cron.schedule('m7-ebird-lists', '*/2 * * * *', 'select public.ebird_lists_tick()');
