// redeploy-marker: P222b 2026-12-27
// supabase/functions/ebird-lists-refresh/index.ts
// public.ebird_lists_tick() -> public.m7_call_ef('ebird-lists-refresh', '{}') -> here -> public.ebird_lists_save().
//
// {}              202, then in the background: read the users' own eBird checklists from Estonia (P222a tables).
// {"wait": true}  waits and answers with the counts.
//
// eBird blocks Supabase, so every request goes through the Netlify relay, one at a time. The run itself is in lib.ts.
// Auth: X-Webhook-Secret must equal VAATLUSTE_WEBHOOK_SECRET. Other observers' names are never logged or stored.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import EBIRD_CODE_ET from "../_shared/ebird-code-et.json" with { type: "json" };
import { type Counts, DB_TIMEOUT_MS, type Deps, runEbirdLists } from "./lib.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

const PRODUCTION_RELAY = "https://estbirds.netlify.app/api/ebird-relay";
const MAIN_RELAY = "https://main--estbirds.netlify.app/api/ebird-relay";

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });

// Only the error code is logged: a database message can hold the data that was sent.
async function callDb(db: SupabaseClient, fn: string, args: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
  const { data, error } = await db.rpc(fn, args).abortSignal(AbortSignal.timeout(timeoutMs));
  if (error) {
    console.error("ebird-lists-refresh", fn, "error code", error.code || "none");
    throw new Error("database error");
  }
  return data;
}

function makeDeps(relaySecret: string): Deps {
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
    auth: { persistSession: false },
  });
  return {
    get: async (base, path, timeoutMs) => {
      const res = await fetch(`${base}?path=${encodeURIComponent(path)}`, {
        headers: { "x-relay-secret": relaySecret, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs), // covers reading the body too
      });
      return { status: res.status, text: await res.text() };
    },
    claim: () => callDb(db, "ebird_lists_claim", {}, DB_TIMEOUT_MS),
    save: (kind, payload, timeoutMs) => callDb(db, "ebird_lists_save", { p_kind: kind, p: payload }, timeoutMs),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    etNames: EBIRD_CODE_ET,
    bases: [Deno.env.get("EBIRD_RELAY_URL") || PRODUCTION_RELAY, MAIN_RELAY],
    log: (message) => console.warn("ebird-lists-refresh", message),
  };
}

async function refresh(relaySecret: string): Promise<Counts | { skip: true } | null> {
  try {
    const result = await runEbirdLists(makeDeps(relaySecret));
    console.log("ebird-lists-refresh", JSON.stringify(result));
    return result;
  } catch {
    console.error("ebird-lists-refresh: claim failed");
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  const secret = Deno.env.get("VAATLUSTE_WEBHOOK_SECRET");
  const relaySecret = Deno.env.get("EBIRD_RELAY_SECRET");
  if (!secret || !relaySecret) return json(500, { error: "server_misconfigured" });
  if (req.headers.get("x-webhook-secret") !== secret) return json(401, { error: "unauthorized" });

  const body = (await req.json().catch(() => null)) as { wait?: unknown } | null;
  if (body?.wait === true) {
    const result = await refresh(relaySecret);
    return result ? json(200, result) : json(502, { error: "claim_failed" });
  }
  const run = refresh(relaySecret);
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(run);
  else await run;
  return json(202, { accepted: true });
});
