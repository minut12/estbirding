# A push to main deploys Edge Functions: dependencies must be live first

**Status:** Binding, 2026-12-09 (observed again with P196b, commit `e1bef96`).

`.github/workflows/deploy-edge-functions.yml` runs `supabase functions deploy` (every function, `verify_jwt` from `config.toml`) on **every push to `main` that touches `supabase/functions/**` or `supabase/config.toml`**. A push that touches neither deploys nothing. No separate Lovable or CLI deploy step exists between the push and production.

**Rule:** any column, table, RPC, grant or secret that a changed function needs must be **live BEFORE the push to main**. Otherwise the new function code runs against the old database at once. Example: P196b's `ebird-bulk-refresh` writes `ebird_cache.species_code`, so `p196a2.sql` had to be applied first.

Still verify after the push: check the workflow run's conclusion, then confirm the deployed body by its `// redeploy-marker:` line.

Supersedes [[2026-07-09-git-push-does-not-deploy-edge-functions]].
