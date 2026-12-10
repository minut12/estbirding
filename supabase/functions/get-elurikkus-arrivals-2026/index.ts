// redeploy-marker: 2026-12-10 - P197c arrivals from get_kevadranne_v2 + Randeajad rule (one source with the map panel)
// supabase/functions/get-elurikkus-arrivals-2026/index.ts
//
// Public endpoint returning species that arrived in Estonia this spring (Tallinn year).
//
// P197c rule, one source with the Kevadranne map panel (rulings 2, 6, 12):
//   - Arrival data: rpc get_kevadranne_v2(p_year) -> first spring record after the winter
//     period (1.12 - end of February), its place, and the winter count.
//   - "Is it a migrant": the Randeajad rule (public/maps/shared/randeajad.js, synced to
//     _shared/randeajad.ts) on rpc get_species_week_histograms, with the curated residents.
//   - Manual override (bird-avatars/meta/species_meta_v1.json): is_migrant true/false wins.
//   The old RESIDENT_EXCLUSIONS list and the 1.12-15.01 winter heuristic are gone.
//
// Optional ?asof=YYYY-MM-DD replaces today (read-only check out of season).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { kevadranneKind, type HistRow } from "../_shared/kevadranneKind.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

// P182a: year and date come from the Europe/Tallinn clock, per request.
// en-CA formats as YYYY-MM-DD.
function tallinnToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Tallinn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const ASOF_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// One species in get_kevadranne_v2(p_year).s
type KevadEntry = {
  w: number;
  wl: string | null;
  f: string | null;
  fp: string | null;
  fc: string | null;
  fo: string | null;
  wk: number[];
};

interface SpeciesMetaItem {
  is_migrant?: boolean;
}

type Arrival = {
  species_et: string;
  first_obs_date: string;
  locality: string | null;
  county: string | null;
  observer: string | null;
  winter_count: number;
  last_winter_date: string | null;
  filter_source: "manual" | "randeajad";
  is_migrant_override: boolean | null;
};

function jsonResponse(body: unknown, status: number, cache: boolean): Response {
  const headers: Record<string, string> = { ...corsHeaders, "Content-Type": "application/json" };
  if (cache) headers["Cache-Control"] = "public, max-age=600";
  return new Response(JSON.stringify(body), { status, headers });
}

function normKey(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

// species_meta_v1.json wraps entries under `items`; older format had keys at top level.
// Storage fetch optional: a missing file means no overrides.
type MetaStorage = {
  from: (bucket: string) => { download: (path: string) => Promise<{ data: Blob | null }> };
};

async function loadSpeciesMeta(storage: MetaStorage): Promise<Record<string, SpeciesMetaItem>> {
  try {
    const { data: metaFile } = await storage
      .from("bird-avatars")
      .download("meta/species_meta_v1.json");
    if (!metaFile) return {};
    const parsed: unknown = JSON.parse(await metaFile.text());
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const obj = parsed as Record<string, unknown>;
    const items = obj.items;
    return (items && typeof items === "object" && !Array.isArray(items))
      ? items as Record<string, SpeciesMetaItem>
      : obj as Record<string, SpeciesMetaItem>;
  } catch (_e) {
    return {};
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const asofParam = new URL(req.url).searchParams.get("asof");
  const asof = asofParam && ASOF_RE.test(asofParam) ? asofParam : null;
  const today = asof ?? tallinnToday();
  const YEAR = Number(today.slice(0, 4));
  const WINTER_WINDOW = `${YEAR - 1}-12-01 to ${YEAR}-02-${isLeap(YEAR) ? 29 : 28}`;
  // Season gate: spring arrivals are only reported 1 Jan - 1 Jul (Tallinn).
  const SEASON_END = `${YEAR}-07-01`;
  const seasonActive = today <= SEASON_END;
  const RULE = "P197 get_kevadranne_v2 + randeajad";

  if (!seasonActive) {
    return jsonResponse({
      arrivals: [],
      meta: {
        year: YEAR,
        today,
        asof,
        season_active: false,
        season_end: SEASON_END,
        winter_window: WINTER_WINDOW,
        rule: RULE,
        species_evaluated: 0,
        hist_species: 0,
        arrivals_returned: 0,
        manual_overrides_applied: 0,
      },
    }, 200, true);
  }

  const [kvRes, histRes, speciesMeta] = await Promise.all([
    supabase.rpc("get_kevadranne_v2", { p_year: YEAR }),
    supabase.rpc("get_species_week_histograms"),
    loadSpeciesMeta(supabase.storage),
  ]);
  if (kvRes.error) return jsonResponse({ error: kvRes.error.message }, 500, false);
  if (histRes.error) return jsonResponse({ error: histRes.error.message }, 500, false);

  const kvData = kvRes.data as { s?: Record<string, KevadEntry> } | null;
  const species: Record<string, KevadEntry> =
    kvData && kvData.s && typeof kvData.s === "object" ? kvData.s : {};
  const hist: Record<string, HistRow[]> =
    histRes.data && typeof histRes.data === "object" && !Array.isArray(histRes.data)
      ? histRes.data as Record<string, HistRow[]>
      : {};
  const histByNorm = new Map<string, HistRow[]>();
  for (const [name, rows] of Object.entries(hist)) {
    const k = normKey(name);
    if (!histByNorm.has(k)) histByNorm.set(k, rows);
  }
  const histFor = (name: string): HistRow[] | undefined =>
    Object.prototype.hasOwnProperty.call(hist, name) ? hist[name] : histByNorm.get(normKey(name));

  const arrivals: Arrival[] = [];
  for (const [sp, e] of Object.entries(species)) {
    if (!e || !e.f || e.f > today) continue;
    const metaItem = speciesMeta[sp];
    const override = typeof metaItem?.is_migrant === "boolean" ? metaItem.is_migrant : undefined;
    const k = kevadranneKind(sp, histFor(sp), override);
    if (!k.migrant) continue;
    arrivals.push({
      species_et: sp,
      first_obs_date: e.f,
      locality: e.fp,
      county: e.fc,
      observer: e.fo,
      winter_count: e.w || 0,
      last_winter_date: e.wl ?? null,
      filter_source: k.source === "manual" ? "manual" : "randeajad",
      is_migrant_override: override ?? null,
    });
  }

  arrivals.sort((a, b) =>
    a.first_obs_date.localeCompare(b.first_obs_date) || a.species_et.localeCompare(b.species_et, "et")
  );

  return jsonResponse({
    arrivals,
    meta: {
      year: YEAR,
      today,
      asof,
      season_active: true,
      season_end: SEASON_END,
      winter_window: WINTER_WINDOW,
      rule: RULE,
      species_evaluated: Object.keys(species).length,
      hist_species: Object.keys(hist).length,
      arrivals_returned: arrivals.length,
      manual_overrides_applied: arrivals.filter((a) => a.filter_source === "manual").length,
    },
  }, 200, true);
});
