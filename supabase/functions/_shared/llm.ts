// redeploy-marker: 2026-12-30 - P227d picture block in the message type (types only, nothing changes at run time)
// redeploy-marker: 2026-11-23 - P188 anthropicMessages opts.excludeProviders keeps a provider out of the backup chain (news translation: no Mistral)
// redeploy-marker: 2026-11-12 - P181d circuit breaker: skip a model 6 h after credit/auth/429/503/time-cap, Gemini ordered by 48 h success rate (llm_route_state, _shared/llmRoute.ts)
// redeploy-marker: 2026-10-26 - P161b per-call Gemini model cap (anthropicMessages opts.geminiModelTimeoutMs) for callers with a short own timeout
// redeploy-marker: 2026-10-25 - P161 Gemini thinkingLevel (non-lite: GEMINI_THINKING, default low) + per-model time cap, a capped model steps to the next
// redeploy-marker: 2026-10-11 - P120i freeMessages optional Gemini model list (per-caller override)
// redeploy-marker: 2026-10-10 - P120g freeMessages (Gemini -> Mistral only, never Claude)
// redeploy-marker: 2026-10-09 - P108b Mistral JSON mode when the prompt demands JSON output
// redeploy-marker: 2026-10-09 - P108 Mistral (free tier) as third provider after the Gemini chain
// redeploy-marker: 2026-10-08 - P97f2 per-attempt llm_calls logging (source, provider, model, ok, error_class, tokens, latency, fallback)
// redeploy-marker: 2026-10-01 - P89c drop thinkingConfig (400 INVALID_ARGUMENT on Gemini 3.x), 1024 output floor
// redeploy-marker: 2026-10-01 - P89b Gemini model chain + retry on 429/503 (gemini-2.5-flash retired for new keys)
// redeploy-marker: 2026-10-01 - P89 Anthropic Messages with Gemini fallback (reactive + LLM_FORCE_PROVIDER)
//
// Drop-in for `fetch("https://api.anthropic.com/v1/messages", ...)`.
// Every call site keeps reading an Anthropic-shaped body (content[].text,
// stop_reason, usage, model); when the reply came from Gemini it is re-shaped
// into that form, so the existing max_tokens guards and parsers are untouched.
//
// Provider order:
//   LLM_FORCE_PROVIDER=gemini   -> Gemini only (manual switch, e.g. credits out)
//   LLM_FORCE_PROVIDER=mistral  -> Mistral only
//   otherwise                   -> Claude first; on a *credit / quota / outage*
//                                  class failure (see shouldFallback) the backup
//                                  chain: Gemini models, then Mistral models (P108)
// A timeout (AbortError from the caller's signal) is never retried on Gemini:
// it is not a credit problem and the signal is already aborted.
// P161: a single model running past GEMINI_MODEL_TIMEOUT_MS is not the caller's
// timeout; the chain moves on to the next model.
//
// Env (Supabase Secrets): ANTHROPIC_API_KEY, GEMINI_API_KEY, MISTRAL_API_KEY,
//   GEMINI_MODEL / MISTRAL_MODEL (comma-separated chains, tried in order;
//   defaults below), LLM_FORCE_PROVIDER (anthropic|gemini|mistral)
// A backup without a key is skipped, so Mistral is inert until MISTRAL_API_KEY is set.
// Gemini free tier returns 503 UNAVAILABLE "high demand" often; each model in
// the chain is tried up to GEMINI_ATTEMPTS times with a short backoff before
// moving to the next model. The last failure is what the caller sees.
//
// P97f2: every provider attempt writes one row to public.llm_calls (service
// role, fire-and-forget via EdgeRuntime.waitUntil). Logging never awaits on
// the caller's path, never reads the returned body (clones only) and never
// throws; a missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY disables it.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  isSkipped,
  modelsOf,
  orderCandidates,
  parseRouteState,
  type RouteCandidate,
  type RouteStateRow,
  withoutProviders,
} from "./llmRoute.ts";

export type LlmProvider = "anthropic" | "gemini" | "mistral";

type LlmErrorClass =
  | "credit"
  | "rate_limit"
  | "overload"
  | "auth"
  | "timeout"
  | "network"
  | "bad_request"
  | "empty"
  | "other";

type LlmCallRow = {
  provider: LlmProvider;
  model: string;
  ok: boolean;
  http_status: number | null;
  error_class: LlmErrorClass | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number;
  fallback: boolean;
};

type LogClient = SupabaseClient;

const LOG_TIMEOUT_MS = 2000;
const PRUNE_PROBABILITY = 0.02;

let logClient: LogClient | null = null;
let logClientTried = false;

function getLogClient(): LogClient | null {
  if (logClientTried) return logClient;
  logClientTried = true;
  try {
    const url = (Deno.env.get("SUPABASE_URL") || "").trim();
    const key = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
    if (!url || !key) {
      console.log("[llm] llm_calls logging disabled: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
      return null;
    }
    logClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  } catch (e) {
    logClient = null;
    console.log("[llm] llm_calls client init failed: " + String(e).slice(0, 120));
  }
  return logClient;
}

// Keep a logging promise alive past the response without ever surfacing its
// rejection. Never awaited by the caller.
function background(p: Promise<unknown>): void {
  const wrapped = p.catch((e: unknown) => {
    try {
      console.log("[llm] llm_calls log failed: " + String(e).slice(0, 120));
    } catch {
      // ignore
    }
  });
  try {
    const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (rt && typeof rt.waitUntil === "function") rt.waitUntil(wrapped);
  } catch {
    // fire-and-forget: wrapped already swallows its own rejection
  }
}

function logCall(row: LlmCallRow): void {
  try {
    const client = getLogClient();
    if (!client) return;
    const full = { source: LLM_SOURCE, ...row };
    // Promise.resolve: postgrest builders are thenables (PromiseLike), not Promises.
    background(
      Promise.resolve(client.from("llm_calls").insert(full).abortSignal(AbortSignal.timeout(LOG_TIMEOUT_MS)))
        .then((r) => {
          if (r.error) console.log("[llm] llm_calls insert error: " + r.error.message.slice(0, 120));
        }),
    );
    if (Math.random() < PRUNE_PROBABILITY) {
      background(
        Promise.resolve(client.rpc("llm_calls_prune").abortSignal(AbortSignal.timeout(LOG_TIMEOUT_MS)))
          .then((r) => {
            if (r.error) console.log("[llm] llm_calls_prune error: " + r.error.message.slice(0, 120));
          }),
      );
    }
  } catch {
    // logging must never affect the caller
  }
}

// P181d: breaker state (public.llm_route_state(), derived from llm_calls), read at
// most once per ROUTE_STATE_TTL_MS per isolate. Any failure to read it (no
// client, timeout, RPC error) yields null = route exactly as before (fail open).
const ROUTE_STATE_TTL_MS = 60_000;
const ROUTE_STATE_TIMEOUT_MS = 1500;

let routeStateAt = 0;
let routeStatePromise: Promise<RouteStateRow[] | null> | null = null;

async function fetchRouteState(): Promise<RouteStateRow[] | null> {
  try {
    const client = getLogClient();
    if (!client) return null;
    const r = await client.rpc("llm_route_state").abortSignal(AbortSignal.timeout(ROUTE_STATE_TIMEOUT_MS));
    if (r.error) {
      console.log("[llm] llm_route_state error: " + r.error.message.slice(0, 120));
      return null;
    }
    return parseRouteState(r.data);
  } catch (e) {
    console.log("[llm] llm_route_state failed: " + String(e).slice(0, 120));
    return null;
  }
}

function loadRouteState(): Promise<RouteStateRow[] | null> {
  const now = Date.now();
  if (!routeStatePromise || now - routeStateAt > ROUTE_STATE_TTL_MS) {
    routeStateAt = now;
    routeStatePromise = fetchRouteState();
  }
  return routeStatePromise;
}

function functionNameFrom(s: string): string | null {
  const p = s.replace(/\\/g, "/");
  const a = /\/functions\/([A-Za-z0-9_-]+)\//.exec(p);
  if (a && a[1] !== "_shared") return a[1];
  const b = /\/([A-Za-z0-9_-]+)\/index\.ts/.exec(p);
  if (b && b[1] !== "_shared") return b[1];
  return null;
}

function sourceFromMainModule(): string | null {
  try {
    const m = Deno.mainModule;
    return typeof m === "string" ? functionNameFrom(m) : null;
  } catch {
    return null;
  }
}

function sourceFromStack(): string | null {
  try {
    const stack = new Error().stack || "";
    for (const line of stack.split("\n")) {
      if (line.replace(/\\/g, "/").includes("/_shared/")) continue;
      const name = functionNameFrom(line);
      if (name) return name;
    }
  } catch {
    // ignore
  }
  return null;
}

function detectSource(): string {
  try {
    let via = "mainModule";
    let name = sourceFromMainModule();
    if (!name) {
      via = "stack";
      name = sourceFromStack();
    }
    if (!name) {
      via = "default";
      name = "unknown";
    }
    console.log("[llm] source=" + name + " via=" + via);
    return name;
  } catch {
    return "unknown";
  }
}

const LLM_SOURCE: string = detectSource();

function isAbortError(e: unknown, signal?: AbortSignal): boolean {
  return (e instanceof DOMException && e.name === "AbortError") || !!signal?.aborted;
}

function classifyAnthropic(status: number, body: string): LlmErrorClass {
  if (status === 400 && /credit|billing|balance/i.test(body)) return "credit";
  if (status === 402) return "credit";
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limit";
  if (status >= 500) return "overload";
  if (status >= 400 && status < 500) return "bad_request";
  return "other";
}

function classifyGemini(status: number, body: string): LlmErrorClass {
  if (body.startsWith("gemini empty") || body.startsWith("mistral empty")) return "empty";
  if (body.startsWith("gemini non-JSON") || body.startsWith("mistral non-JSON")) return "other";
  if (status === 429) return "rate_limit";
  if (status === 500 || status === 503) return "overload";
  if (status === 401 || status === 403) return "auth";
  if (status >= 400 && status < 500) return "bad_request";
  return "other";
}

function tokenOf(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function anthropicRow(model: string, latency: number): LlmCallRow {
  return {
    provider: "anthropic",
    model,
    ok: false,
    http_status: null,
    error_class: null,
    input_tokens: null,
    output_tokens: null,
    latency_ms: latency,
    fallback: false,
  };
}

// res.ok: read usage from a clone in the background; the original stays unread.
function logAnthropicOk(res: Response, model: string, latency: number): void {
  const base: LlmCallRow = { ...anthropicRow(model, latency), ok: true, http_status: res.status };
  try {
    const clone = res.clone();
    background(
      clone.json().then(
        (j: unknown) => {
          const u = j && typeof j === "object" ? (j as { usage?: unknown }).usage : undefined;
          const usage = u && typeof u === "object" ? (u as { input_tokens?: unknown; output_tokens?: unknown }) : {};
          logCall({ ...base, input_tokens: tokenOf(usage.input_tokens), output_tokens: tokenOf(usage.output_tokens) });
        },
        () => logCall(base),
      ),
    );
  } catch {
    logCall(base);
  }
}

// Non-ok Claude Response returned unread: classify from a clone in the background.
function logAnthropicFailUnread(res: Response, model: string, latency: number): void {
  const status = res.status;
  const write = (body: string) =>
    logCall({ ...anthropicRow(model, latency), http_status: status, error_class: classifyAnthropic(status, body) });
  try {
    background(res.clone().text().then(write, () => write("")));
  } catch {
    write("");
  }
}

function logAnthropicFail(status: number, body: string, model: string, latency: number): void {
  logCall({ ...anthropicRow(model, latency), http_status: status, error_class: classifyAnthropic(status, body) });
}

function logBackup(
  provider: "gemini" | "mistral",
  model: string,
  latency: number,
  fallback: boolean,
  status: number | null,
  failure: { body: string } | { error: LlmErrorClass } | null,
  usage: { input_tokens: number; output_tokens: number } | null,
): void {
  let error_class: LlmErrorClass | null = null;
  if (failure && "body" in failure) error_class = classifyGemini(status ?? 0, failure.body);
  else if (failure) error_class = failure.error;
  logCall({
    provider,
    model,
    ok: failure === null,
    http_status: status,
    error_class,
    input_tokens: usage ? tokenOf(usage.input_tokens) : null,
    output_tokens: usage ? tokenOf(usage.output_tokens) : null,
    latency_ms: latency,
    fallback,
  });
}

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
// gemini-2.5-flash is listed by /models but refused for new keys (404 "no longer
// available to new users"), so the chain starts at 3.8 and steps down to the
// lite tiers, which see less 503 pressure.
const DEFAULT_GEMINI_MODELS = "gemini-3.8-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite";
const GEMINI_ATTEMPTS = 2;
const GEMINI_RETRY_MS = 4000;
const GEMINI_MIN_OUTPUT_TOKENS = 1024;
// P161: Gemini 3.x thinks at "medium" by default on Flash (3.8 Flash: low|medium|high,
// "minimal" is refused) and at "minimal" on Flash-Lite. Thinking at medium made
// gemini-3.8-flash take 220-290 s for a daily report, so reports timed out once
// Claude was out of credit. Non-lite models get generationConfig.thinkingConfig.
// thinkingLevel = GEMINI_THINKING (default "low"; "off" sends nothing); lite models
// keep their default. A 400 that names thinking is retried once without it.
const GEMINI_THINKING_DEFAULT = "low";
// P161: one model may use at most this long (GEMINI_MODEL_TIMEOUT_MS overrides); when
// it runs out and the caller has time left, the chain moves to the next model
// instead of the whole call failing. The caller's own timeout still ends everything.
const GEMINI_MODEL_TIMEOUT_DEFAULT_MS = 150_000;
// P161b: a caller whose own timeout is shorter than the cap (news: 80 s) passes its
// own per-model cap, so a slow first model still leaves time for the next one.
// P188: excludeProviders keeps those providers out of the backup chain for this call
// (news translation: no Mistral). A forced provider that is excluded gets a 503.
export type LlmCallOptions = {
  geminiModelTimeoutMs?: number;
  excludeProviders?: readonly LlmProvider[];
};

type AnthropicTextBlock = { type?: string; text?: string };
// P227d: a picture. Only Claude gets it: the Gemini and Mistral bodies carry text only, so a
// caller that sends one must pass excludeProviders: ["gemini", "mistral"].
type AnthropicImageBlock = {
  type: "image";
  source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string };
  text?: undefined;
};
type AnthropicMessage = { role: string; content: string | Array<AnthropicTextBlock | AnthropicImageBlock> };

export interface AnthropicMessagesRequest {
  model: string;
  max_tokens: number;
  system?: string | AnthropicTextBlock[];
  messages: AnthropicMessage[];
  temperature?: number;
}

export interface AnthropicShapedResponse {
  id: string;
  type: "message";
  role: "assistant";
  model: string;
  content: Array<{ type: "text"; text: string }>;
  stop_reason: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens: number;
    cache_read_input_tokens: number;
  };
  llm_provider: LlmProvider;
}

export function forcedProvider(): LlmProvider | null {
  const v = (Deno.env.get("LLM_FORCE_PROVIDER") || "").trim().toLowerCase();
  if (v === "gemini" || v === "anthropic" || v === "mistral") return v;
  return null;
}

export function geminiConfigured(): boolean {
  return !!(Deno.env.get("GEMINI_API_KEY") || "").trim();
}

export function mistralConfigured(): boolean {
  return !!(Deno.env.get("MISTRAL_API_KEY") || "").trim();
}

/** P108: at least one backup provider (Gemini or Mistral) has a key. */
export function backupConfigured(): boolean {
  return geminiConfigured() || mistralConfigured();
}

export function anthropicConfigured(): boolean {
  return !!(Deno.env.get("ANTHROPIC_API_KEY") || "").trim();
}

/** True when at least one provider has a key. Mirrors the old "AI configured" checks. */
export function llmConfigured(): boolean {
  const forced = forcedProvider();
  if (forced === "gemini") return geminiConfigured();
  if (forced === "mistral") return mistralConfigured();
  return anthropicConfigured() || backupConfigured();
}

// Claude failures that mean "money / quota / outage", not "our request is wrong".
// 400 is only a fallback when the body talks about credit or billing; any other
// 400 is a bug in the request and must surface as before.
export function shouldFallback(status: number, body: string): boolean {
  if (status === 400) return /credit|billing|balance/i.test(body);
  if (status === 401 || status === 402 || status === 403) return true;
  if (status === 429) return true;
  if (status >= 500) return true;
  return false;
}

function blocksToText(c: string | AnthropicTextBlock[] | undefined): string {
  if (!c) return "";
  if (typeof c === "string") return c;
  return c.map((b) => (b && typeof b.text === "string" ? b.text : "")).filter(Boolean).join("\n");
}

function geminiThinkingLevel(model: string): string | null {
  if (/lite/i.test(model)) return null;
  const v = (Deno.env.get("GEMINI_THINKING") || GEMINI_THINKING_DEFAULT).trim().toLowerCase();
  if (v === "low" || v === "medium" || v === "high" || v === "minimal") return v;
  return null; // "off" or anything else: send no thinkingConfig
}

function geminiModelTimeoutMs(): number {
  const n = Number((Deno.env.get("GEMINI_MODEL_TIMEOUT_MS") || "").trim());
  return Number.isFinite(n) && n >= 10_000 ? n : GEMINI_MODEL_TIMEOUT_DEFAULT_MS;
}

function toGeminiBody(req: AnthropicMessagesRequest, thinkingLevel: string | null = null): Record<string, unknown> {
  const sys = blocksToText(req.system);
  const contents = (req.messages || []).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: blocksToText(m.content) }],
  }));
  // No thinkingConfig: Gemini 3.x rejects thinkingBudget with 400
  // INVALID_ARGUMENT (verified 2026-10-01 on gemini-3.5-flash-lite). Thinking
  // tokens count against maxOutputTokens, so a floor keeps tiny requests (the
  // 32-token language classifier) from coming back truncated.
  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: Math.max(req.max_tokens, GEMINI_MIN_OUTPUT_TOKENS),
  };
  if (typeof req.temperature === "number") generationConfig.temperature = req.temperature;
  // P161: thinkingLevel (not thinkingBudget, which Gemini 3.x refuses).
  if (thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel };
  const body: Record<string, unknown> = { contents, generationConfig };
  if (sys) body.systemInstruction = { parts: [{ text: sys }] };
  return body;
}

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
};

function geminiToAnthropic(g: GeminiResponse, model: string): AnthropicShapedResponse {
  const cand = g.candidates?.[0];
  const text = (cand?.content?.parts || [])
    .map((p) => (typeof p.text === "string" ? p.text : ""))
    .join("");
  const fr = cand?.finishReason || "";
  const stop_reason = fr === "MAX_TOKENS" ? "max_tokens" : "end_turn";
  return {
    id: "gemini_" + Date.now().toString(36),
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text }],
    stop_reason,
    usage: {
      input_tokens: g.usageMetadata?.promptTokenCount ?? 0,
      output_tokens: g.usageMetadata?.candidatesTokenCount ?? 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
    llm_provider: "gemini",
  };
}

export function geminiModels(): string[] {
  const raw = (Deno.env.get("GEMINI_MODEL") || DEFAULT_GEMINI_MODELS).trim();
  const list = raw.split(",").map((m) => m.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_GEMINI_MODELS.split(",");
}

function geminiRetryable(status: number): boolean {
  return status === 429 || status === 503 || status === 500;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });
}

// One attempt against one model. Non-2xx comes back as a Response (not a throw).
async function callGeminiOnce(
  req: AnthropicMessagesRequest,
  apiKey: string,
  model: string,
  fallback: boolean,
  signal?: AbortSignal,
  thinkingLevel: string | null = null,
): Promise<Response> {
  const t0 = Date.now();
  let res: Response;
  let text: string;
  try {
    res = await fetch(GEMINI_BASE + "/" + model + ":generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify(toGeminiBody(req, thinkingLevel)),
      signal,
    });
    text = await res.text();
  } catch (e) {
    logBackup("gemini", model, Date.now() - t0, fallback, null, { error: isAbortError(e, signal) ? "timeout" : "network" }, null);
    throw e;
  }
  const latency = Date.now() - t0;
  if (!res.ok) {
    // Same contract as a failed Anthropic call: non-2xx Response, body = error text.
    const msg = "gemini HTTP " + res.status + ": " + text.slice(0, 600);
    logBackup("gemini", model, latency, fallback, res.status, { body: msg }, null);
    return new Response(msg, {
      status: res.status,
      headers: { "content-type": "text/plain" },
    });
  }
  let parsed: GeminiResponse;
  try {
    parsed = JSON.parse(text) as GeminiResponse;
  } catch {
    const msg = "gemini non-JSON body: " + text.slice(0, 300);
    logBackup("gemini", model, latency, fallback, 502, { body: msg }, null);
    return new Response(msg, { status: 502 });
  }
  if (!parsed.candidates?.length) {
    const why = parsed.promptFeedback?.blockReason || parsed.error?.message || "no candidates";
    const msg = "gemini empty: " + why;
    logBackup("gemini", model, latency, fallback, 502, { body: msg }, null);
    return new Response(msg, { status: 502 });
  }
  const shaped = geminiToAnthropic(parsed, model);
  logBackup("gemini", model, latency, fallback, 200, null, shaped.usage);
  console.log(
    "[llm] provider=gemini model=" + model + " stop_reason=" + shaped.stop_reason +
      " in=" + shaped.usage.input_tokens + " out=" + shaped.usage.output_tokens,
  );
  return new Response(JSON.stringify(shaped), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

// Walk the model chain; retry transient statuses per model; return the last
// failure Response if every model is exhausted.
// `fallback` is true when Gemini serves because Claude failed or has no key,
// false when LLM_FORCE_PROVIDER=gemini; it is only recorded in llm_calls.
async function callGemini(
  req: AnthropicMessagesRequest,
  fallback: boolean,
  signal?: AbortSignal,
  models?: string[],
  modelTimeoutMs?: number,
): Promise<Response> {
  const apiKey = (Deno.env.get("GEMINI_API_KEY") || "").trim();
  if (!apiKey) throw new Error("missing_env:GEMINI_API_KEY");
  let last: Response | null = null;
  for (const model of (models && models.length ? models : geminiModels())) {
    // P161: one time cap per model (all its attempts), joined with the caller's signal.
    const cap = AbortSignal.timeout(
      modelTimeoutMs && modelTimeoutMs >= 5_000 ? modelTimeoutMs : geminiModelTimeoutMs(),
    );
    const modelSignal = signal ? AbortSignal.any([signal, cap]) : cap;
    let thinking = geminiThinkingLevel(model);
    let capped = false;
    for (let attempt = 1; attempt <= GEMINI_ATTEMPTS; attempt++) {
      if (signal?.aborted) break;
      let res: Response;
      try {
        res = await callGeminiOnce(req, apiKey, model, fallback, modelSignal, thinking);
      } catch (e) {
        // Caller's timeout (or a network error): unchanged, the error goes up.
        if (signal?.aborted || !cap.aborted) throw e;
        // Only this model's cap ran out: try the next model with the time left.
        console.log("[llm] gemini_fail model=" + model + " attempt=" + attempt + " model_time_cap next_model");
        last = new Response("gemini model time cap: " + model, { status: 504 });
        capped = true;
        break;
      }
      if (res.ok) return res;
      last = res;
      // P161: a model that refuses thinkingConfig gets the same attempt again without it.
      if (res.status === 400 && thinking) {
        const body = await res.clone().text();
        if (/thinking/i.test(body)) {
          console.log("[llm] gemini_fail model=" + model + " status=400 thinking_refused retry_without");
          thinking = null;
          attempt--;
          continue;
        }
      }
      const retry = geminiRetryable(res.status);
      console.log(
        "[llm] gemini_fail model=" + model + " attempt=" + attempt + " status=" + res.status +
          (retry ? (attempt < GEMINI_ATTEMPTS ? " retrying" : " next_model") : " not_retryable next_model"),
      );
      if (!retry) break;
      if (attempt < GEMINI_ATTEMPTS) await sleep(GEMINI_RETRY_MS, modelSignal);
    }
    if (capped) continue;
  }
  return last ?? new Response("gemini: no models configured", { status: 502 });
}

// ---------------------------------------------------------------------------
// P108: Mistral (La Plateforme, free "Experiment" tier; OpenAI-style chat API).
// Free tier: ~1 request/s per model, so a 429 waits a little longer than Gemini.
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
// Free tier (verified 2026-10-09): Large/Small/Medium are refused (403) or capped at 20k
// tokens/min, below our ~37k-token report calls; ministral-14b-2512 fits (937.5k/min).
// The live chain is set by the MISTRAL_MODEL secret.
// P181d: mistral-large-2512 answers 403/auth on the free tier (0/3 on 2026-11-12); dropped.
const DEFAULT_MISTRAL_MODELS = "ministral-14b-2512";
// P108b: prompts that demand JSON get Mistral's JSON mode (response_format json_object),
// which guarantees parseable JSON (ministral-14b otherwise left raw newlines in strings).
const JSON_DEMAND_RE = /\b(return|reply|respond|output|tagasta)\b[^.\n]{0,40}\bjson\b|\bjson only\b|\bonly (valid )?json\b|\bainult json\b/i;
const MISTRAL_ATTEMPTS = 2;
const MISTRAL_RETRY_MS = 2500;

type MistralResponse = {
  choices?: Array<{
    message?: { content?: string | Array<{ type?: string; text?: string }> };
    finish_reason?: string;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  message?: string;
};

export function mistralModels(): string[] {
  const raw = (Deno.env.get("MISTRAL_MODEL") || DEFAULT_MISTRAL_MODELS).trim();
  const list = raw.split(",").map((m) => m.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_MISTRAL_MODELS.split(",");
}

function toMistralBody(req: AnthropicMessagesRequest, model: string): Record<string, unknown> {
  const sys = blocksToText(req.system);
  const messages: Array<{ role: string; content: string }> = [];
  if (sys) messages.push({ role: "system", content: sys });
  for (const m of req.messages || []) {
    messages.push({ role: m.role === "assistant" ? "assistant" : "user", content: blocksToText(m.content) });
  }
  const body: Record<string, unknown> = { model, messages, max_tokens: req.max_tokens };
  if (typeof req.temperature === "number") body.temperature = req.temperature;
  if (messages.some((m) => m.role !== "assistant" && JSON_DEMAND_RE.test(m.content))) {
    body.response_format = { type: "json_object" };
  }
  return body;
}

function mistralText(c: string | Array<{ type?: string; text?: string }> | undefined): string {
  if (!c) return "";
  if (typeof c === "string") return c;
  return c.map((p) => (p && typeof p.text === "string" ? p.text : "")).join("");
}

function mistralToAnthropic(m: MistralResponse, model: string): AnthropicShapedResponse {
  const choice = m.choices?.[0];
  const text = mistralText(choice?.message?.content);
  const stop_reason = choice?.finish_reason === "length" ? "max_tokens" : "end_turn";
  return {
    id: "mistral_" + Date.now().toString(36),
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text }],
    stop_reason,
    usage: {
      input_tokens: m.usage?.prompt_tokens ?? 0,
      output_tokens: m.usage?.completion_tokens ?? 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
    llm_provider: "mistral",
  };
}

// One attempt against one model. Non-2xx comes back as a Response (not a throw).
async function callMistralOnce(
  req: AnthropicMessagesRequest,
  apiKey: string,
  model: string,
  fallback: boolean,
  signal?: AbortSignal,
): Promise<Response> {
  const t0 = Date.now();
  let res: Response;
  let text: string;
  try {
    res = await fetch(MISTRAL_URL, {
      method: "POST",
      headers: { "authorization": "Bearer " + apiKey, "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify(toMistralBody(req, model)),
      signal,
    });
    text = await res.text();
  } catch (e) {
    logBackup("mistral", model, Date.now() - t0, fallback, null, { error: isAbortError(e, signal) ? "timeout" : "network" }, null);
    throw e;
  }
  const latency = Date.now() - t0;
  if (!res.ok) {
    const msg = "mistral HTTP " + res.status + ": " + text.slice(0, 600);
    logBackup("mistral", model, latency, fallback, res.status, { body: msg }, null);
    return new Response(msg, { status: res.status, headers: { "content-type": "text/plain" } });
  }
  let parsed: MistralResponse;
  try {
    parsed = JSON.parse(text) as MistralResponse;
  } catch {
    const msg = "mistral non-JSON body: " + text.slice(0, 300);
    logBackup("mistral", model, latency, fallback, 502, { body: msg }, null);
    return new Response(msg, { status: 502 });
  }
  if (!parsed.choices?.length) {
    const msg = "mistral empty: " + (parsed.message || "no choices");
    logBackup("mistral", model, latency, fallback, 502, { body: msg }, null);
    return new Response(msg, { status: 502 });
  }
  const shaped = mistralToAnthropic(parsed, model);
  logBackup("mistral", model, latency, fallback, 200, null, shaped.usage);
  console.log(
    "[llm] provider=mistral model=" + model + " stop_reason=" + shaped.stop_reason +
      " in=" + shaped.usage.input_tokens + " out=" + shaped.usage.output_tokens,
  );
  return new Response(JSON.stringify(shaped), { status: 200, headers: { "content-type": "application/json" } });
}

// Same walk as callGemini: retry transient statuses per model, then next model.
async function callMistral(
  req: AnthropicMessagesRequest,
  fallback: boolean,
  signal?: AbortSignal,
  models?: string[],
): Promise<Response> {
  const apiKey = (Deno.env.get("MISTRAL_API_KEY") || "").trim();
  if (!apiKey) throw new Error("missing_env:MISTRAL_API_KEY");
  let last: Response | null = null;
  for (const model of (models && models.length ? models : mistralModels())) {
    for (let attempt = 1; attempt <= MISTRAL_ATTEMPTS; attempt++) {
      if (signal?.aborted) break;
      const res = await callMistralOnce(req, apiKey, model, fallback, signal);
      if (res.ok) return res;
      last = res;
      const retry = geminiRetryable(res.status);
      console.log(
        "[llm] mistral_fail model=" + model + " attempt=" + attempt + " status=" + res.status +
          (retry ? (attempt < MISTRAL_ATTEMPTS ? " retrying" : " next_model") : " not_retryable next_model"),
      );
      if (!retry) break;
      if (attempt < MISTRAL_ATTEMPTS) await sleep(MISTRAL_RETRY_MS, signal);
    }
  }
  return last ?? new Response("mistral: no models configured", { status: 502 });
}

// P108 backup chain after a Claude failure: every Gemini model, then every
// Mistral model. A provider without a key is skipped. The caller's timeout
// (abort) is never carried into the next provider.
/**
 * P120g: free providers only - the Gemini model chain, then Mistral. Never calls
 * Claude, whatever LLM_FORCE_PROVIDER says. Same Anthropic-shaped Response as
 * anthropicMessages (llm_provider tells which backup answered).
 */
export function freeMessages(req: AnthropicMessagesRequest, signal?: AbortSignal, geminiModelList?: string[]): Promise<Response> {
  if (!backupConfigured()) throw new Error("missing_env:GEMINI_API_KEY|MISTRAL_API_KEY");
  return callBackupsRouted(req, false, signal, geminiModelList);
}

type BackupPick = { gemini: string[]; mistral: string[] };

function backupCandidates(geminiModelList?: string[], exclude: readonly LlmProvider[] = []): RouteCandidate[] {
  return withoutProviders(configuredBackupCandidates(geminiModelList), exclude);
}

function configuredBackupCandidates(geminiModelList?: string[]): RouteCandidate[] {
  const out: RouteCandidate[] = [];
  if (geminiConfigured()) {
    for (const model of (geminiModelList && geminiModelList.length ? geminiModelList : geminiModels())) {
      out.push({ provider: "gemini", model });
    }
  }
  if (mistralConfigured()) {
    for (const model of mistralModels()) out.push({ provider: "mistral", model });
  }
  return out;
}

// P181d: the backup chain with the breaker applied. Healthy models first (Gemini
// by recent success rate unless the caller gave its own list, then Mistral);
// models in their 6 h skip window are tried only when all of those failed, so
// the breaker saves the waiting but never removes a model that could answer.
// No state (read failed) or nothing to reorder = callBackups exactly as before.
async function callBackupsRouted(
  req: AnthropicMessagesRequest,
  fallback: boolean,
  signal?: AbortSignal,
  geminiModelList?: string[],
  geminiModelTimeoutMs?: number,
  exclude: readonly LlmProvider[] = [],
): Promise<Response> {
  const state = await loadRouteState();
  if (!state || state.length === 0) {
    return callBackups(req, fallback, signal, geminiModelList, geminiModelTimeoutMs, undefined, exclude);
  }
  const plan = orderCandidates(backupCandidates(geminiModelList, exclude), state, Date.now(), {
    keepGeminiOrder: !!(geminiModelList && geminiModelList.length),
  });
  if (plan.allSkipped || plan.primary.length === 0) {
    return callBackups(req, fallback, signal, geminiModelList, geminiModelTimeoutMs, undefined, exclude);
  }
  const first: BackupPick = { gemini: modelsOf(plan.primary, "gemini"), mistral: modelsOf(plan.primary, "mistral") };
  const rest: BackupPick = { gemini: modelsOf(plan.lastResort, "gemini"), mistral: modelsOf(plan.lastResort, "mistral") };
  console.log(
    "[llm] route gemini=" + (first.gemini.join(",") || "-") + " mistral=" + (first.mistral.join(",") || "-") +
      " skipped=" + (plan.lastResort.map((c) => c.model).join(",") || "-"),
  );
  if (rest.gemini.length + rest.mistral.length === 0) {
    return callBackups(req, fallback, signal, geminiModelList, geminiModelTimeoutMs, first, exclude);
  }
  let last: Response | null = null;
  let lastError: unknown = null;
  try {
    const res = await callBackups(req, fallback, signal, geminiModelList, geminiModelTimeoutMs, first, exclude);
    if (res.ok) return res;
    last = res;
  } catch (e) {
    if (isAbortError(e, signal)) throw e;
    lastError = e;
  }
  if (signal?.aborted) {
    if (last) return last;
    throw lastError;
  }
  console.log("[llm] route last_resort reason=healthy_models_failed");
  return callBackups(req, fallback, signal, geminiModelList, geminiModelTimeoutMs, rest, exclude);
}

async function callBackups(
  req: AnthropicMessagesRequest,
  fallback: boolean,
  signal?: AbortSignal,
  geminiModelList?: string[],
  geminiModelTimeoutMs?: number,
  pick?: BackupPick,
  exclude: readonly LlmProvider[] = [],
): Promise<Response> {
  // P181d: `pick` narrows / reorders the models of this pass; without it, as before.
  // P188: an excluded provider is never called, whichever path got here.
  const useGemini = geminiConfigured() && !exclude.includes("gemini") && (!pick || pick.gemini.length > 0);
  const useMistral = mistralConfigured() && !exclude.includes("mistral") && (!pick || pick.mistral.length > 0);
  let last: Response | null = null;
  let lastError: unknown = null;
  if (useGemini) {
    try {
      const res = await callGemini(req, fallback, signal, pick ? pick.gemini : geminiModelList, geminiModelTimeoutMs);
      if (res.ok) return res;
      last = res;
    } catch (e) {
      if (isAbortError(e, signal) || !useMistral) throw e;
      lastError = e;
    }
  }
  if (useMistral && !signal?.aborted) {
    console.log("[llm] provider=mistral reason=" + (useGemini ? "gemini_failed" : geminiConfigured() ? "gemini_skipped" : "no_gemini_key") +
      (last ? " gemini_status=" + last.status : lastError ? " gemini_error=" + String(lastError).slice(0, 80) : ""));
    return callMistral(req, fallback, signal, pick ? pick.mistral : undefined);
  }
  if (last) return last;
  if (lastError) throw lastError;
  throw new Error("missing_env:GEMINI_API_KEY");
}

/**
 * POST an Anthropic Messages request. Returns a Response exactly like
 * fetch(ANTHROPIC_URL) would, except that a credit/quota/outage failure (or
 * LLM_FORCE_PROVIDER=gemini|mistral) is served by the backup chain (Gemini,
 * then Mistral; P108) re-shaped as Anthropic JSON.
 */
export async function anthropicMessages(
  req: AnthropicMessagesRequest,
  signal?: AbortSignal,
  opts: LlmCallOptions = {},
): Promise<Response> {
  const gcap = opts.geminiModelTimeoutMs;
  const ex = opts.excludeProviders ?? [];
  const forced = forcedProvider();
  if (forced && ex.includes(forced)) {
    console.log("[llm] provider_excluded:" + forced + " reason=LLM_FORCE_PROVIDER");
    return new Response(JSON.stringify({ error: { message: "provider_excluded:" + forced } }), { status: 503 });
  }
  if (forced === "gemini") {
    console.log("[llm] provider=gemini reason=LLM_FORCE_PROVIDER");
    return callGemini(req, false, signal, undefined, gcap);
  }
  if (forced === "mistral") {
    console.log("[llm] provider=mistral reason=LLM_FORCE_PROVIDER");
    return callMistral(req, false, signal);
  }

  const apiKey = (Deno.env.get("ANTHROPIC_API_KEY") || "").trim();
  if (!apiKey) {
    if (forced !== "anthropic" && backupConfigured()) {
      console.log("[llm] provider=backup reason=missing_env:ANTHROPIC_API_KEY");
      return callBackupsRouted(req, true, signal, undefined, gcap, ex);
    }
    throw new Error("missing_env:ANTHROPIC_API_KEY");
  }

  // P181d: Claude in its skip window (credit / auth / 429 / 5xx in the last 6 h)
  // and at least one backup model outside its own window: the backups go first.
  // If they all fail, Claude is still tried below (it may be back), and when it
  // fails too the caller sees the backups' failure, as before.
  let tried: { res: Response | null; error: unknown } | null = null;
  if (forced !== "anthropic" && backupConfigured()) {
    const state = await loadRouteState();
    const now = Date.now();
    if (
      state && isSkipped({ provider: "anthropic", model: req.model }, state, now) &&
      backupCandidates(undefined, ex).some((c) => !isSkipped(c, state, now))
    ) {
      console.log("[llm] provider=backup reason=anthropic_skip_window");
      try {
        const r = await callBackupsRouted(req, true, signal, undefined, gcap, ex);
        if (r.ok) return r;
        tried = { res: r, error: null };
      } catch (e) {
        if (isAbortError(e, signal)) throw e;
        tried = { res: null, error: e };
      }
      if (signal?.aborted) {
        if (tried.res) return tried.res;
        throw tried.error;
      }
      console.log("[llm] provider=anthropic reason=backups_failed_last_resort");
    }
  }

  const t0 = Date.now();
  let res: Response;
  try {
    res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify(req),
      signal,
    });
  } catch (e) {
    const aborted = (e instanceof DOMException && e.name === "AbortError") || signal?.aborted;
    logCall({ ...anthropicRow(req.model, Date.now() - t0), error_class: aborted ? "timeout" : "network" });
    if (tried && tried.res && !aborted) return tried.res;
    if (aborted || forced === "anthropic" || !backupConfigured() || tried) throw e;
    console.log("[llm] provider=backup reason=anthropic_network:" + String(e).slice(0, 120));
    return callBackupsRouted(req, true, signal, undefined, gcap, ex);
  }
  const latency = Date.now() - t0;

  if (res.ok) {
    logAnthropicOk(res, req.model, latency);
    return res;
  }
  if (tried) {
    // The backups already ran and failed; do not walk them a second time.
    logAnthropicFailUnread(res, req.model, latency);
    return tried.res ?? res;
  }
  if (forced === "anthropic" || !backupConfigured()) {
    logAnthropicFailUnread(res, req.model, latency);
    return res;
  }

  const body = await res.text();
  logAnthropicFail(res.status, body, req.model, latency);
  if (!shouldFallback(res.status, body)) {
    // Re-wrap: the body was consumed to inspect it.
    return new Response(body, { status: res.status, headers: res.headers });
  }
  console.log("[llm] provider=backup reason=anthropic_http_" + res.status + " " + body.slice(0, 160).replace(/\s+/g, " "));
  return callBackupsRouted(req, true, signal, undefined, gcap, ex);
}
