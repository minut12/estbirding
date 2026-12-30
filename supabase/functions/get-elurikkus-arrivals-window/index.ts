// supabase/functions/get-elurikkus-arrivals-window/index.ts
// redeploy-marker: P209c 2026-12-30 (needs X-Webhook-Secret)
//
// Public endpoint returning ALL elurikkus.ee observations from the last 28 days
// (current 14d period + previous 14d period). Used by the vaatluste-koordinaator-elurikkus
// n8n workflow to compute newly-arrived species (current period MINUS previous period).
//
// No auth — limited scope (28 days), read-only, data already public via elurikkus.ee.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { hasServerSecret } from "../_shared/protectedSpecies.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const DAYS_WINDOW = 28; // 14 current + 14 previous

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  // P209c: exact places of protected species, so only for our own servers.
  if (!hasServerSecret(req)) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - DAYS_WINDOW);
  const cutoffIso = cutoff.toISOString().slice(0, 10);

  // Paginate to bypass Supabase's 1000-row default limit.
  const PAGE_SIZE = 1000;
  const all: any[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("elurikkus_observations")
      .select("species_name, observed_at, locality, county, observer")
      .gte("observed_at", cutoffIso)
      .order("observed_at", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      return new Response(
        JSON.stringify({ error: error.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
    if (all.length >= 50000) break; // safety cap
  }
  const data = all;
  const error = null as null;

  return new Response(
    JSON.stringify(data || []),
    {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=300",
      },
    },
  );
});
