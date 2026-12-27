import { describe, expect, it } from "vitest";
import { isAllowedEbirdPath } from "../../netlify/lib/ebirdRelayPath.js";
import {
  checklistCodes, COUNTIES, type Counts, dayPath, type Deps, nameKey, parentCode, readListRows, runEbirdLists, type SaveKind,
} from "../../supabase/functions/ebird-lists-refresh/lib";

type Reply = { status: number; text: string };
type Payload = Record<string, unknown>;
interface Request { base: string; path: string; at: number; timeoutMs: number }
interface Save { kind: SaveKind; payload: Payload; at: number; timeoutMs: number }

const STARTED_AT = "2026-12-27T10:00:00.123456+00:00";
const OTHER = "Someone Else";
const DAY = "2026-12-07";
const EE = "/product/lists/EE/2026/12/7?maxResults=200";
const county = (code: string) => `/product/lists/${code}/2026/12/7?maxResults=200`;
const view = (id: string) => `/product/checklist/view/${id}`;
const taxonomy = (...codes: string[]) => `/ref/taxonomy/ebird?fmt=json&species=${codes.join(",")}`;

const ok = (body: unknown): Reply => ({ status: 200, text: JSON.stringify(body) });
const http = (status: number, text = "secret reply text"): Reply => ({ status, text });
const BAD_PATH = http(400, "bad path");
const row = (subId: string, userDisplayName: string, numSpecies: unknown = 5) => ({ subId, userDisplayName, numSpecies });
const others = (n: number) => Array.from({ length: n }, (_, i) => row(`S9${String(i).padStart(5, "0")}`, OTHER));
const taxon = (speciesCode: string, category = "species", reportAs?: string, sciName = `Sci ${speciesCode}`) => ({ speciesCode, category, sciName, ...(reportAs ? { reportAs } : {}) });
const timeoutError = () => Object.assign(new Error("secret message"), { name: "TimeoutError" });

const ET_NAMES = { rocpig: "Kodutuvi", whiwag: "Linav\u00e4strik", whiwag3: "T\u00f5mmu-linav\u00e4strik", grswoo: "Suur-kirjur\u00e4hn" };

interface World {
  claim?: Payload;
  replies?: Record<string, Reply | Error | Array<Reply | Error>>; // a list gives one answer per request, the last one stays
  onGet?: (base: string, path: string) => Reply | undefined;
  onSave?: (kind: SaveKind, payload: Payload) => unknown;
  getMs?: number | ((path: string) => number);
  claimMs?: number;
  saveMs?: number;
  bases?: [string, string];
  sleepError?: Error;
  claimError?: Error;
}

function world(w: World) {
  let clock = 1_000_000;
  const start = clock;
  const requests: Request[] = [];
  const saves: Save[] = [];
  const logs: string[] = [];
  const steps: string[] = [];
  const queues = new Map(Object.entries(w.replies ?? {}).map(([path, r]) => [path, Array.isArray(r) ? [...r] : [r]]));
  const deps: Deps = {
    get: async (base, path, timeoutMs) => {
      requests.push({ base, path, at: clock - start, timeoutMs });
      steps.push(path);
      clock += typeof w.getMs === "function" ? w.getMs(path) : (w.getMs ?? 100);
      const special = w.onGet?.(base, path);
      if (special) return special;
      const queue = queues.get(path);
      if (!queue) return ok([]);
      const reply = queue.length > 1 ? queue.shift() : queue[0];
      if (reply instanceof Error) throw reply;
      return reply as Reply;
    },
    claim: async () => {
      clock += w.claimMs ?? 0;
      if (w.claimError) throw w.claimError;
      return { skip: false, startedAt: STARTED_AT, observers: ["mari maasikas"], days: [], lists: [], codes: [], ...w.claim };
    },
    save: async (kind, payload, timeoutMs) => {
      saves.push({ kind, payload, at: clock - start, timeoutMs });
      steps.push(kind);
      clock += w.saveMs ?? 0;
      return w.onSave?.(kind, payload) ?? {};
    },
    now: () => clock,
    sleep: async (ms) => {
      if (w.sleepError) throw w.sleepError;
      clock += ms;
    },
    etNames: ET_NAMES,
    bases: w.bases ?? ["primary", "main"],
    log: (message) => void logs.push(message),
  };
  const of = (kind: SaveKind) => saves.filter((s) => s.kind === kind).map((s) => s.payload);
  return { deps, requests, saves, logs, steps, of, paths: () => requests.map((r) => r.path) };
}

async function run(w: World) {
  const t = world(w);
  const result = (await runEbirdLists(t.deps)) as Counts;
  expect(t.of("finish")).toHaveLength(1);
  expect(t.saves[t.saves.length - 1].kind).toBe("finish");
  t.requests.forEach((r, i) => {
    expect(isAllowedEbirdPath(r.path)).toBe(true);
    expect(r.at).toBeLessThan(90_000);
    if (i > 0) expect(r.at - t.requests[i - 1].at).toBeGreaterThanOrEqual(2_000);
  });
  expect(result.requests).toBe(t.requests.length);
  const written = JSON.stringify([t.saves, t.logs, result]);
  for (const secret of [OTHER, "secret", "/product/"]) expect(written).not.toContain(secret);
  return { ...t, result };
}

describe("ebird lists: rules", () => {
  it("pins the 15 counties, since eBird answers a wrong code with an empty list", () => {
    expect(COUNTIES).toEqual([
      "EE-37", "EE-39", "EE-44", "EE-49", "EE-51", "EE-57", "EE-59", "EE-65", "EE-67", "EE-70", "EE-74", "EE-78", "EE-82", "EE-84", "EE-86",
    ]);
  });

  it("writes the day path without leading zeros", () => {
    expect(dayPath("EE-37", "2026-03-05")).toBe("/product/lists/EE-37/2026/3/5?maxResults=200");
  });

  it("normalises names", () => {
    expect(nameKey("  J\u00fcri \u00a0\t O\u0303UN ")).toBe("j\u00fcri \u00f5un");
    expect(nameKey("Ju\u0308ri")).toBe(nameKey("J\u00dcRI"));
  });

  it("reads subID when there is no subId, and refuses a wanted row without a proper id", () => {
    const wanted = new Set(["mari"]);
    expect(readListRows([{ subID: "S1234", userDisplayName: "Mari", numSpecies: "x" }], wanted)).toEqual([{ subId: "S1234", key: "mari", n: null }]);
    expect(() => readListRows([row("S12", "Mari")], wanted)).toThrow("bad reply");
    expect(readListRows([row("S12", OTHER)], wanted)).toEqual([]);
  });

  it("refuses list answers that could hide a checklist", () => {
    for (const reply of [{}, null, "x", [{ subId: "S1234" }], [null]]) expect(() => readListRows(reply, new Set())).toThrow("bad reply");
    expect(readListRows([], new Set())).toEqual([]);
  });

  it("takes checklist codes from obs only", () => {
    expect(checklistCodes({ numSpecies: 0, obs: [{ speciesCode: "a" }, { speciesCode: "b" }, { speciesCode: "a" }, {}] })).toEqual(["a", "b"]);
    expect(checklistCodes({ numSpecies: 9, obs: [] })).toEqual([]);
    for (const reply of [{}, [], null, { obs: {} }, { obs: [{}] }]) expect(() => checklistCodes(reply)).toThrow("bad reply");
  });

  it.each([
    ["species", null, "x"], ["issf", "p", "p"], ["form", "p", "p"], ["intergrade", "p", "p"], ["issf", null, undefined],
    ["domestic", "rocpig", "rocpig"], ["domestic", "mallar3", null], ["domestic", null, null],
    ["spuh", null, null], ["slash", null, null], ["hybrid", "p", null], ["other", "p", null],
  ])("category %s reported as %s counts as %s", (category, reportAs, expected) => {
    expect(parentCode({ speciesCode: "x", category, reportAs, sciName: "" })).toBe(expected);
  });
});

describe("ebird lists: days", () => {
  it("saves only the observers' checklists, with startedAt as the database gave it", async () => {
    const t = await run({
      claim: { observers: ["j\u00fcri \u00f5un", "mari maasikas"], days: [DAY] },
      replies: { [EE]: ok([row("S1001", " Ju\u0308ri \u00a0 O\u0303un", 12), row("S1002", "MARI  Maasikas", "x"), ...others(5)]) },
    });
    expect(t.of("day")).toEqual([{
      day: DAY, startedAt: STARTED_AT, capped: false,
      lists: [{ subId: "S1001", name: "j\u00fcri \u00f5un", n: 12 }, { subId: "S1002", name: "mari maasikas", n: null }],
    }]);
    expect(t.result).toMatchObject({ days: 1, splitDays: 0, requests: 1, fails: 0, stopped: null });
    expect(t.of("finish")).toEqual([{}]);
  });

  it("keeps the lists key for a day without any of them", async () => {
    const t = await run({ claim: { days: [DAY] }, replies: { [EE]: ok([]) } });
    expect(t.of("day")).toEqual([{ day: DAY, startedAt: STARTED_AT, capped: false, lists: [] }]);
  });

  it("does not split at 199 rows", async () => {
    const t = await run({ claim: { days: [DAY] }, replies: { [EE]: ok(others(199)) } });
    expect(t.paths()).toEqual([EE]);
  });

  it("splits at 200 rows into every county in order and merges without duplicates", async () => {
    const mine = row("S1001", "Mari Maasikas", 3);
    const t = await run({
      claim: { days: [DAY] },
      replies: { [EE]: ok([...others(199), mine]), [county("EE-37")]: ok([mine]), [county("EE-86")]: ok([row("S1002", "Mari Maasikas", 4)]) },
    });
    expect(t.paths()).toEqual([EE, ...COUNTIES.map(county)]);
    expect(t.of("day")).toEqual([{
      day: DAY, startedAt: STARTED_AT, capped: false,
      lists: [{ subId: "S1001", name: "mari maasikas", n: 3 }, { subId: "S1002", name: "mari maasikas", n: 4 }],
    }]);
    expect(t.result).toMatchObject({ splitDays: 1, cappedDays: 0, days: 1 });
  });

  it("marks the day capped when a county is full too", async () => {
    const t = await run({ claim: { days: [DAY] }, replies: { [EE]: ok(others(200)), [county("EE-37")]: ok(others(200)) } });
    expect(t.of("day")[0].capped).toBe(true);
    expect(t.result.cappedDays).toBe(1);
  });

  it.each([[44_900, true], [44_901, false]])("splits only with 45 s left (claim took %i ms)", async (claimMs, splits) => {
    const next = "/product/lists/EE/2026/12/6?maxResults=200";
    const t = await run({ claimMs, claim: { days: [DAY, "2026-12-06"] }, replies: { [EE]: ok(others(200)) } });
    expect(t.result.postponedDays).toBe(splits ? 0 : 1);
    expect(t.paths().includes(county("EE-37"))).toBe(splits);
    expect(t.of("fail")).toEqual([]);
    expect(t.paths()).toContain(next);
    expect(t.of("day").map((d) => d.day)).toEqual(splits ? [DAY, "2026-12-06"] : ["2026-12-06"]);
  });

  it("saves a fail for a split day that ran out of time, and ends quietly", async () => {
    const t = await run({ claim: { days: [DAY, "2026-12-06"] }, getMs: 9_000, replies: { [EE]: ok(others(200)) } });
    expect(t.of("fail")).toEqual([{ day: DAY, error: "out of time" }]);
    expect(t.of("day")).toEqual([]);
    expect(t.of("finish")).toEqual([{}]);
    expect(t.result.stopped).toBeNull();
  });

  it("ends quietly even when that fail is the third in a row", async () => {
    const t = await run({
      claim: { lists: ["S1001", "S1002"], days: [DAY] }, getMs: 9_000,
      replies: { [view("S1001")]: http(500), [view("S1002")]: http(500), [EE]: ok(others(200)) },
    });
    expect(t.of("fail")).toHaveLength(3);
    expect(t.of("finish")).toEqual([{}]);
  });

  it("stops reading a split day after a county error", async () => {
    const t = await run({ claim: { days: [DAY] }, replies: { [EE]: ok(others(200)), [county("EE-39")]: http(500) } });
    expect(t.paths()).toEqual([EE, county("EE-37"), county("EE-39")]);
    expect(t.of("fail")).toEqual([{ day: DAY, error: "HTTP 500" }]);
    expect(t.of("day")).toEqual([]);
    expect(t.logs).toEqual(["day: HTTP 500"]);
  });
});

describe("ebird lists: taxa", () => {
  const taxaOf = async (w: World) => {
    const t = await run(w);
    return { ...t, taxa: t.of("taxa").flatMap((p) => p.taxa as Payload[]) };
  };

  it("saves the live examples, asking for missing parents once", async () => {
    const t = await taxaOf({
      claim: { codes: ["rocpig1", "whiwag3", "y00611", "grswoo", "whiwag"] },
      replies: {
        [taxonomy("rocpig1", "whiwag3", "y00611", "grswoo", "whiwag")]: ok([
          taxon("rocpig1", "domestic", "rocpig", "Columba livia (Feral Pigeon)"), taxon("whiwag3", "issf", "whiwag", "Motacilla alba yarrellii"),
          taxon("y00611", "slash"), taxon("grswoo", "species", undefined, "Dendrocopos major"), taxon("whiwag", "species", undefined, "Motacilla alba"),
        ]),
        [taxonomy("rocpig")]: ok([taxon("rocpig", "species", undefined, "Columba livia")]),
      },
    });
    expect(t.taxa).toEqual([
      { code: "rocpig1", speciesCode: "rocpig", sciName: "Columba livia", names: ["Kodutuvi"] },
      { code: "whiwag3", speciesCode: "whiwag", sciName: "Motacilla alba", names: ["Linav\u00e4strik", "T\u00f5mmu-linav\u00e4strik"] },
      { code: "y00611", speciesCode: null, names: [] },
      { code: "grswoo", speciesCode: "grswoo", sciName: "Dendrocopos major", names: ["Suur-kirjur\u00e4hn"] },
      { code: "whiwag", speciesCode: "whiwag", sciName: "Motacilla alba", names: ["Linav\u00e4strik"] },
    ]);
    expect(t.result).toMatchObject({ requests: 2, taxa: 5, unknownCodes: 0 });
  });

  it("keeps a code eBird does not return for a later try, without sciName, and logs the code", async () => {
    const t = await taxaOf({ claim: { codes: ["gone1", "BAD code"] }, replies: { [taxonomy("gone1")]: ok([]) } });
    expect(t.taxa).toEqual([{ code: "gone1", speciesCode: "gone1", names: [] }, { code: "BAD code", speciesCode: "BAD code", names: [] }]);
    expect(t.taxa.some((x) => "sciName" in x)).toBe(false);
    expect(t.logs).toEqual(["taxonomy: eBird does not return BAD code", "taxonomy: eBird does not return gone1"]);
    expect(t.result.unknownCodes).toBe(2);
  });

  it("does the same without reportAs or when eBird does not return the parent", async () => {
    const t = await taxaOf({
      claim: { codes: ["aa1", "bb1"] },
      replies: { [taxonomy("aa1", "bb1")]: ok([taxon("aa1", "issf"), taxon("bb1", "form", "bb")]), [taxonomy("bb")]: ok([]) },
    });
    expect(t.taxa).toEqual([{ code: "aa1", speciesCode: "aa1", names: [] }, { code: "bb1", speciesCode: "bb1", names: [] }]);
  });

  it("does not take names from the object prototype", async () => {
    const t = await taxaOf({ claim: { codes: ["constructor"] }, replies: { [taxonomy("constructor")]: ok([taxon("constructor")]) } });
    expect(t.taxa[0].names).toEqual([]);
  });

  it("leaves only the dependent codes unsaved when the parent request fails", async () => {
    const t = await taxaOf({
      claim: { codes: ["whiwag3", "grswoo"] },
      replies: { [taxonomy("whiwag3", "grswoo")]: ok([taxon("whiwag3", "issf", "whiwag"), taxon("grswoo")]), [taxonomy("whiwag")]: http(500) },
    });
    expect(t.taxa.map((x) => x.code)).toEqual(["grswoo"]);
    expect(t.result).toMatchObject({ fails: 1, stopped: null });
    expect(t.of("fail")).toEqual([]);
  });

  it("does the same when the parent request does not fit", async () => {
    const t = await taxaOf({
      claimMs: 88_500, claim: { codes: ["whiwag3", "grswoo"] },
      replies: { [taxonomy("whiwag3", "grswoo")]: ok([taxon("whiwag3", "issf", "whiwag"), taxon("grswoo")]) },
    });
    expect(t.taxa.map((x) => x.code)).toEqual(["grswoo"]);
    expect(t.result).toMatchObject({ requests: 1, fails: 0, stopped: null });
  });

  it("asks for 100 codes at a time and skips a save with nothing in it", async () => {
    const codes = Array.from({ length: 150 }, (_, i) => `c${i}`);
    const t = await taxaOf({ claim: { codes }, onGet: (_b, path) => (path === taxonomy(...codes.slice(0, 100)) ? http(500) : undefined) });
    expect(t.paths()).toEqual([taxonomy(...codes.slice(0, 100)), taxonomy(...codes.slice(100))]);
    expect(t.of("taxa")).toHaveLength(1);
  });

  it("does not ask for a code twice in one run, not even after a failure", async () => {
    const t = await taxaOf({
      claim: { codes: ["aa", "whiwag3"], lists: ["S1001"] },
      replies: {
        [taxonomy("aa", "whiwag3")]: ok([taxon("aa"), taxon("whiwag3", "issf", "whiwag")]), [taxonomy("whiwag")]: ok([taxon("whiwag")]),
        [view("S1001")]: ok({ obs: [{ speciesCode: "aa" }, { speciesCode: "whiwag" }] }),
      },
      onSave: (kind) => (kind === "checklist" ? { codes: ["aa", "whiwag"] } : {}),
    });
    expect(t.paths()).toEqual([taxonomy("aa", "whiwag3"), taxonomy("whiwag"), view("S1001")]);
    expect(t.taxa.map((x) => x.code)).toEqual(["aa", "whiwag3", "whiwag"]);
  });
});

describe("ebird lists: errors", () => {
  it.each([403, 418, 429])("stops at once on %i and blocks for 30 minutes", async (status) => {
    const t = await run({ claim: { lists: ["S1001", "S1002"], days: [DAY] }, replies: { [view("S1001")]: http(status) } });
    expect(t.requests).toHaveLength(1);
    expect(t.of("fail")).toEqual([]);
    expect(t.of("finish")).toEqual([{ blockedMinutes: 30, error: `eBird HTTP ${status}` }]);
    expect(t.result.stopped).toBe(`eBird HTTP ${status}`);
  });

  it("does not fail the day when blocked in the middle of a split", async () => {
    const t = await run({ claim: { days: [DAY] }, replies: { [EE]: ok(others(200)), [county("EE-44")]: http(429) } });
    expect(t.requests).toHaveLength(4);
    expect(t.saves.map((s) => s.kind)).toEqual(["finish"]);
    expect(t.of("finish")[0].blockedMinutes).toBe(30);
  });

  it("switches to the main relay on 'bad path' for the rest of the run", async () => {
    const t = await run({ claim: { days: [DAY, "2026-12-06"] }, onGet: (base) => (base === "primary" ? BAD_PATH : undefined) });
    expect(t.requests.map((r) => r.base)).toEqual(["primary", "main", "main"]);
    expect(t.requests[1].path).toBe(EE);
    expect(t.result).toMatchObject({ switched: true, days: 2, fails: 0, stopped: null });
  });

  it("treats any other 400 as an ordinary failure", async () => {
    const t = await run({ claim: { days: [DAY] }, replies: { [EE]: http(400, "bad path\n") } });
    expect(t.result.switched).toBe(false);
    expect(t.of("fail")).toEqual([{ day: DAY, error: "HTTP 400" }]);
  });

  it.each([[["primary", "main"], 2], [["main", "main"], 1]] as Array<[[string, string], number]>)("ends when %j all refuse the path", async (bases, requests) => {
    const t = await run({ bases, claim: { days: [DAY, "2026-12-06"] }, onGet: () => BAD_PATH });
    expect(t.requests).toHaveLength(requests);
    expect(t.saves.map((s) => s.kind)).toEqual(["finish"]);
    expect(t.of("finish")).toEqual([{ error: "bad path" }]);
  });

  it("does not start the retry after 90 s", async () => {
    const t = await run({ claimMs: 88_500, claim: { days: [DAY] }, onGet: () => BAD_PATH });
    expect(t.requests).toHaveLength(1);
    expect(t.of("finish")).toEqual([{}]);
    expect(t.of("fail")).toEqual([]);
  });

  it("ends on 401 without a block or a fail", async () => {
    const t = await run({ claim: { days: [DAY, "2026-12-06"] }, replies: { [EE]: http(401) } });
    expect(t.saves.map((s) => s.kind)).toEqual(["finish"]);
    expect(t.of("finish")).toEqual([{ error: "HTTP 401" }]);
  });

  it.each([
    [http(500), "HTTP 500"], [http(504), "HTTP 504"], [http(200, "<html>secret"), "bad reply"], [ok({ secret: 1 }), "bad reply"],
    [timeoutError(), "timeout"], [new TypeError("secret message"), "network"],
  ] as Array<[Reply | Error, string]>)("saves a fail and goes on (%#)", async (reply, error) => {
    const t = await run({
      claim: { lists: ["S1001"], days: [DAY, "2026-12-06"] }, replies: { [view("S1001")]: reply, [EE]: reply },
    });
    expect(t.of("fail")).toEqual([{ subId: "S1001", error }, { day: DAY, error }]);
    expect(t.of("checklist")).toEqual([]);
    expect(t.of("day").map((d) => d.day)).toEqual(["2026-12-06"]);
    expect(t.of("finish")).toEqual([{}]);
  });

  it("stops after three failures in a row", async () => {
    const lists = ["S1001", "S1002", "S1003", "S1004"];
    const t = await run({ claim: { lists }, onGet: () => http(500) });
    expect(t.requests).toHaveLength(3);
    expect(t.of("fail")).toHaveLength(3);
    expect(t.of("finish")).toEqual([{ error: "3 failures in a row, last: HTTP 500" }]);
  });

  it("starts counting again after a success", async () => {
    const lists = ["S1001", "S1002", "S1003", "S1004", "S1005"];
    const t = await run({ claim: { lists }, onGet: (_b, path) => (path === view("S1003") ? ok({ obs: [] }) : http(500)) });
    expect(t.requests).toHaveLength(5);
    expect(t.of("checklist")).toEqual([{ subId: "S1003", codes: [] }]);
    expect(t.result).toMatchObject({ fails: 4, stopped: null });
  });

  it("turns a failed save into a fail, and ends when that cannot be saved either", async () => {
    const broken = (kinds: SaveKind[]) => (kind: SaveKind) => {
      if (kinds.includes(kind)) throw new Error("secret message");
      return {};
    };
    const once = await run({ claim: { days: [DAY] }, onSave: broken(["day"]) });
    expect(once.of("fail")).toEqual([{ day: DAY, error: "save failed" }]);
    expect(once.of("finish")).toEqual([{}]);
    const twice = await run({ claim: { days: [DAY, "2026-12-06"] }, onSave: broken(["day", "fail"]) });
    expect(twice.requests).toHaveLength(1);
    expect(twice.of("finish")).toEqual([{ error: "save failed" }]);
    const finish = await run({ claim: { days: [DAY] }, onSave: broken(["finish"]) });
    expect(finish.logs).toEqual(["finish: save failed"]);
    expect(finish.result.days).toBe(1);
  });

  it("finishes once after an unexpected exception, without its message", async () => {
    const t = await run({ claim: { days: [DAY, "2026-12-06"] }, sleepError: new RangeError("secret message") });
    expect(t.of("finish")).toEqual([{ error: "unexpected error (RangeError)" }]);
  });

  it("never finishes a run it did not claim", async () => {
    const skipped = world({ claim: { skip: true, days: [DAY] } });
    expect(await runEbirdLists(skipped.deps)).toEqual({ skip: true });
    const failed = world({ claimError: new Error("no") });
    await expect(runEbirdLists(failed.deps)).rejects.toThrow();
    expect([...skipped.steps, ...failed.steps]).toEqual([]);
  });
});

describe("ebird lists: order and time", () => {
  it("does codes, checklists and their codes, then each day with its checklists and codes", async () => {
    const newCodes: Record<string, string[]> = { S1001: ["bb"], S1002: ["cc"], S1003: ["dd"] };
    const t = await run({
      claim: { codes: ["aa"], lists: ["S1001", "S1002"], days: [DAY, "2026-12-06"] },
      onGet: (_b, path) => (path.startsWith("/product/checklist") ? ok({ obs: [{ speciesCode: "zz" }] }) : undefined),
      onSave: (kind, p) => {
        if (kind === "day" && p.day === DAY) return { lists: ["S1003"] };
        return kind === "checklist" ? { codes: newCodes[String(p.subId)] } : {};
      },
    });
    expect(t.steps).toEqual([
      taxonomy("aa"), "taxa",
      view("S1001"), "checklist", view("S1002"), "checklist", taxonomy("bb", "cc"), "taxa",
      EE, "day", view("S1003"), "checklist", taxonomy("dd"), "taxa",
      "/product/lists/EE/2026/12/6?maxResults=200", "day", "finish",
    ]);
  });

  it("starts requests 2 s apart, counted from their starts", async () => {
    const lists = ["S1001", "S1002", "S1003"];
    const fast = await run({ claim: { lists }, getMs: 100, onGet: () => ok({ obs: [] }) });
    expect(fast.requests.map((r) => r.at)).toEqual([0, 2_000, 4_000]);
    const slow = await run({ claim: { lists }, getMs: 5_000, onGet: () => ok({ obs: [] }) });
    expect(slow.requests.map((r) => r.at)).toEqual([0, 5_000, 10_000]);
  });

  it.each([[87_999, 2], [88_000, 1]])("counts from before the claim and starts nothing at 90 s (claim took %i ms)", async (claimMs, requests) => {
    const t = await run({ claimMs, claim: { lists: ["S1001", "S1002"] }, onGet: () => ok({ obs: [] }) });
    expect(t.requests).toHaveLength(requests);
    expect(t.of("fail")).toEqual([]);
    expect(t.result).toMatchObject({ stopped: null, ms: t.saves[t.saves.length - 1].at });
  });

  it("keeps the last saves short enough for finish to end before the lease", async () => {
    const t = await run({
      claimMs: 89_990, claim: { days: [DAY] }, getMs: 11_000, saveMs: 5_000,
      onSave: (kind) => { if (kind === "day") throw new Error("secret message"); },
    });
    expect(t.requests[0].timeoutMs).toBe(11_000);
    expect(t.saves.map((s) => [s.kind, s.timeoutMs])).toEqual([["day", 5_000], ["fail", 4_010], ["finish", 5_000]]);
  });
});
