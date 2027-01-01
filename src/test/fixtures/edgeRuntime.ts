// P244: loads a REAL Edge Function file under vitest with a fake Deno, database and network.
import { vi } from "vitest";
import { inspect } from "node:util";

export type EdgeHandler = (req: Request) => Promise<Response>;
export type DbCall = { table: string; op: "select" | "update" | "upsert"; payload?: Record<string, unknown> };
type DbError = { message: string } | null;
type DbResult = { data: unknown; error: DbError };

type FakeDb = {
  calls: DbCall[];
  rows: Record<string, unknown>;
  updateError: DbError;
};

export type EdgeRuntime = {
  handler: EdgeHandler;
  env: Map<string, string>;
  db: FakeDb;
  createClient: ReturnType<typeof vi.fn>;
  fetch: ReturnType<typeof vi.fn>;
};

const SUPABASE_IMPORT = "https://esm.sh/@supabase/supabase-js@2";

// Every filter returns the same query; awaiting it, single() or maybeSingle() gives the result.
function makeQuery(result: DbResult) {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    single: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
    then: (ok: (r: DbResult) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, fail),
  };
  return query;
}

function makeClient(db: FakeDb) {
  return {
    from: (table: string) => ({
      select: () => {
        db.calls.push({ table, op: "select" });
        return makeQuery({ data: db.rows[table] ?? null, error: null });
      },
      update: (payload: Record<string, unknown>) => {
        db.calls.push({ table, op: "update", payload });
        return makeQuery({ data: db.rows[table] ?? null, error: db.updateError });
      },
      upsert: (payload: Record<string, unknown>) => {
        db.calls.push({ table, op: "upsert", payload });
        return makeQuery({ data: null, error: null });
      },
    }),
  };
}

export async function loadEdgeFunction(name: string, env: Record<string, string>): Promise<EdgeRuntime> {
  const db: FakeDb = { calls: [], rows: {}, updateError: null };
  const envMap = new Map(Object.entries(env));
  const createClient = vi.fn(() => makeClient(db));
  const fetchStub = vi.fn(() => Promise.resolve(new Response("", { status: 503 })));
  let handler: EdgeHandler | null = null;

  vi.resetModules();
  vi.doMock(SUPABASE_IMPORT, () => ({ createClient }));
  vi.stubGlobal("fetch", fetchStub);
  vi.stubGlobal("Deno", {
    env: { get: (key: string) => envMap.get(key) },
    serve: (fn: EdgeHandler) => { handler = fn; },
  });
  // A variable path keeps tsc out of the Deno file.
  const path = `../../../supabase/functions/${name}/index.ts`;
  await import(/* @vite-ignore */ path);
  if (!handler) throw new Error(`${name} did not call Deno.serve`);
  return { handler, env: envMap, db, createClient, fetch: fetchStub };
}

// Silences the console and returns everything written to it, one string per call.
export function captureConsole(): string[] {
  const lines: string[] = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map((a) => (typeof a === "string" ? a : inspect(a, { depth: 10 }))).join(" "));
    });
  }
  return lines;
}

// A finished, fresh snapshot: start_refresh gets 429 and a rebuild gets "cooldown".
export function freshSnapshotRows(): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    linnuliigid_snapshot: {
      id: 1, status: "ready", generated_at: now, heartbeat_at: now, running_started_at: now,
      progress_done: 1, progress_total: 1, points_json: {}, last_error: null,
    },
    snapshot_state: { key: "linnuliigid_2026", building: false, finished_at: now },
  };
}

export const WRITE_AUTH_PREFIX = "[linnuliigid-snapshot] write-auth ";

export function writeAuthLines(lines: string[]): string[] {
  return lines.filter((line) => line.includes("write-auth"));
}
