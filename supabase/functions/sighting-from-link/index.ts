// redeploy-marker: 2026-12-30 - P227e POST { place } finds places for the form; the answer has the post's text to check against
// redeploy-marker: 2026-12-30 - P227d sighting-from-link (a post on Facebook or Instagram -> a filled-in sighting form)
// supabase/functions/sighting-from-link/index.ts
//
// POST { url }                          reads the post: one request with the open EstBirds name
// POST { url, text }                    reads the pasted text; Facebook is not asked
// POST { url, image: "data:image/..." } reads a screenshot; Facebook is not asked
// POST { place }                        up to 5 places in Estonia with that name: { ok, places }
// Answer to the others: ReadResult in lib.ts. Nothing is saved: the admin checks the form, and the app calls save_app_sighting.
//
// Admins only: signed-in user (401), then events_admin_assert_admin (403), before the body is read.
// Only Claude reads posts: a screenshot shows names, so it never goes to the free backup providers.
// Env: ANTHROPIC_MODEL_SIGHTING (optional), and what _shared/llm.ts needs.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { anthropicMessages, type AnthropicShapedResponse } from "../_shared/llm.ts";
import { type Deps, MAX_PICTURE_BYTES, type Question, readScreenshot, readSighting, searchPlaces } from "./lib.ts";

const DEFAULT_MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 1_000;
const AI_TIMEOUT_MS = 45_000;
const MAX_BODY_BYTES = Math.ceil(MAX_PICTURE_BYTES * 4 / 3) + 20_000;

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
}

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  if (!req.body) return null;
  const decoder = new TextDecoder();
  let text = "", size = 0;
  for await (const part of req.body) {
    size += part.length;
    if (size > MAX_BODY_BYTES) return null;
    text += decoder.decode(part, { stream: true });
  }
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function ask(q: Question): Promise<string> {
  const res = await anthropicMessages({
    model: Deno.env.get("ANTHROPIC_MODEL_SIGHTING") || DEFAULT_MODEL,
    max_tokens: MAX_TOKENS,
    system: q.system,
    messages: [{
      role: "user",
      content: q.picture
        ? [{ type: "image", source: { type: "base64", media_type: q.picture.type, data: q.picture.data } }, { type: "text", text: q.text }]
        : q.text,
    }],
  }, AbortSignal.timeout(AI_TIMEOUT_MS), { excludeProviders: ["gemini", "mistral"] });
  if (!res.ok) throw new Error("ai http " + res.status + " " + (/"type"\s*:\s*"(\w+_error)"/.exec(await res.text())?.[1] ?? ""));
  const body = await res.json() as AnthropicShapedResponse;
  if (body.stop_reason === "max_tokens") throw new Error("ai answer cut off");
  return body.content.map((b) => b.text ?? "").join("");
}

Deno.serve(async (req) => {
  const headers = corsHeaders(req.headers.get("origin"));
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth) return json(401, { ok: false, error: "unauthorized" });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } }, auth: { persistSession: false },
    });
    const { data: user, error: userError } = await db.auth.getUser();
    if (userError || !user.user) return json(401, { ok: false, error: "unauthorized" });
    const { error: adminError } = await db.rpc("events_admin_assert_admin");
    if (adminError) return json(403, { ok: false, error: "forbidden" });

    const body = await readBody(req);
    if (body && typeof body.place === "string") {
      const places = await searchPlaces(body.place, { fetch: (input, init) => fetch(input, init), log: (what) => console.warn("sighting-from-link", what) });
      return places ? json(200, { ok: true, places }) : json(200, { ok: false, error: "map_unavailable" });
    }
    if (!body || typeof body.url !== "string") return json(400, { ok: false, error: "bad_request" });
    const image = body.image === undefined ? undefined : readScreenshot(body.image);
    if (image === null) return json(400, { ok: false, error: "bad_image" });
    const text = typeof body.text === "string" && body.text.trim() ? body.text.slice(0, 10_000) : undefined;

    const deps: Deps = {
      fetch: (input, init) => fetch(input, init),
      rpc: async (name, args) => {
        const { data, error } = await db.rpc(name, args);
        if (error) throw error;
        return data;
      },
      ask: async (q) => {
        try {
          return await ask(q);
        } catch (e) {
          console.error("sighting-from-link ai:", e instanceof Error ? e.message : String(e));
          throw e;
        }
      },
      now: () => new Date(),
      pause: (ms) => new Promise((r) => setTimeout(r, ms)),
      log: (what) => console.warn("sighting-from-link", what),
    };
    const result = await readSighting({ url: body.url, text, image }, deps);
    // Only the kind of result: no link, text or name in the log.
    console.log("sighting-from-link:", result.ok ? (result.existing !== null ? "existing" : result.from + " " + result.warnings.join(",")) : result.error + " " + (result.reason ?? ""));
    return json(200, result);
  } catch (e) {
    console.error("sighting-from-link:", e instanceof Error ? e.message : JSON.stringify(e).slice(0, 300));
    return json(500, { ok: false, error: "server_error" });
  }
});
