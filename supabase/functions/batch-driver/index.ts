// redeploy-marker: P209c 2026-12-30 (rarity alerts read the saved eBird originals of protected species)
// redeploy-marker: P226e 2026-12-27 (removes picture files of bug reports that nobody uses any more)
// redeploy-marker: P219 2026-12-24 (a push opens the page of the find, closed chats are deleted)
// redeploy-marker: P210b 2026-12-24 (rarity alert groups run first, bells skip what they cover)
// redeploy-marker: P210a 2026-12-24 (bell alerts for species outside the fixed lists)
// redeploy-marker: P204d 2026-12-16
// P3b 2026-09-05: 429 retry (Retry-After) + MIN_CALL_INTERVAL_MS (ennustus P3b)
// P3 2026-09-05: per-country gbif_* jobs, JobState mode/year_from passthrough (ennustus P3)
// batch-driver
// M7.2: drives the paged batch Edge Functions that used to be n8n
// schedulers. pg_cron -> pg_net -> public.m7_call_ef -> here -> target EF.
//
//   job 'ennustus'  -> compute-ennustus       (x-webhook-secret)
//   job 'elurikkus' -> elurikkus-bulk-refresh (x-refresh-secret)
//   job 'gbif'      -> gbif-bulk-refresh      (x-webhook-secret, country EE)
//   job 'gbif_fi'   -> gbif-bulk-refresh      (x-webhook-secret, country FI)
//   job 'gbif_se' | 'gbif_lv' | 'gbif_lt' | 'gbif_ru'  -- likewise, rare+ only
//
// Auth on this function: X-Webhook-Secret must equal VAATLUSTE_WEBHOOK_SECRET.
//
// Wall clock: the edge gateway 504s at 150 s, so after BUDGET_MS the
// driver self-chains -- it POSTs public.m7_call_ef over PostgREST with the
// service-role key, which enqueues a fresh invocation carrying (run_id, hop+1,
// state). The chain POST is awaited: an un-awaited fetch dies with the isolate.
//
// Call caps live in state.calls_total and therefore span hops; cron_runs.calls
// counts only the calls made by THIS hop.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { type JobState, normalizeState } from "./state.ts";
import EBIRD_CODE_ET from "../_shared/ebird-code-et.json" with { type: "json" };
import EOU_NAMES from "../_shared/eoy-bird-names.json" with { type: "json" };
import { firstOfYearMessage, pickFirstOfYear } from "../_shared/birdOfYear.ts";
import { type BirdNameEntry, type EbirdUnmapped, ebirdNameCandidates, unlistedCandidates } from "../_shared/unlistedAlerts.ts";
import { coveredGroups, type DueRow, dueItems, type EbirdCacheRow, extraInput, speciesInput } from "../_shared/rarityGroups.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";

// Supabase edge gateway 504s at 150 s and the isolate dies soon after --
// 90 + 55 < 150; hops chain via pg_net well before that.
const BUDGET_MS = 90_000;
const CALL_TIMEOUT_MS = 55_000;
const RETRY_DELAY_MS = 3_000; // n8n used waitBetweenTries 3000-5000

// Edge gateway rate-limits chained EF invocations (~30/min per trace) and
// answers 429 "Rate limit exceeded ... Retry after Nms". Honour it, and pace
// calls so a fast target cannot trip it in the first place.
const MIN_CALL_INTERVAL_MS = 2_500; // <= 24 calls/min
const MAX_429_RETRIES = 3;
const MAX_429_WAIT_MS = 30_000;

function retryAfterMs(res: Response, bodyText: string): number {
  const hdr = res.headers.get("retry-after");
  const hdrSec = hdr ? Number(hdr) : NaN;
  if (Number.isFinite(hdrSec) && hdrSec > 0) return hdrSec * 1000;
  const m = /Retry after (\d+)ms/i.exec(bodyText);
  if (m) return Number(m[1]);
  return RETRY_DELAY_MS;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A 4xx from a target, or a non-JSON body, is not worth retrying.
class FatalCallError extends Error {}

// ---------------------------------------------------------------------------
// Job table
// ---------------------------------------------------------------------------

type ForeignGbifJob = "gbif_fi" | "gbif_se" | "gbif_lv" | "gbif_lt" | "gbif_ru";
type JobName = "ennustus" | "elurikkus" | "elurikkus_recent" | "gbif" | ForeignGbifJob;
type GbifCountry = "FI" | "SE" | "LV" | "LT" | "RU";

// JobState + normalizeState now live in ./state.ts (imported above).

interface StepResult {
  state: JobState;
  stop: boolean;
  reason: string | null;
}

interface JobConfig {
  target: string;
  secretHeader: string;
  secretEnv: string;
  maxCalls: number;
  body: (s: JobState) => Record<string, unknown>;
  step: (s: JobState, resp: Record<string, unknown>) => StepResult;
}

// Shared by the EE `gbif` job and every per-country gbif_* job. Declared before
// gbifForeignJob and JOBS -- all three evaluate at module init, so a reference
// before initialisation here would TDZ-500 every job, EE included.
const JOBS_GBIF_STEP: JobConfig["step"] = (s, resp) => {
  const nextOffset = Number(resp.next_offset);
  const total = Number(resp.total_species ?? 0);
  const state: JobState = {
    ...s,
    offset: Number.isFinite(nextOffset) ? nextOffset : s.offset,
    total_species: Number.isFinite(total) && total > 0
      ? total
      : s.total_species,
    last: {
      processed_species: Number(resp.processed_species ?? 0),
      rows_upserted: Number(resp.rows_upserted ?? 0),
      error_count: Number(resp.error_count ?? 0),
      truncated: Number((resp.truncated_species as unknown[] | undefined)?.length ?? 0),
      skipped_dense: Number((resp.skipped_dense as unknown[] | undefined)?.length ?? 0),
    },
  };
  return resp.done === true
    ? { state, stop: true, reason: "done" }
    : { state, stop: false, reason: null };
};

// Foreign pulls are rare+ only (193 of 449 species) and the EF's density gate
// skips any species x country cell over max_cell_rows, so page_cap 10 (= 3000
// rows) is never the binding constraint. batch_size 3 keeps a call inside
// CALL_TIMEOUT_MS given the extra count request per species.
const FOREIGN_BATCH = 3;
const FOREIGN_PAGE_CAP = 10;

const gbifForeignJob = (country: GbifCountry): JobConfig => ({
  target: "gbif-bulk-refresh",
  secretHeader: "x-webhook-secret",
  secretEnv: "VAATLUSTE_WEBHOOK_SECRET",
  maxCalls: 120,
  body: (s) => ({
    mode: s.mode ?? "refresh",
    ...(s.year_from !== undefined ? { year_from: s.year_from } : {}),
    country,
    offset: s.offset,
    batch_size: FOREIGN_BATCH,
    page_cap: FOREIGN_PAGE_CAP,
  }),
  step: JOBS_GBIF_STEP,
});

const JOBS: Record<JobName, JobConfig> = {
  // compute-ennustus returns a real boolean `done` (slice.length < limit) plus
  // `next_offset`. n8n fired 120 fixed offsets x limit 5; we walk next_offset
  // until done, capped at 130 calls.
  ennustus: {
    target: "compute-ennustus",
    secretHeader: "x-webhook-secret",
    secretEnv: "VAATLUSTE_WEBHOOK_SECRET",
    maxCalls: 130,
    body: (s) => ({ offset: s.offset, limit: 5 }),
    step: (s, resp) => {
      const nextOffset = Number(resp.next_offset);
      const state: JobState = {
        ...s,
        offset: Number.isFinite(nextOffset) ? nextOffset : s.offset,
        last: {
          processed: Number(resp.processed ?? 0),
          exits: resp.exits ?? null,
        },
      };
      return resp.done === true
        ? { state, stop: true, reason: "done" }
        : { state, stop: false, reason: null };
    },
  },

  // elurikkus-bulk-refresh's FORWARD path (no `mode` in the body) returns
  // `done` as an INTEGER -- the number of species attempted -- not a boolean.
  // Port of the n8n `Next cursor` node, guard included.
  elurikkus: {
    target: "elurikkus-bulk-refresh",
    secretHeader: "x-refresh-secret",
    secretEnv: "ELURIKKUS_REFRESH_SECRET",
    // P88b/P88e: limit 10 (x ~3.4 s = ~35 s < CALL_TIMEOUT_MS); stalest-first. P88e: 30 s chunk budget gives ~8.5 species/call, 445/8.5 = 53 calls -> maxCalls 70.
    maxCalls: 70,
    body: (s) => ({ offset: s.offset, limit: 10, stalest: true }),
    step: (s, resp) => {
      const attempted = Number(resp.done ?? 0);
      const updated = Number(resp.updated ?? 0);
      const total = Number(resp.total_species ?? 0);
      // P88b: target stopped early because elurikkus.ee rate-limited it. End the run cleanly
      // (next cron run resumes stalest-first) before the no_progress guard fires.
      if (resp.rate_limited === true) {
        return {
          state: {
            ...s,
            offset: s.offset + attempted,
            total_species: Number.isFinite(total) && total > 0 ? total : s.total_species,
          },
          stop: true,
          reason: "rate_limited",
        };
      }

      // Fail loud: a chunk that attempted species but upserted nothing is a
      // broken chunk, not an empty one. Silently walking past it is how the
      // backfill footgun works.
      if (attempted > 0 && updated === 0) {
        throw new Error(
          "elurikkus_no_progress: chunk at offset " + s.offset +
            " attempted " + attempted +
            " species and upserted 0 cache rows. errors=" +
            JSON.stringify(resp.error_details ?? resp.errors ?? null),
        );
      }

      const offset = s.offset + attempted;
      const state: JobState = {
        ...s,
        offset,
        total_species: Number.isFinite(total) && total > 0
          ? total
          : s.total_species,
        last: {
          attempted,
          updated,
          errors: Number(resp.errors ?? 0),
          observations_inserted: Number(resp.observations_inserted ?? 0),
          observations_updated: Number(resp.observations_updated ?? 0),
        },
      };

      if (attempted === 0) return { state, stop: true, reason: "empty_chunk" };
      if (!(total > 0)) return { state, stop: true, reason: "no_total_species" };
      return offset < total
        ? { state, stop: false, reason: null }
        : { state, stop: true, reason: "complete" };
    },
  },

  // P89b: recent-feed job. Each call re-reads the Elurikkus recent feed and refreshes up to 10 species
  // whose newest record is newer than the cache; stops when none are left (up_to_date).
  elurikkus_recent: {
    target: "elurikkus-bulk-refresh",
    secretHeader: "x-refresh-secret",
    secretEnv: "ELURIKKUS_REFRESH_SECRET",
    maxCalls: 6,
    body: (_s) => ({ mode: "recent", limit: 10 }),
    step: (s, resp) => {
      const attempted = Number(resp.done ?? 0);
      const updated = Number(resp.updated ?? 0);
      const state: JobState = {
        ...s,
        offset: s.offset + attempted,
        last: { attempted, updated, errors: Number(resp.errors ?? 0), recent: resp.recent ?? null },
      };
      if (resp.rate_limited === true) return { state, stop: true, reason: "rate_limited" };
      if (attempted === 0) return { state, stop: true, reason: "up_to_date" };
      if (updated === 0) return { state, stop: true, reason: "no_progress" };
      return { state, stop: false, reason: null };
    },
  },
  // gbif-bulk-refresh returns boolean `done` (next_offset >= species.length)
  // and `total_species`, so the species count never needs hardcoding -- the
  // list comes from a remote species_meta_v1.json and changes over time.
  gbif: {
    target: "gbif-bulk-refresh",
    secretHeader: "x-webhook-secret",
    secretEnv: "VAATLUSTE_WEBHOOK_SECRET",
    maxCalls: 120,
    body: (s) => ({
      mode: "refresh",
      offset: s.offset,
      batch_size: 5,
      page_cap: 10,
    }),
    step: JOBS_GBIF_STEP,
  },

  // Same target, one job per foreign country. rare+ species only; the EF
  // applies the rarity filter and the density gate from the `country` field.
  gbif_fi: gbifForeignJob("FI"),
  gbif_se: gbifForeignJob("SE"),
  gbif_lv: gbifForeignJob("LV"),
  gbif_lt: gbifForeignJob("LT"),
  gbif_ru: gbifForeignJob("RU"),
};

function isJobName(v: unknown): v is JobName {
  return typeof v === "string" &&
    Object.prototype.hasOwnProperty.call(JOBS, v);
}

function emptyState(): JobState {
  return { offset: 0, calls_total: 0, total_species: null };
}

// ---------------------------------------------------------------------------
// Target call: CALL_TIMEOUT_MS, one retry on network error / 5xx
// ---------------------------------------------------------------------------

async function callTarget(
  cfg: JobConfig,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const secret = Deno.env.get(cfg.secretEnv);
  if (!secret) throw new FatalCallError("missing_env:" + cfg.secretEnv);
  const url = SUPABASE_URL + "/functions/v1/" + cfg.target;

  let lastErr = "";
  let retries429 = 0;
  for (let attempt = 0; attempt < 2 + MAX_429_RETRIES; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CALL_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [cfg.secretHeader]: secret,
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await res.text();
      if (res.status === 429) {
        retries429++;
        const detail = cfg.target + " HTTP 429: " + text.slice(0, 300);
        if (retries429 > MAX_429_RETRIES) throw new Error(detail);
        lastErr = detail;
        const wait = Math.min(retryAfterMs(res, text) + 500, MAX_429_WAIT_MS);
        clearTimeout(timer);
        await delay(wait);
        continue;
      }
      if (res.ok) {
        try {
          return JSON.parse(text) as Record<string, unknown>;
        } catch {
          throw new FatalCallError(
            cfg.target + " non_json_response: " + text.slice(0, 300),
          );
        }
      }
      const detail = cfg.target + " HTTP " + res.status + ": " +
        text.slice(0, 300);
      if (res.status < 500) throw new FatalCallError(detail);
      lastErr = detail; // 5xx -> retryable
    } catch (e) {
      if (e instanceof FatalCallError) throw e;
      lastErr = e instanceof Error ? e.message : String(e);
    } finally {
      clearTimeout(timer);
    }
    if (attempt === 0) await delay(RETRY_DELAY_MS);
  }
  throw new Error(lastErr || cfg.target + " call_failed");
}

// ---------------------------------------------------------------------------
// Self-chain via PostgREST -> public.m7_call_ef (awaited)
// ---------------------------------------------------------------------------

async function chain(
  job: JobName,
  runId: string,
  hop: number,
  state: JobState,
): Promise<void> {
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRole) throw new Error("missing_env:SUPABASE_SERVICE_ROLE_KEY");

  const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/m7_call_ef", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: serviceRole,
      authorization: "Bearer " + serviceRole,
    },
    body: JSON.stringify({
      fn: "batch-driver",
      body: { job, run_id: runId, hop: hop + 1, state },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      "chain_failed HTTP " + res.status + ": " + text.slice(0, 300),
    );
  }
}

// ---------------------------------------------------------------------------
// cron_runs logging (best effort -- a logging failure must not fail the job)
// ---------------------------------------------------------------------------

function adminClient() {
  return createClient(
    SUPABASE_URL,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
}

// Inferred from the call, NOT ReturnType<typeof createClient>: instantiating
// that generic by its constraints resolves every table name to `never`.
type Admin = ReturnType<typeof adminClient>;

async function openRun(
  sb: Admin,
  job: JobName,
  runId: string,
  hop: number,
  state: JobState,
): Promise<number | null> {
  const { data, error } = await sb
    .from("cron_runs")
    .insert({ job, run_id: runId, hop, state })
    .select("id")
    .single();
  if (error) {
    console.error("[cron_runs open]", error.message);
    return null;
  }
  return (data as { id: number }).id;
}

// Heartbeat after every target call, so a hop that is later killed by the
// gateway still leaves behind how far it actually got. Never throws: a
// logging failure must not abort a batch that is otherwise making progress.
async function touchRun(
  sb: Admin,
  id: number | null,
  calls: number,
  state: Record<string, unknown>,
): Promise<void> {
  if (id === null) return;
  try {
    const { error } = await sb
      .from("cron_runs")
      .update({ calls, state })
      .eq("id", id);
    if (error) console.error("[cron_runs touch]", error.message);
  } catch (e) {
    console.error(
      "[cron_runs touch]",
      e instanceof Error ? e.message : String(e),
    );
  }
}

async function closeRun(
  sb: Admin,
  id: number | null,
  patch: {
    calls: number;
    ok: boolean;
    state: Record<string, unknown>;
    error: string | null;
  },
): Promise<void> {
  if (id === null) return;
  const { error } = await sb
    .from("cron_runs")
    .update({ finished_at: new Date().toISOString(), ...patch })
    .eq("id", id);
  if (error) console.error("[cron_runs close]", error.message);
}

// ---------------------------------------------------------------------------

// P147: true while an `elurikkus` full sweep is mid-run - its newest hop row is still open
// (started in the last 4 min) or just closed as chained (the next hop is being enqueued).
// Any read error -> false, so the recent job runs as before.
async function fullSweepRunning(sb: Admin): Promise<boolean> {
  try {
    const { data, error } = await sb
      .from("cron_runs")
      .select("started_at, finished_at, state")
      .eq("job", "elurikkus")
      .order("started_at", { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) return false;
    const row = data[0] as { started_at: string; finished_at: string | null; state: Record<string, unknown> | null };
    const now = Date.now();
    if (row.finished_at === null) return now - Date.parse(row.started_at) < 4 * 60_000;
    return row.state?.chained === true && now - Date.parse(row.finished_at) < 90_000;
  } catch (e) {
    console.error("[p147 sweep check]", e instanceof Error ? e.message : String(e));
    return false;
  }
}

// ---------------------------------------------------------------------------
// P196b: species push alerts, server-side after each elurikkus_recent tick.
// Candidates come from elurikkus_cache (Estonian names) and ebird_cache (eBird
// codes mapped via _shared/ebird-code-et.json; unmapped codes go to unlistedAlertsSafe).
// species_alert_commit returns the species that are new since the last check.
// ---------------------------------------------------------------------------

const codeEt: Record<string, string> = EBIRD_CODE_ET;
const ALERT_MAX_AGE_DAYS = 3;
const ALERT_PUSH_CAP = 100;
const ALERT_READ_LIMIT = 1000;

type AlertCandidate = { species_name: string; t: string; src: "elurikkus" | "ebird" };
type AlertCandidates = { candidates: AlertCandidate[]; unmapped: EbirdUnmapped[]; ebird: EbirdCacheRow[] };

function warnIfCapped(rows: unknown[], table: string): void {
  if (rows.length === ALERT_READ_LIMIT) {
    console.log(`[species-alert] WARN read hit ${ALERT_READ_LIMIT} rows: ${table}`);
  }
}

async function buildAlertCandidates(sb: Admin): Promise<AlertCandidates> {
  const elu = await sb.from("elurikkus_cache").select("species_name, t")
    .not("t", "is", null).order("species_name");
  if (elu.error) throw new Error(`elurikkus_cache: ${elu.error.message}`);
  const eluRows = (elu.data ?? []) as { species_name: string; t: string }[];
  warnIfCapped(eluRows, "elurikkus_cache");
  const candidates: AlertCandidate[] = eluRows.map((r) => ({ species_name: r.species_name, t: r.t, src: "elurikkus" }));

  const eb = await sb.from("ebird_cache").select("species_code, species_name, t, sub_id, location_name, lat, lon")
    .not("t", "is", null).order("species_name");
  if (eb.error) throw new Error(`ebird_cache: ${eb.error.message}`);
  // P209c: the table shows protected species by area; the rarity alerts need the saved record id and county.
  const exact = await sb.from("protected_exact").select("key, data").eq("src", "ebird_cache");
  if (exact.error) throw new Error(`protected_exact: ${exact.error.message}`);
  const saved = new Map(((exact.data ?? []) as { key: string; data: EbirdCacheRow }[]).map((r) => [r.key, r.data]));
  const ebRows = ((eb.data ?? []) as EbirdCacheRow[]).map((r) => {
    const s = saved.get(r.species_name);
    return s && s.t === r.t ? { ...r, sub_id: s.sub_id, location_name: s.location_name, lat: s.lat, lon: s.lon } : r;
  });
  warnIfCapped(ebRows, "ebird_cache");
  const unmapped: EbirdUnmapped[] = [];
  for (const r of ebRows) {
    const code = r.species_code;
    if (code === null || !Object.hasOwn(codeEt, code)) {
      unmapped.push(r);
      continue;
    }
    candidates.push({ species_name: codeEt[code], t: r.t, src: "ebird" });
  }
  return { candidates, unmapped, ebird: ebRows };
}

type Covered = Record<string, string[]>;

/** One bell push request; devices whose group covers a species are skipped by the sender. */
const postSpeciesPush = (names: string[], covered: Covered): Promise<string> => {
  const own = Object.fromEntries(names.filter((n) => Object.hasOwn(covered, n)).map((n) => [n, covered[n]]));
  return postPush({ species: names, covered: own });
};

async function postPush(payload: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-push-notifications`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": Deno.env.get("VAATLUSTE_WEBHOOK_SECRET") ?? "",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return JSON.stringify({ status: res.status, body });
}

// ---------------------------------------------------------------------------
// P210b: rarity alert groups. Runs before the bells. rarity_alert_commit decides what is due (new record,
// 2 per day and county, 6 h apart) and marks it as sent, so a push is never repeated. Returns the species
// the groups cover, or {} when anything failed: then every bell goes out as before.
// ---------------------------------------------------------------------------

async function loadMetaJson(sb: Admin, path: string): Promise<unknown> {
  const { data, error } = await sb.storage.from("bird-avatars").download(path);
  if (error || !data) throw new Error(`${path}: ${error?.message ?? "empty"}`);
  return JSON.parse(await data.text());
}

const GROUP_STEP_TIMEOUT_MS = 15_000;

/** A hanging read must not hold up the bells. */
const withTimeout = <T>(p: PromiseLike<T>): Promise<T> => {
  let id: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<never>((_, reject) => {
      id = setTimeout(() => reject(new Error("timeout")), GROUP_STEP_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(id));
};

async function rarityGroupsSafe(sb: Admin, ebird: EbirdCacheRow[], unlistedRecords: unknown): Promise<Covered> {
  try {
    const names = EOU_NAMES as BirdNameEntry[];
    const [meta, custom, prot] = await withTimeout(Promise.all([
      loadMetaJson(sb, "meta/species_meta_v1.json"),
      loadMetaJson(sb, "meta/custom_species_v1.json"),
      sb.from("protected_species").select("name_et"),
    ]));
    if (prot.error || !prot.data?.length) throw new Error(`protected_species: ${prot.error?.message ?? "empty"}`);
    const species = speciesInput(meta, custom, names);
    if (!species) throw new Error("levels file is missing levels, groups skipped");
    const extra = extraInput(ebird, unlistedRecords, codeEt, names);
    // P219: the list starts with the finds of the last 60 days. Does nothing once older finds exist, and never sends a push.
    try {
      const fill = await withTimeout(sb.rpc("rarity_finds_backfill", { p_species: species }));
      if (fill.error) throw new Error(fill.error.message);
      if (fill.data) console.log(`[rarity-finds] backfill=${fill.data}`);
    } catch (e) {
      console.warn("[rarity-finds] backfill failed:", e instanceof Error ? e.message : String(e));
    }
    const rpc = await withTimeout(sb.rpc("rarity_alert_commit", { p_species: species, p_extra: extra }));
    if (rpc.error) throw new Error(`rarity_alert_commit: ${rpc.error.message}`);
    const due = (rpc.data ?? []) as DueRow[];
    let push = '"none"';
    let sent = true;
    if (due.length > 0) {
      const hidden = new Set((prot.data as { name_et: string }[]).map((r) => r.name_et.trim().normalize("NFC").toLowerCase()));
      try {
        push = await postPush({ items: dueItems(due, hidden) });
        sent = push.startsWith('{"status":200,');
      } catch (e) {
        // The sender may still be working: count it as sent, a lost push is better than two.
        if (!(e instanceof DOMException && e.name === "TimeoutError")) throw e;
        push = '"timeout"';
      }
    }
    // Names and counties only: no place in the log.
    console.log(
      `[rarity-groups] species=${species.length} extra=${extra.length} due=${due.length} ` +
        `${due.map((d) => `${d.species_name}/${d.county ?? "-"}`).join(", ")} push=${push}`,
    );
    return sent ? coveredGroups(species, due) : {};
  } catch (e) {
    console.warn("[rarity-groups] failed, bells go on:", e instanceof Error ? e.message : String(e));
    return {};
  }
}

/** P219: deletes the messages of closed chats and the photo files nobody uses any more. */
async function findCleanupSafe(sb: Admin): Promise<void> {
  try {
    const rpc = await withTimeout(sb.rpc("find_cleanup"));
    if (rpc.error) throw new Error(rpc.error.message);
    const files = (rpc.data ?? []) as string[];
    if (files.length === 0) return;
    const del = await withTimeout(sb.storage.from("find-photos").remove(files));
    if (del.error) throw new Error(del.error.message);
    console.log(`[rarity-finds] photos removed=${del.data?.length ?? 0} of ${files.length}`);
  } catch (e) {
    console.warn("[rarity-finds] cleanup failed:", e instanceof Error ? e.message : String(e));
  }
}

/** P226e: deletes the picture files of bug reports that were never sent or are deleted. */
async function boardCleanupSafe(sb: Admin): Promise<void> {
  try {
    const rpc = await withTimeout(sb.rpc("board_cleanup"));
    if (rpc.error) throw new Error(rpc.error.message);
    const files = (rpc.data ?? []) as string[];
    if (files.length === 0) return;
    const del = await withTimeout(sb.storage.from("board-photos").remove(files));
    if (del.error) throw new Error(del.error.message);
    console.log(`[board] photos removed=${del.data?.length ?? 0} of ${files.length}`);
  } catch (e) {
    console.warn("[board] cleanup failed:", e instanceof Error ? e.message : String(e));
  }
}

async function runSpeciesAlerts(sb: Admin, unlisted: unknown, unlistedRecords: unknown): Promise<void> {
  const { count, error } = await sb.from("species_alert_state")
    .select("species_key", { count: "exact", head: true });
  if (error) throw new Error(`species_alert_state: ${error.message}`);
  const seed = count === 0;

  const { candidates, unmapped, ebird } = await buildAlertCandidates(sb);
  const covered = await rarityGroupsSafe(sb, ebird, unlistedRecords);   // P210b
  const rpc = await sb.rpc("species_alert_commit", {
    p_candidates: candidates,
    p_max_age_days: seed ? -1 : ALERT_MAX_AGE_DAYS,
  });
  if (rpc.error) throw new Error(`species_alert_commit: ${rpc.error.message}`);
  const rows = (rpc.data ?? []) as { species_name: string; obs_date: string; src: string }[];
  const names = rows.map((r) => r.species_name);

  let push: string;
  if (seed) push = '"seed"';
  else if (names.length === 0) push = '"none"';
  else if (names.length > ALERT_PUSH_CAP) {
    console.log(`[species-alert] anomaly cap: ${names.length} new, push skipped`);
    push = '"skipped"';
  } else push = await postSpeciesPush(names, covered);

  console.log(
    `[species-alert] candidates=${candidates.length} unmapped=${unmapped.length} new=${names.length} names=${names.join(", ")} push=${push}`,
  );
  if (!seed) {
    await birdOfYearFirstSafe(sb, candidates);   // P204d
    await unlistedAlertsSafe(sb, unlisted, unmapped, covered);   // P210a
  }
}

// ---------------------------------------------------------------------------
// P210a: the same bell alert for species outside the fixed lists (added by hand
// in the app, or new to Estonia). Own commit and own cap, after the normal run,
// so nothing here can cost a normal bell its push. Never a broadcast: only
// devices with that exact name on get it.
// ---------------------------------------------------------------------------

async function unlistedAlertsSafe(sb: Admin, unlisted: unknown, ebUnmapped: EbirdUnmapped[], covered: Covered): Promise<void> {
  try {
    const names = EOU_NAMES as BirdNameEntry[];
    const eb = ebirdNameCandidates(ebUnmapped, names);
    const candidates = [...unlistedCandidates(unlisted, names), ...eb.candidates];
    if (eb.unmapped.length > 0) {
      console.log("[species-alert] unmapped ebird codes (first 10): " + eb.unmapped.slice(0, 10).join(", "));
    }
    if (candidates.length === 0) return;
    const rpc = await sb.rpc("species_alert_commit", { p_candidates: candidates, p_max_age_days: ALERT_MAX_AGE_DAYS });
    if (rpc.error) throw new Error(`species_alert_commit: ${rpc.error.message}`);
    const fresh = ((rpc.data ?? []) as { species_name: string }[]).map((r) => r.species_name);
    let push = '"none"';
    if (fresh.length > ALERT_PUSH_CAP) push = '"skipped"';
    else if (fresh.length > 0) push = await postSpeciesPush(fresh, covered);
    console.log(`[species-alert] unlisted candidates=${candidates.length} new=${fresh.length} names=${fresh.join(", ")} push=${push}`);
  } catch (e) {
    console.warn("[species-alert] unlisted failed:", e instanceof Error ? e.message : String(e));
  }
}

// ---------------------------------------------------------------------------
// P204d: one push to every subscriber when the bird of the year (a migrant) is
// first seen in the current Tallinn year. bird_of_year_alerts (year primary key)
// makes it once per year: only the run whose insert wins sends the broadcast.
// ---------------------------------------------------------------------------

async function birdOfYearFirstSafe(sb: Admin, candidates: AlertCandidate[]): Promise<void> {
  try {
    const pick = pickFirstOfYear(candidates, new Date(), ALERT_MAX_AGE_DAYS);
    if (!pick) return;
    const ins = await sb.from("bird_of_year_alerts")
      .upsert({ year: pick.year, species_name: pick.species_name, obs_date: pick.obs_date }, { onConflict: "year", ignoreDuplicates: true })
      .select("year");
    if (ins.error) throw new Error(`bird_of_year_alerts: ${ins.error.message}`);
    if (!ins.data || ins.data.length === 0) return; // already sent this year
    const msg = firstOfYearMessage(pick);
    const res = await fetch(`${SUPABASE_URL}/functions/v1/send-push-notifications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": Deno.env.get("VAATLUSTE_WEBHOOK_SECRET") ?? "",
      },
      body: JSON.stringify({
        species: [pick.species_name],
        broadcast: true,
        notification_title: msg.title,
        notification_body: msg.body,
        notification_url: "/",
        notification_tag: msg.tag,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const result = `${res.status} ${(await res.text()).slice(0, 400)}`;
    await sb.from("bird_of_year_alerts").update({ push_result: result }).eq("year", pick.year);
    console.log(`[aasta-lind] first ${pick.species_name} ${pick.obs_date} push=${result}`);
  } catch (e) {
    console.warn("[aasta-lind] failed:", e instanceof Error ? e.message : String(e));
  }
}

async function speciesAlertsSafe(sb: Admin, last?: JobState["last"]): Promise<void> {
  try {
    const recent = last?.recent as { unlisted?: unknown; unlisted_records?: unknown } | null | undefined;
    await runSpeciesAlerts(sb, recent?.unlisted, recent?.unlisted_records);
  } catch (e) {
    console.warn("[species-alert] failed:", e instanceof Error ? e.message : String(e));
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const expectedSecret = Deno.env.get("VAATLUSTE_WEBHOOK_SECRET");
  if (!expectedSecret) {
    return json(500, {
      error: "server_misconfigured",
      detail: "VAATLUSTE_WEBHOOK_SECRET not set",
    });
  }
  if (req.headers.get("x-webhook-secret") !== expectedSecret) {
    return json(401, { error: "unauthorized" });
  }

  // GET ?job=x&dry=1 -> report the job's config, call nothing.
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (url.searchParams.get("dry") !== "1") {
      return json(400, { error: "dry_run_only", detail: "GET requires dry=1" });
    }
    const job = url.searchParams.get("job");
    if (!isJobName(job)) {
      return json(400, { error: "unknown_job", jobs: Object.keys(JOBS) });
    }
    const cfg = JOBS[job];
    return json(200, {
      ok: true,
      dry: true,
      job,
      target: cfg.target,
      secret_header: cfg.secretHeader,
      secret_env: cfg.secretEnv,
      max_calls: cfg.maxCalls,
      budget_ms: BUDGET_MS,
      call_timeout_ms: CALL_TIMEOUT_MS,
      initial_state: emptyState(),
      sample_body: cfg.body(emptyState()),
    });
  }

  if (req.method !== "POST") {
    return json(405, { error: "method_not_allowed" });
  }

  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const job = body.job;
  if (!isJobName(job)) {
    return json(400, { error: "unknown_job", jobs: Object.keys(JOBS) });
  }
  const cfg = JOBS[job];
  const runId = typeof body.run_id === "string" && body.run_id
    ? body.run_id
    : crypto.randomUUID();
  const hopRaw = Number(body.hop);
  const hop = Number.isFinite(hopRaw) ? Math.max(0, Math.floor(hopRaw)) : 0;

  const started = Date.now();
  const sb = adminClient();
  let state = normalizeState(body.state);
  const rowId = await openRun(sb, job, runId, hop, state);

  // P147: the recent-feed job yields to a running full sweep. Both fetch Elurikkus via pg_net at
  // the same time and the sweep's chunk then times out (elurikkus_no_progress at ~offset 100).
  if (job === "elurikkus_recent" && hop === 0 && await fullSweepRunning(sb)) {
    const skipState = { ...state, stopped: "yield_full_sweep", chained: false };
    await closeRun(sb, rowId, { calls: 0, ok: true, state: skipState, error: null });
    const skipTookMs = Date.now() - started;
    await speciesAlertsSafe(sb);
    return json(200, {
      ok: true,
      job,
      run_id: runId,
      hop,
      calls: 0,
      state,
      stopped: "yield_full_sweep",
      chained: false,
      took_ms: skipTookMs,
      error: null,
    });
  }

  let calls = 0; // this hop only; the cap lives in state.calls_total
  let lastCallAt = 0;
  let chained = false;
  let stopped: string | null = null;
  let errorMsg: string | null = null;
  let rowClosed = false; // the chained path closes the row inside the loop

  try {
    while (true) {
      if (state.calls_total >= cfg.maxCalls) {
        stopped = "cap_reached";
        break;
      }

      if (lastCallAt > 0) {
        const sinceLast = Date.now() - lastCallAt;
        if (sinceLast < MIN_CALL_INTERVAL_MS) await delay(MIN_CALL_INTERVAL_MS - sinceLast);
      }
      lastCallAt = Date.now();
      const resp = await callTarget(cfg, cfg.body(state));
      calls++;

      const stepped = cfg.step(
        { ...state, calls_total: state.calls_total + 1 },
        resp,
      );
      state = stepped.state;
      await touchRun(sb, rowId, calls, { ...state });

      if (stepped.stop) {
        stopped = stepped.reason ?? "done";
        break;
      }
      if (state.calls_total >= cfg.maxCalls) {
        stopped = "cap_reached";
        break;
      }
      if (Date.now() - started > BUDGET_MS) {
        // Close the row BEFORE chaining. The chain POST is the most likely
        // thing to be cut short by the gateway, and a hop that dies mid-POST
        // must not leave an open row that reads as a crash.
        stopped = "chained";
        chained = true;
        await closeRun(sb, rowId, {
          calls,
          ok: true,
          state: { ...state, stopped, chained },
          error: null,
        });
        rowClosed = true;
        try {
          await chain(job, runId, hop, state);
        } catch (e) {
          // The successor was never enqueued; correct the row we just closed.
          errorMsg = e instanceof Error ? e.message : String(e);
          chained = false;
          await closeRun(sb, rowId, {
            calls,
            ok: false,
            state: { ...state, stopped, chained },
            error: errorMsg,
          });
        }
        break;
      }
    }
  } catch (e) {
    errorMsg = e instanceof Error ? e.message : String(e);
  }

  const ok = errorMsg === null;
  const tookMs = Date.now() - started;
  if (!rowClosed) {
    await closeRun(sb, rowId, {
      calls,
      ok,
      state: { ...state, stopped, chained },
      error: errorMsg,
    });
  }

  if (job === "elurikkus_recent" && !chained) {
    await speciesAlertsSafe(sb, state.last);
    await findCleanupSafe(sb);   // P219
    await boardCleanupSafe(sb);  // P226e
  }
  return json(ok ? 200 : 500, {
    ok,
    job,
    run_id: runId,
    hop,
    calls,
    state,
    stopped,
    chained,
    took_ms: tookMs,
    error: errorMsg,
  });
});
