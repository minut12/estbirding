// redeploy-marker: P193b-2c 2026-12-05 - reset_year also clears month_cursor
// redeploy-marker: P193b-2b 2026-12-04 - cellyears: month paging for species-years over GBIF's 10k offset limit, 25 s fetch timeout
// redeploy-marker: P193b-2 2026-12-03 - mode "cellyears": paged GBIF history -> gbif_cell_years (runCellYears)
// P3 2026-09-05: country/year_from/rarity filter/density gate/country_code (ennustus P3)
// gbif-bulk-refresh
// GBIF occurrence ingest → public.gbif_occurrences (HISTORY backbone).
// EE pulls every species; foreign countries (FI/SE/LV/LT/RU) pull rare+ only.
// Additive: does not read or write any pre-existing table.
// Auth: X-Webhook-Secret must equal VAATLUSTE_WEBHOOK_SECRET (reused from other feeders).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  aggregateCellYears,
  buildCountUrl,
  buildYearPageUrl,
  buildOccurrenceUrl,
  type CountryCode,
  DENSITY_YEAR_FROM,
  isCountry,
  MAX_CELL_ROWS_DEFAULT,
  nextCursor,
  selectSpecies,
  yearTooBig,
  YEAR_FROM_MIN,
} from "./lib.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_SECRET = Deno.env.get("VAATLUSTE_WEBHOOK_SECRET");

const SPECIES_META_URL = `${SUPABASE_URL}/storage/v1/object/public/bird-avatars/meta/species_meta_v1.json`;
const GBIF = "https://api.gbif.org/v1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });

// GBIF eventDate can be year-only ("2016") or year-month ("2016-05"), which Postgres
// rejects as a date. GBIF also parses those into integer year/month/day fields — use
// them (robust), falling back to a strict eventDate check. Partial dates coerce to the
// first of the known period so the YEAR is preserved for the 10-yr HISTORY window.
// deno-lint-ignore no-explicit-any
function gbifDate(o: any): string | null {
  if (o.year) {
    const mm = String(o.month ?? 1).padStart(2, "0");
    const dd = String(o.day ?? 1).padStart(2, "0");
    return `${o.year}-${mm}-${dd}`;
  }
  if (o.eventDate) {
    const s = String(o.eventDate).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  if (!WEBHOOK_SECRET) return json({ error: "server_misconfigured", detail: "VAATLUSTE_WEBHOOK_SECRET not set" }, 500);
  if (req.headers.get("x-webhook-secret") !== WEBHOOK_SECRET) return json({ error: "unauthorized" }, 401);

  // deno-lint-ignore no-explicit-any
  const body: any = await req.json().catch(() => ({}));
  const mode = body?.mode === "refresh" ? "refresh" : "backfill";
  const offset = Number.isInteger(body?.offset) ? body.offset : 0;
  const batchSize = Number.isInteger(body?.batch_size) ? body.batch_size : 25;
  const pageCap = Number.isInteger(body?.page_cap) ? body.page_cap : 10;
  const maxCellRows = Number.isInteger(body?.max_cell_rows) && body.max_cell_rows > 0
    ? body.max_cell_rows
    : MAX_CELL_ROWS_DEFAULT;

  const nowY = new Date().getUTCFullYear();
  const country: CountryCode = isCountry(body?.country) ? body.country : "EE";
  const yearFromOverride = Number.isInteger(body?.year_from) &&
      body.year_from >= YEAR_FROM_MIN && body.year_from <= nowY
    ? (body.year_from as number)
    : null;
  const yearFrom = yearFromOverride ?? (mode === "refresh" ? nowY - 1 : nowY - 10);
  const yearTo = nowY;

  const sb = createClient(SUPABASE_URL, SERVICE_ROLE);
  if (body?.mode === "cellyears") return json(await runCellYears(sb, body));

  const metaResp = await fetch(SPECIES_META_URL + "?t=" + Date.now());
  if (!metaResp.ok) return json({ error: "species_meta_fetch_failed", status: metaResp.status }, 500);
  const meta = await metaResp.json();
  const items = meta?.items ?? {};
  const species = selectSpecies(items, country);

  const slice = species.slice(offset, offset + batchSize);
  let rowsUpserted = 0;
  // deno-lint-ignore no-explicit-any
  const errors: any[] = [];
  const truncatedSpecies: string[] = [];
  const skippedDense: Array<{ species_name: string; count: number }> = [];

  for (const sp of slice) {
    try {
      const key = await resolveTaxonKey(sb, sp);
      if (!key) { errors.push({ sp: sp.species_name, e: "no_taxon_key" }); continue; }

      // Density gate (foreign only). Always measured over DENSITY_YEAR_FROM..nowY,
      // never the request's yearFrom: a species skipped at backfill would otherwise
      // pass a one-year refresh count and accumulate rows anyway.
      if (country !== "EE") {
        const cr = await fetchWithBackoff(buildCountUrl(key, country, DENSITY_YEAR_FROM, nowY));
        const cj = await cr.json().catch(() => null) as { count?: unknown } | null;
        const cellCount = Number(cj?.count);
        if (!cr.ok || !Number.isFinite(cellCount)) {
          errors.push({ sp: sp.species_name, e: "density_count_failed" });
          continue;
        }
        if (cellCount > maxCellRows) {
          skippedDense.push({ species_name: sp.species_name, count: cellCount });
          continue;
        }
      }

      const { rows: occ, truncated } = await pullOccurrences(key, country, yearFrom, yearTo, pageCap);
      if (truncated) truncatedSpecies.push(sp.species_name);
      const rows = occ
        // deno-lint-ignore no-explicit-any
        .map((o: any) => ({
          species_name: sp.species_name,
          species_lat: sp.species_lat,
          gbif_key: o.key,
          observed_at: gbifDate(o),
          lat: o.decimalLatitude,
          lon: o.decimalLongitude,
          country_code: country,
        }))
        // deno-lint-ignore no-explicit-any
        .filter((r: any) => r.gbif_key != null && r.lat != null && r.lon != null);
      if (rows.length) {
        const { error } = await sb.from("gbif_occurrences")
          .upsert(rows, { onConflict: "gbif_key", ignoreDuplicates: true });
        if (error) errors.push({ sp: sp.species_name, e: error.message });
        else rowsUpserted += rows.length;
      }
    } catch (e) {
      errors.push({ sp: sp.species_name, e: String(e).slice(0, 200) });
    }
  }

  const nextOffset = offset + batchSize;
  return json({
    ok: true,
    mode,
    country,
    year_from: yearFrom,
    year_to: yearTo,
    max_cell_rows: maxCellRows,
    processed_species: slice.length,
    from_offset: offset,
    next_offset: nextOffset,
    total_species: species.length,
    done: nextOffset >= species.length,
    rows_upserted: rowsUpserted,
    truncated_species: truncatedSpecies,
    skipped_dense: skippedDense,
    error_count: errors.length,
    errors: errors.slice(0, 20),
  });
});

// deno-lint-ignore no-explicit-any
async function resolveTaxonKey(sb: any, sp: { species_name: string; species_lat: string }): Promise<number | null> {
  const { data } = await sb.from("gbif_taxon_keys").select("taxon_key")
    .eq("species_name", sp.species_name).maybeSingle();
  if (data?.taxon_key) return data.taxon_key; // cached (incl. manual overrides) — never re-match
  const r = await fetchWithBackoff(
    `${GBIF}/species/match?name=${encodeURIComponent(sp.species_lat)}&kingdom=Animalia`);
  const m = await r.json().catch(() => ({}));
  const key = m?.usageKey ?? null;
  if (key) {
    await sb.from("gbif_taxon_keys").upsert(
      {
        species_name: sp.species_name,
        species_lat: sp.species_lat,
        taxon_key: key,
        match_confidence: m?.matchType ?? null,
        matched_at: new Date().toISOString(),
      },
      { onConflict: "species_name" });
  }
  return key;
}

async function pullOccurrences(
  taxonKey: number,
  country: CountryCode,
  yFrom: number,
  yTo: number,
  pageCap: number,
) {
  // deno-lint-ignore no-explicit-any
  const out: any[] = [];
  let truncated = false;
  for (let page = 0; page < pageCap; page++) {
    const url = buildOccurrenceUrl(taxonKey, country, yFrom, yTo, page);
    const r = await fetchWithBackoff(url);
    if (!r.ok) break;
    const j = await r.json();
    for (const o of (j.results || [])) out.push(o);
    if (j.endOfRecords) break;
    // Exited by pageCap, not by endOfRecords -> more rows exist than we pulled.
    if (page === pageCap - 1) truncated = true;
  }
  return { rows: out, truncated };
}

// Retry GBIF on 429 / 5xx with exponential backoff.
async function fetchWithBackoff(url: string, timeoutMs = 0, tries = 4): Promise<Response> {
  let delay = 500;
  const opts = () => (timeoutMs > 0 ? { signal: AbortSignal.timeout(timeoutMs) } : {});
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, opts());
    if (r.status !== 429 && r.status < 500) return r;
    if (i === tries - 1) return r;
    await new Promise((res) => setTimeout(res, delay));
    delay *= 2;
  }
  return fetch(url, opts());
}

// ---------------------------------------------------------------------------
// P193b-2: mode "cellyears". Works through public.gbif_backfill_state (species x year), one GBIF
// page (300 records) at a time, ~1 request per second, until the time budget is used up. Each page
// is folded into 0.05 deg cell x month year masks and ORed into public.gbif_cell_years.
// Body: { mode: "cellyears", budget_ms?: 10000..140000, delay_ms?: 250..5000, reset_year?: number }
// reset_year (monthly refresh): every row of that year starts again from offset 0.
type StateRow = { species_name: string; taxon_key: number; year: number; next_offset: number; rows_seen: number; total: number | null; month_cursor: number | null };
type CellYearsResult = {
  ok: boolean; mode: "cellyears"; pages: number; records: number; cells_merged: number;
  items_done: number; pending_left: number | null; stopped: string; reset_rows?: number;
  last?: { species_name: string; year: number; next_offset: number; total: number | null } | null;
};
// deno-lint-ignore no-explicit-any
async function runCellYears(sb: any, body: Record<string, unknown>): Promise<CellYearsResult> {
  const clamp = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const budget = clamp(body.budget_ms, 10000, 140000, 100000);
  const delay = clamp(body.delay_ms, 250, 5000, 1000);
  const t0 = Date.now();
  const res: CellYearsResult = { ok: true, mode: "cellyears", pages: 0, records: 0, cells_merged: 0, items_done: 0, pending_left: null, stopped: "budget", last: null };

  const resetYear = Number(body.reset_year);
  if (Number.isInteger(resetYear) && resetYear >= 2016) {
    const { data, error } = await sb.from("gbif_backfill_state")
      .update({ next_offset: 0, month_cursor: null, rows_seen: 0, total: null, done: false, last_error: null, updated_at: new Date().toISOString() })
      .eq("year", resetYear).select("species_name");
    if (error) return { ...res, ok: false, stopped: "reset_failed: " + error.message };
    res.reset_rows = (data || []).length;
  }

  let cur: StateRow | null = null;
  while (Date.now() - t0 < budget - 8000) {
    if (!cur) {
      const { data, error } = await sb.from("gbif_backfill_state")
        .select("species_name,taxon_key,year,next_offset,rows_seen,total,month_cursor")
        .eq("done", false).order("species_name").order("year").limit(1).maybeSingle();
      if (error) { res.ok = false; res.stopped = "state_read_failed: " + error.message; break; }
      if (!data) { res.stopped = "nothing_pending"; break; }
      cur = data as StateRow;
      // A year already known to be too big (e.g. stuck at offset 10,200) goes straight to month mode.
      if (cur.month_cursor == null && cur.total != null && yearTooBig(cur.total)) {
        cur = { ...cur, month_cursor: 1, next_offset: 0 };
        await sb.from("gbif_backfill_state").update({ month_cursor: 1, next_offset: 0, last_error: "month_mode", updated_at: new Date().toISOString() })
          .eq("species_name", cur.species_name).eq("year", cur.year);
      }
    }
    let r: Response;
    try {
      r = await fetchWithBackoff(buildYearPageUrl(cur.taxon_key, cur.year, cur.next_offset, cur.month_cursor), 25000);
    } catch (e) {
      await sb.from("gbif_backfill_state").update({ last_error: "fetch " + String(e).slice(0, 80), updated_at: new Date().toISOString() })
        .eq("species_name", cur.species_name).eq("year", cur.year);
      res.stopped = "gbif_fetch_error";
      break;
    }
    if (!r.ok) {
      await sb.from("gbif_backfill_state").update({ last_error: "http " + r.status, updated_at: new Date().toISOString() })
        .eq("species_name", cur.species_name).eq("year", cur.year);
      res.stopped = "gbif_http_" + r.status;
      break;
    }
    const j = await r.json() as { results?: unknown[]; count?: number; endOfRecords?: boolean };
    const results = (j.results || []) as Parameters<typeof aggregateCellYears>[1];
    const cells = aggregateCellYears(cur.species_name, results);
    if (cells.length) {
      const { data: merged, error: mErr } = await sb.rpc("gbif_cell_years_merge", { p: cells });
      if (mErr) { res.ok = false; res.stopped = "merge_failed: " + mErr.message; break; }
      res.cells_merged += Number(merged) || 0;
    }
    const count = Number(j.count) || 0;
    const st = nextCursor(cur, results.length, count, !!j.endOfRecords);
    // total keeps the whole year's count (year mode) so a stuck big year can be recognised later.
    const total: number = cur.month_cursor == null ? count : (cur.total ?? count);
    const upd: { next_offset: number; month_cursor: number | null; rows_seen: number; total: number; done: boolean; last_error: string | null; updated_at: string } = {
      next_offset: st.next_offset, month_cursor: st.month_cursor, rows_seen: cur.rows_seen + results.length, total, done: st.done,
      last_error: st.note, updated_at: new Date().toISOString(),
    };
    const { error: uErr } = await sb.from("gbif_backfill_state").update(upd)
      .eq("species_name", cur.species_name).eq("year", cur.year);
    if (uErr) { res.ok = false; res.stopped = "state_write_failed: " + uErr.message; break; }
    res.pages++;
    res.records += results.length;
    res.last = { species_name: cur.species_name, year: cur.year, next_offset: st.next_offset, total };
    if (st.done) { res.items_done++; cur = null; } else { cur = { ...cur, next_offset: st.next_offset, month_cursor: st.month_cursor, rows_seen: upd.rows_seen, total }; }
    await new Promise((ok) => setTimeout(ok, delay));
  }
  const { count } = await sb.from("gbif_backfill_state").select("species_name", { count: "exact", head: true }).eq("done", false);
  res.pending_left = typeof count === "number" ? count : null;
  return res;
}
