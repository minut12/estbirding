# Species push alerts are detected server-side in batch-driver (P196b)

**Status:** Done, 2026-12-09 (commit `e1bef96`, deployed v172).

## Decision
After every `elurikkus_recent` cron tick, `batch-driver` runs `runSpeciesAlerts`. It runs on the final hop (`!chained`) and on the `yield_full_sweep` skip, and it is wrapped by `speciesAlertsSafe`, so it can never change the job's response or its `ok` flag.
- **Candidates:** `elurikkus_cache` rows give `{species_name, t}` with Estonian names. `ebird_cache` rows give `{species_code, t}`, mapped through `supabase/functions/_shared/ebird-code-et.json` (code to Estonian name).
- **Unmapped eBird rows:** a null or unknown code is counted and logged (first 10), never guessed.
- **State:** `species_alert_commit(p_candidates, p_max_age_days)` (service_role only) keeps `species_alert_state`. It returns a species only when that species' date has **moved forward**, and only if the date is **at most 3 days old** in Europe/Tallinn time.
- **First run:** when `species_alert_state` is empty, the run seeds it (`p_max_age_days = -1`, no push, log `push="seed"`).
- **Anomaly cap:** more than **100** new species in one tick means no push (`[species-alert] anomaly cap`), but the state still advances. The old P91b 30-species burst guard is gone, because the date-forward rule already stops cache-rebuild bursts.
- **Push:** POST to `send-push-notifications` with `x-webhook-secret`, a 20 s timeout, and one `[species-alert] candidates=... unmapped=... new=... push=...` log line.

## Invariants
- **eBird is matched by code, never by English name.** `ebird_cache.species_code` is written by `ebird-bulk-refresh` from n8n's `obs.speciesCode`. English names don't match the app (Gray Heron, Western House-Martin, Great Gray Shrike), and `_shared/eoy-bird-names.json` gives the wrong Estonian names for some species. Don't use either.
- **`ebird-code-et.json` is generated:** `node scripts/gen-ebird-code-et.cjs` builds it from `SPECIES_EBIRD_CODES` (`public/maps/linnuliigid/index.html`) plus the `ebirdCode` pairs in `species-meta.json`. On a conflict, `SPECIES_EBIRD_CODES` wins (isashr1, rutshr2). `src/lib/ebirdCodeEt.test.ts` fails if they drift apart. Regenerate after editing either source and never hand-edit the file.
- **Don't add a detector back into `linnuliigid-snapshot`.** The old one ran only when a client opened the map, and because points_json persists per species, only the final batch (the alphabetical tail) could ever alert.

## Relates
[[2026-12-09-push-to-main-deploys-edge-functions]]
