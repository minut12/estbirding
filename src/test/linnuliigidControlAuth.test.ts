// P244: linnuliigid-control must refuse everyone when its key is not set on the server.
import { afterEach, describe, expect, it, vi } from "vitest";
import { captureConsole, freshSnapshotRows, loadEdgeFunction, type EdgeRuntime } from "./fixtures/edgeRuntime";

const CONTROL_KEY = "fake-control-Jm4Xs6Fv1";
const ENV = { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "fake-service-role" };

async function load(controlKey: string | null): Promise<EdgeRuntime> {
  captureConsole();
  const fn = await loadEdgeFunction("linnuliigid-control", controlKey === null ? ENV : { ...ENV, LINNULIIGID_CONTROL_KEY: controlKey });
  fn.db.rows = freshSnapshotRows();
  return fn;
}

function request(method: string, headers: Record<string, string> = {}, action = "force_stop"): Request {
  const body = method === "POST" ? JSON.stringify({ action }) : undefined;
  return new Request("https://edge.test/linnuliigid-control", { method, headers, body });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("linnuliigid-control", () => {
  it.each([
    ["key not set, no header", null, undefined],
    ["key not set, empty header", null, ""],
    ["key not set, the word undefined", null, "undefined"],
    ["key not set, some key", null, CONTROL_KEY],
    ["key empty, no header", "", undefined],
    ["key empty, empty header", "", ""],
    ["key empty, some key", "", CONTROL_KEY],
    ["no header", CONTROL_KEY, undefined],
    ["empty header", CONTROL_KEY, ""],
    ["wrong key", CONTROL_KEY, "fake-wrong"],
    ["start of the key", CONTROL_KEY, CONTROL_KEY.slice(0, -1)],
  ])("refuses: %s", async (_name, serverKey, header) => {
    const fn = await load(serverKey);
    const res = await fn.handler(request("POST", header === undefined ? {} : { "x-control-key": header }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "invalid_control_key" });
    expect(fn.createClient).not.toHaveBeenCalled();
  });

  it.each([["force_stop", 200], ["force_advance", 200], ["other", 400]])("right key: %s -> %i", async (action, status) => {
    const fn = await load(CONTROL_KEY);
    const res = await fn.handler(request("POST", { "x-control-key": CONTROL_KEY }, action));
    expect(res.status).toBe(status);
    expect(fn.createClient).toHaveBeenCalledTimes(1);
    expect(fn.db.calls.filter((call) => call.op === "update")).toHaveLength(status === 200 ? 1 : 0);
  });

  it.each([["OPTIONS", 200], ["GET", 405]])("%s -> %i without a database client", async (method, status) => {
    const fn = await load(null);
    const res = await fn.handler(request(method));
    expect(res.status).toBe(status);
    expect(fn.createClient).not.toHaveBeenCalled();
  });
});
