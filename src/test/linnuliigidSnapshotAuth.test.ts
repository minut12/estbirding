// P244a: who may write through linnuliigid-snapshot. Log only: every request goes on as before.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureConsole, freshSnapshotRows, loadEdgeFunction, writeAuthLines, WRITE_AUTH_PREFIX, type EdgeRuntime,
} from "./fixtures/edgeRuntime";

const REFRESH_KEY = "fake-refresh-Zq8Wn3Kd7";
const PUBLISH_TOKEN = "fake-publish-Hc5Tg2Yp9";
const ENV = {
  SUPABASE_URL: "https://db.test",
  SUPABASE_SERVICE_ROLE_KEY: "fake-service-role",
  PUBLISH_TOKEN,
  LINNULIIGID_REFRESH_KEY: REFRESH_KEY,
};
const UPDATE_REFUSED = { message: "fake update refused" };

let fn: EdgeRuntime;
let logs: string[];

function send(method: string, query: string, body?: string, headers: Record<string, string> = {}) {
  const req = new Request(`https://edge.test/linnuliigid-snapshot${query}`, { method, body, headers });
  return fn.handler(req);
}

async function load(env: Record<string, string>) {
  fn = await loadEdgeFunction("linnuliigid-snapshot", env);
  fn.db.rows = freshSnapshotRows();
}

function resetCalls() {
  fn.db.calls.length = 0;
  fn.db.updateError = null;
  fn.env.set("LINNULIIGID_REFRESH_KEY", REFRESH_KEY);
  fn.createClient.mockClear();
  fn.fetch.mockClear();
  logs = captureConsole();
}

beforeAll(() => load(ENV));
beforeEach(resetCalls);
afterEach(() => { vi.restoreAllMocks(); });
afterAll(() => { vi.unstubAllGlobals(); });

type WriteRow = { name: string; method: string; query: string; body?: string; action: string; status: number; mode: string };

// status and mode are what the function answered before P244.
// A forced refresh is stopped by a fake database error at its first update, so no test runs a whole refresh.
const WRITES: WriteRow[] = [
  { name: "GET rebuild=1", method: "GET", query: "?rebuild=1", action: "rebuild", status: 200, mode: "rebuild" },
  { name: "GET meta=1&rebuild=1", method: "GET", query: "?meta=1&rebuild=1", action: "rebuild", status: 200, mode: "rebuild" },
  { name: "GET publish=1&rebuild=1", method: "GET", query: "?publish=1&rebuild=1", action: "rebuild", status: 200, mode: "rebuild" },
  { name: "POST rebuild=1", method: "POST", query: "?rebuild=1", body: '{"action":"skip"}', action: "rebuild", status: 200, mode: "rebuild" },
  { name: "POST action rebuild", method: "POST", query: "", body: '{"action":"rebuild"}', action: "rebuild", status: 200, mode: "rebuild" },
  { name: "POST empty body", method: "POST", query: "", action: "rebuild", status: 200, mode: "rebuild" },
  { name: "POST broken JSON", method: "POST", query: "", body: '{"action":"start_re', action: "rebuild", status: 200, mode: "rebuild" },
  { name: "POST {}", method: "POST", query: "", body: "{}", action: "rebuild", status: 200, mode: "rebuild" },
  { name: "POST null", method: "POST", query: "", body: "null", action: "rebuild", status: 500, mode: "error" },
  { name: "POST skip", method: "POST", query: "", body: '{"action":"skip","index":1}', action: "skip", status: 200, mode: "snapshot" },
  { name: "POST force_advance", method: "POST", query: "", body: '{"action":"force_advance","toIndex":1}', action: "force_advance", status: 200, mode: "snapshot" },
  { name: "POST force_takeover", method: "POST", query: "", body: '{"action":"force_takeover"}', action: "force_takeover", status: 200, mode: "snapshot" },
  { name: "POST unknown action", method: "POST", query: "", body: '{"action":"drop_all"}', action: "unknown", status: 400, mode: "snapshot" },
  { name: "POST action that is not text", method: "POST", query: "", body: '{"action":{"a":1}}', action: "unknown", status: 400, mode: "snapshot" },
  { name: "POST start_refresh", method: "POST", query: "", body: '{"action":"start_refresh"}', action: "start_refresh", status: 429, mode: "snapshot" },
  { name: "POST START_REFRESH", method: "POST", query: "", body: '{"action":"START_REFRESH"}', action: "start_refresh", status: 429, mode: "snapshot" },
  { name: "POST start_refresh + force", method: "POST", query: "", body: '{"action":"start_refresh","force":true}', action: "start_refresh", status: 500, mode: "error" },
  { name: "POST start_index (maps)", method: "POST", query: "", body: '{"start_index":0,"force":false}', action: "start_index", status: 429, mode: "snapshot" },
  { name: "POST start_index + force (maps)", method: "POST", query: "", body: '{"start_index":0,"force":true}', action: "start_index", status: 500, mode: "error" },
];

type Caller = { name: string; authorization?: string; secret?: string | null; allowed: boolean; token: string };

// secret: undefined = the normal server secret, null = not set on the server.
const CALLERS: Caller[] = [
  { name: "no header", allowed: false, token: "none" },
  { name: "wrong key", authorization: "Bearer fake-wrong", allowed: false, token: "other" },
  { name: "a JWT (what the maps send)", authorization: "Bearer eyJfake.eyJfake.fake", allowed: false, token: "jwt" },
  { name: "Basic with the right key", authorization: `Basic ${REFRESH_KEY}`, allowed: false, token: "not_bearer" },
  { name: "right key", authorization: `Bearer ${REFRESH_KEY}`, allowed: true, token: "other" },
  { name: "right key, lower-case bearer", authorization: `bearer ${REFRESH_KEY}`, allowed: true, token: "other" },
  { name: "secret not set, right key", authorization: `Bearer ${REFRESH_KEY}`, secret: null, allowed: false, token: "other" },
  { name: "secret not set, no header", secret: null, allowed: false, token: "none" },
  { name: "secret not set, 'Bearer '", authorization: "Bearer ", secret: null, allowed: false, token: "none" },
  { name: "secret not set, 'Bearer undefined'", authorization: "Bearer undefined", secret: null, allowed: false, token: "other" },
  { name: "secret empty, right key", authorization: `Bearer ${REFRESH_KEY}`, secret: "", allowed: false, token: "other" },
  { name: "secret empty, 'Bearer '", authorization: "Bearer ", secret: "", allowed: false, token: "none" },
];

function applyCaller(caller: Caller): Record<string, string> {
  if (caller.secret === null) fn.env.delete("LINNULIIGID_REFRESH_KEY");
  else if (caller.secret !== undefined) fn.env.set("LINNULIIGID_REFRESH_KEY", caller.secret);
  return caller.authorization === undefined ? {} : { authorization: caller.authorization };
}

describe.each(WRITES)("write: $name", (row) => {
  it.each(CALLERS)("$name", async (caller) => {
    const headers = applyCaller(caller);
    if (row.status === 500) fn.db.updateError = UPDATE_REFUSED;

    const res = await send(row.method, row.query, row.body, headers);

    expect(res.status).toBe(row.status);
    expect(res.headers.get("X-EstBirding-Mode")).toBe(row.mode);
    expect(fn.createClient).toHaveBeenCalledTimes(1);
    // A body of null has always crashed (500) just before the first read.
    expect(fn.db.calls.length > 0).toBe(row.body !== "null");
    const expected = {
      result: caller.allowed ? "allowed" : "refused", method: row.method, action: row.action, token: caller.token,
    };
    expect(writeAuthLines(logs)).toEqual([WRITE_AUTH_PREFIX + JSON.stringify(expected)]);
  });
});

describe("a forced start_refresh", () => {
  it("with the right key gets past the cooldown and starts the run", async () => {
    fn.db.updateError = UPDATE_REFUSED;
    const headers = { authorization: `Bearer ${REFRESH_KEY}` };
    const res = await send("POST", "", '{"action":"start_refresh","force":true}', headers);
    expect(await res.json()).toMatchObject({ ok: false, error: UPDATE_REFUSED.message });
    const updates = fn.db.calls.filter((call) => call.op === "update");
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ table: "linnuliigid_snapshot", payload: { status: "running", progress_done: 0 } });
  });
});

type OpenRow = { name: string; method: string; query: string; body?: string; status: number; mode: string | null; db: boolean };

const OPEN: OpenRow[] = [
  { name: "OPTIONS", method: "OPTIONS", query: "", status: 204, mode: null, db: false },
  { name: "OPTIONS rebuild=1", method: "OPTIONS", query: "?rebuild=1", status: 204, mode: null, db: false },
  { name: "ping=1", method: "GET", query: "?ping=1", status: 200, mode: "ping", db: false },
  { name: "mode=ping", method: "GET", query: "?mode=ping", status: 200, mode: "ping", db: false },
  { name: "GET", method: "GET", query: "", status: 200, mode: "snapshot", db: true },
  { name: "GET rebuild=0", method: "GET", query: "?rebuild=0", status: 200, mode: "snapshot", db: true },
  { name: "GET meta=1", method: "GET", query: "?meta=1", status: 200, mode: "meta", db: true },
  { name: "HEAD", method: "HEAD", query: "", status: 200, mode: "snapshot", db: true },
  { name: "HEAD rebuild=1", method: "HEAD", query: "?rebuild=1", status: 200, mode: "snapshot", db: true },
  { name: "GET mode=elurikkus_species", method: "GET", query: "?mode=elurikkus_species&text=kuldnokk", status: 200, mode: "elurikkus_species", db: false },
  { name: "POST mode=elurikkus_species", method: "POST", query: "?mode=elurikkus_species", body: "{}", status: 405, mode: "elurikkus_species", db: false },
  { name: "PUT", method: "PUT", query: "", body: "{}", status: 405, mode: "error", db: true },
  { name: "DELETE", method: "DELETE", query: "?rebuild=1", status: 405, mode: "error", db: true },
];

describe.each(OPEN)("open: $name", (row) => {
  it.each(CALLERS)("$name", async (caller) => {
    const res = await send(row.method, row.query, row.body, applyCaller(caller));
    expect(res.status).toBe(row.status);
    expect(res.headers.get("X-EstBirding-Mode")).toBe(row.mode);
    expect(fn.createClient).toHaveBeenCalledTimes(row.db ? 1 : 0);
    expect(fn.db.calls.filter((call) => call.op !== "select")).toEqual([]);
    expect(fn.fetch).toHaveBeenCalledTimes(row.mode === "elurikkus_species" && row.method === "GET" ? 1 : 0);
    expect(writeAuthLines(logs)).toEqual([]);
  });
});

type PublishRow = { name: string; headers: Record<string, string>; status: number };

const PUBLISH_REFUSED: PublishRow[] = [
  { name: "no token", headers: {}, status: 401 },
  { name: "wrong token", headers: { "x-publish-token": "fake-wrong" }, status: 401 },
  { name: "the refresh key as bearer only", headers: { authorization: `Bearer ${REFRESH_KEY}` }, status: 401 },
  { name: "the refresh key as publish token", headers: { "x-publish-token": REFRESH_KEY }, status: 401 },
];
const PUBLISH: PublishRow[] = [
  ...PUBLISH_REFUSED,
  { name: "right token", headers: { "x-publish-token": PUBLISH_TOKEN }, status: 200 },
];

async function expectPublish(query: string, row: PublishRow) {
  const res = await send("POST", query, '{"points_json":{}}', row.headers);
  expect(res.status).toBe(row.status);
  expect(await res.json()).toMatchObject(row.status === 200 ? { ok: true, action: "publish" } : { ok: false, error: "unauthorized_publish" });
  expect(fn.db.calls.filter((call) => call.op === "update")).toHaveLength(row.status === 200 ? 1 : 0);
  expect(writeAuthLines(logs)).toEqual([]);
}

describe.each(["?publish=1", "?publish=1&rebuild=1"])("publish keeps its own token: POST %s", (query) => {
  it.each(PUBLISH)("$name", (row) => expectPublish(query, row));

  it.each(PUBLISH)("$name, refresh key not set on the server", async (row) => {
    fn.env.delete("LINNULIIGID_REFRESH_KEY");
    await expectPublish(query, row);
  });
});

describe("publish without PUBLISH_TOKEN on the server", () => {
  beforeAll(() => load({ ...ENV, PUBLISH_TOKEN: "" }));
  afterAll(() => load(ENV));

  it.each([...PUBLISH_REFUSED, { name: "empty token", headers: { "x-publish-token": "" }, status: 401 }])(
    "$name", (row) => expectPublish("?publish=1", row),
  );
});
