-- The USA maps are gone from the app; nothing reads the UFO feed. Stops the schedule only:
-- the ufo_sightings table and the ufo Edge Functions stay.
select cron.unschedule('m7-ufo');
