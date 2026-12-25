// redeploy-marker: P220d 2026-12-25
// supabase/functions/birdweather-refresh/index.ts
// pg_cron -> public.m7_call_ef('birdweather-refresh', '{}') -> here -> public.birdweather_store().
//
// {}                202, then in the background: read 7 days of rare birds from BirdWeather and replace the stored ones.
// {"dryRun": true}  waits and answers with the counts; stores no birds (it does fill missing BirdWeather species ids).
//
// One request at a time, 1 s apart. Any error leaves the old birds in place; birdweather_state.refreshed_at then gets old.
// Auth: X-Webhook-Secret must equal VAATLUSTE_WEBHOOK_SECRET.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { assignIds, GROUPS, idsFor, lookupQuery, readGroup, type Row, type Species } from "./lib.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

const API = "https://app.birdweather.com/graphql";
const PAUSE_MS = 1_000;
const TIMEOUT_MS = 30_000;
const LOOKUP_CHUNK = 120;

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

let lastEnd = 0;
async function post(query: string, variables: Record<string, unknown> = {}): Promise<unknown> {
  const wait = lastEnd + PAUSE_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  try {
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "EstBirds (https://estbirds.netlify.app)" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`BirdWeather HTTP ${res.status}: ${text.slice(0, 200)}`);
    const body = JSON.parse(text) as { data?: unknown; errors?: unknown };
    if (body.errors || !body.data) throw new Error(`BirdWeather: ${JSON.stringify(body.errors ?? "no data").slice(0, 300)}`);
    return body.data;
  } finally {
    lastEnd = Date.now();
  }
}

// PostgREST may return fewer rows than asked for, so read until nothing comes.
async function loadSpecies(db: SupabaseClient): Promise<Species[]> {
  const all: Species[] = [];
  for (;;) {
    const { data, error } = await db.from("birdweather_species").select("species_sci, name_et, bw_id, common_in")
      .order("species_sci").range(all.length, all.length + 999);
    if (error) throw new Error(`species: ${error.message}`);
    if (!data || data.length === 0) return all;
    all.push(...(data as Species[]));
  }
}

async function refresh(dryRun: boolean): Promise<Record<string, unknown>> {
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
    auth: { persistSession: false },
  });
  const sync = await db.rpc("birdweather_sync_species");
  if (sync.error) throw new Error(`sync: ${sync.error.message}`);

  let species = await loadSpecies(db);
  const missing = species.filter((s) => s.bw_id === null);
  if (missing.length > 0) {
    const used = new Set(species.flatMap((s) => (s.bw_id === null ? [] : [s.bw_id])));
    for (let i = 0; i < missing.length; i += LOOKUP_CHUNK) {
      const part = missing.slice(i, i + LOOKUP_CHUNK);
      const found = assignIds(part, await post(lookupQuery(part.map((s) => s.species_sci))), used);
      if (found.length === 0) continue;
      const { error } = await db.from("birdweather_species").upsert(found, { onConflict: "species_sci" });
      if (error) throw new Error(`species ids: ${error.message}`);
    }
    species = await loadSpecies(db);
  }

  const rows: Row[] = [];
  const groups: Record<string, unknown> = {};
  for (const group of GROUPS) {
    const r = await readGroup(post, idsFor(species, group), group.map(([name]) => name));
    rows.push(...r.rows);
    if (r.truncated) console.warn("birdweather-refresh: too many pages, oldest detections missing for", group.map(([, code]) => code).join("+"));
    groups[group.map(([, code]) => code).join("+")] = { rows: r.rows.length, pages: r.pages, truncated: r.truncated };
  }
  const out: Record<string, unknown> = {
    species: species.length, noId: species.filter((s) => s.bw_id === null).map((s) => s.species_sci), groups, rows: rows.length,
  };
  if (dryRun) return { ...out, dryRun: true };

  const stored = await db.rpc("birdweather_store", { p_rows: rows });
  if (stored.error) throw new Error(`store: ${stored.error.message}`);
  return { ...out, stored: stored.data };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  const secret = Deno.env.get("VAATLUSTE_WEBHOOK_SECRET");
  if (!secret) return json(500, { error: "server_misconfigured" });
  if (req.headers.get("x-webhook-secret") !== secret) return json(401, { error: "unauthorized" });

  const body = (await req.json().catch(() => null)) as { dryRun?: unknown } | null;
  if (body?.dryRun === true) {
    try {
      return json(200, await refresh(true));
    } catch (e) {
      return json(502, { error: errMsg(e) });
    }
  }
  const run = refresh(false)
    .then((r) => console.log("birdweather-refresh", JSON.stringify(r)))
    .catch((e) => console.error("birdweather-refresh failed, old birds kept:", errMsg(e)));
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(run);
  else await run;
  return json(202, { accepted: true });
});
