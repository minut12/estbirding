// P244: no key may reach the log of linnuliigid-snapshot or linnuliigid-control.
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureConsole, freshSnapshotRows, loadEdgeFunction, writeAuthLines, WRITE_AUTH_PREFIX, type EdgeRuntime,
} from "./fixtures/edgeRuntime";

// The public start of a key ("sb_secret") is also a label, so only the rest is searched for.
type FakeKey = { name: string; value: string; publicPrefix: string };

const JWT: FakeKey = { name: "JWT", value: "eyJQx7Zt.Wq3Lk9Vn2Rb5.Hy8Gd4Mc6", publicPrefix: "eyJ" };
const SECRET: FakeKey = { name: "sb_secret", value: "sb_secret_Tj6Xw1Pf8Ks4Zv", publicPrefix: "sb_secret_" };
const RANDOM: FakeKey = { name: "random", value: "Nb7Yq2Uh5Ec9Rm3Dg", publicPrefix: "" };
const KEYS = [JWT, SECRET, RANDOM];

const SERVER_KEYS: FakeKey[] = [
  { name: "service role", value: "Vf3Kz8Bw6Lp1Xj", publicPrefix: "" },
  { name: "publish token", value: "Gs9Ct4Hn7Qd2Wy", publicPrefix: "" },
  { name: "control key", value: "Mx5Rv1Jb8Tk3Fz", publicPrefix: "" },
];
const [SERVICE_ROLE, PUBLISH, CONTROL] = SERVER_KEYS.map((key) => key.value);

const WINDOW = 6;
const HASH_WINDOW = 12;

function windows(text: string, size: number): string[] {
  return Array.from({ length: Math.max(0, text.length - size + 1) }, (_v, i) => text.slice(i, i + size));
}

function traces(key: FakeKey): string[] {
  const parts = windows(key.value.slice(key.publicPrefix.length), WINDOW);
  const hashes = (["hex", "base64", "base64url"] as const).flatMap((encoding) =>
    windows(createHash("sha256").update(key.value).digest(encoding), HASH_WINDOW));
  const encoded = windows(Buffer.from(key.value).toString("base64").replace(/=+$/, ""), HASH_WINDOW);
  return [...parts, ...hashes, ...encoded];
}

function leaks(output: string, keys: FakeKey[]): string[] {
  const haystack = output.toLowerCase();
  return keys.filter((key) => traces(key).some((part) => haystack.includes(part.toLowerCase()))).map((key) => key.name);
}

function expectCleanLog(lines: string[], keys: FakeKey[]) {
  const output = lines.join("\n");
  expect(leaks(output, [...keys, ...SERVER_KEYS])).toEqual([]);
  expect(output).not.toMatch(/\b(len|length|hash|sha256|digest)\b/i);
}

function expectWriteAuthShape(line: string) {
  expect(line.startsWith(WRITE_AUTH_PREFIX)).toBe(true);
  const fields = JSON.parse(line.slice(WRITE_AUTH_PREFIX.length)) as Record<string, string>;
  expect(Object.keys(fields)).toEqual(["result", "method", "action", "token"]);
  expect(["allowed", "refused"]).toContain(fields.result);
  expect(["GET", "POST"]).toContain(fields.method);
  expect(["start_refresh", "rebuild", "skip", "force_advance", "force_takeover", "start_index", "unknown"]).toContain(fields.action);
  expect(["none", "not_bearer", "jwt", "sb_secret", "sb_publishable", "other"]).toContain(fields.token);
}

async function load(name: string, refreshKey: string): Promise<EdgeRuntime> {
  const fn = await loadEdgeFunction(name, {
    SUPABASE_URL: "https://db.test",
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE,
    PUBLISH_TOKEN: PUBLISH,
    LINNULIIGID_CONTROL_KEY: CONTROL,
    LINNULIIGID_REFRESH_KEY: refreshKey,
  });
  fn.db.rows = freshSnapshotRows();
  return fn;
}

function keyHeaders(key: string): Record<string, string> {
  return { authorization: `Bearer ${key}`, apikey: key, "x-control-key": key, "x-publish-token": key };
}

function bodies(key: string): string[] {
  const extra = { reason: key, species: key, points_json: { [key]: key }, [key]: key };
  const actions = ["start_refresh", "rebuild", "skip", "force_advance", "force_takeover", "force_stop", key, ""];
  return [
    ...actions.map((action) => JSON.stringify({ ...extra, action })),
    JSON.stringify({ ...extra, action: { [key]: key } }),
    JSON.stringify({ ...extra, start_index: 0 }),
    `{"action":"${key}`,
    key,
  ];
}

function snapshotRequests(key: string, headers: Record<string, string>): Request[] {
  const url = "https://edge.test/linnuliigid-snapshot";
  const posts = ["", "?rebuild=1", "?publish=1"].flatMap((query) =>
    bodies(key).map((body) => new Request(url + query, { method: "POST", body, headers })));
  const gets = ["", "?rebuild=1", "?meta=1", "?ping=1", "?mode=elurikkus_species&text=kuldnokk"].map((query) =>
    new Request(url + query, { headers }));
  return [...posts, ...gets];
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the leak check itself", () => {
  it.each(KEYS)("finds a $name key, a part of it and its hash", (key) => {
    const hash = createHash("sha256").update(key.value).digest("hex");
    expect(leaks(`x ${key.value} y`, KEYS)).toEqual([key.name]);
    expect(leaks(`x ${key.value.slice(-WINDOW)} y`, KEYS)).toEqual([key.name]);
    expect(leaks(`x ${hash.slice(0, 16)} y`, KEYS)).toEqual([key.name]);
    expect(leaks('{"token":"sb_secret"} {"token":"jwt"}', KEYS)).toEqual([]);
  });
});

describe.each(KEYS)("linnuliigid-snapshot with a $name key", (key) => {
  it.each([
    ["as the right bearer", key.value, keyHeaders(key.value)],
    ["as a wrong bearer", "Pw4Ez7Sa1Oi6", keyHeaders(key.value)],
    ["as Basic", "Pw4Ez7Sa1Oi6", { ...keyHeaders(key.value), authorization: `Basic ${key.value}` }],
    ["without a scheme", "Pw4Ez7Sa1Oi6", { authorization: key.value }],
    ["only in the body", "Pw4Ez7Sa1Oi6", {}],
  ])("%s", async (_name, refreshKey, headers) => {
    const fn = await load("linnuliigid-snapshot", refreshKey);
    const lines = captureConsole();
    const serverKey = { name: "refresh key", value: refreshKey, publicPrefix: refreshKey === key.value ? key.publicPrefix : "" };
    for (const req of snapshotRequests(key.value, headers)) {
      const res = await fn.handler(req);
      if (res.status === 401) expect(leaks(await res.text(), [key, serverKey, ...SERVER_KEYS])).toEqual([]);
    }
    expect(writeAuthLines(lines)).toHaveLength(2 * bodies(key.value).length + 1);
    writeAuthLines(lines).forEach(expectWriteAuthShape);
    expectCleanLog(lines, [key, serverKey]);
  });

  it("during a whole forced refresh", async () => {
    const fn = await load("linnuliigid-snapshot", key.value);
    const lines = captureConsole();
    const body = JSON.stringify({ action: "start_refresh", force: true, reason: key.value, species: key.value });
    const res = await fn.handler(new Request("https://edge.test/f", { method: "POST", body, headers: keyHeaders(key.value) }));
    expect(res.status).toBe(200);
    expect(lines.some((line) => line.includes("[snap-final]"))).toBe(true);
    expectCleanLog(lines, [key]);
  });

  it("when the database fails", async () => {
    const fn = await load("linnuliigid-snapshot", key.value);
    fn.db.updateError = { message: "fake update refused" };
    const lines = captureConsole();
    for (const req of snapshotRequests(key.value, keyHeaders(key.value))) await fn.handler(req);
    const forced = JSON.stringify({ action: "start_refresh", force: true, reason: key.value, species: key.value });
    const res = await fn.handler(new Request("https://edge.test/f", { method: "POST", body: forced, headers: keyHeaders(key.value) }));
    expect(res.status).toBe(500);
    expect(lines.some((line) => line.includes("Snapshot error:"))).toBe(true);
    expectCleanLog(lines, [key]);
  });
});

describe.each(KEYS)("linnuliigid-control with a $name key", (key) => {
  it.each([["wrong", key.value], ["right", CONTROL]])("%s x-control-key", async (_name, controlHeader) => {
    const fn = await load("linnuliigid-control", key.value);
    const lines = captureConsole();
    const headers = { ...keyHeaders(key.value), "x-control-key": controlHeader };
    for (const body of bodies(key.value)) {
      const res = await fn.handler(new Request("https://edge.test/linnuliigid-control", { method: "POST", body, headers }));
      if (controlHeader === CONTROL) expect(res.status).not.toBe(401);
      else expect(await res.json()).toEqual({ error: "invalid_control_key" });
    }
    expectCleanLog(lines, [key]);
  });
});
