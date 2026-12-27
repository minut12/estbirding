// supabase/functions/ebird-lists-refresh/lib.ts
// The whole run without Deno or network, tested in src/test/ebirdListsLib.test.ts.
// Payloads are those of public.ebird_lists_claim() and public.ebird_lists_save().
//
// Error texts are fixed strings: a reply, a database message, a name or a URL never reaches a log, the database or an answer.

export const PACE_MS = 2_000; // between the starts of two requests
export const START_LIMIT_MS = 90_000; // no request starts at or after this
export const SPLIT_LATEST_MS = 45_000; // a day is split into counties only up to this moment
export const REQUEST_TIMEOUT_MS = 11_000;
export const DB_TIMEOUT_MS = 5_000;
export const SAVE_LIMIT_MS = 110_000; // finish still fits into the 115 s database lease after this
export const BLOCKED_MINUTES = 30;
export const MAX_FAILS_IN_ROW = 3;
export const LIST_LIMIT = 200;
export const TAXA_PER_REQUEST = 100;
export const COUNTIES: readonly string[] = [
  "EE-37", "EE-39", "EE-44", "EE-49", "EE-51", "EE-57", "EE-59", "EE-65", "EE-67", "EE-70", "EE-74", "EE-78", "EE-82", "EE-84", "EE-86",
];

const BLOCKED_STATUSES: readonly number[] = [403, 418, 429];
const CHECKLIST_ID = /^S\d{4,12}$/;
const TAXON_CODE = /^[a-z0-9]+$/;

export type SaveKind = "day" | "checklist" | "taxa" | "fail" | "finish";
type RequestType = "day" | "county" | "checklist" | "taxonomy";

export interface Deps {
  get(base: string, path: string, timeoutMs: number): Promise<{ status: number; text: string }>;
  claim(): Promise<unknown>;
  save(kind: SaveKind, payload: Record<string, unknown>, timeoutMs: number): Promise<unknown>;
  now(): number;
  sleep(ms: number): Promise<void>;
  etNames: Record<string, string>;
  bases: readonly [primary: string, main: string];
  log(message: string): void;
}

export interface Counts {
  requests: number;
  days: number;
  splitDays: number;
  cappedDays: number;
  postponedDays: number;
  checklists: number;
  taxa: number;
  unknownCodes: number; // codes eBird does not know
  fails: number;
  switched: boolean;
  stopped: string | null;
  ms: number;
}

export interface Taxon {
  speciesCode: string;
  category: string;
  reportAs: string | null;
  sciName: string;
}

export interface TaxonRow {
  code: string;
  speciesCode: string | null;
  sciName?: string;
  names: string[];
}

export interface ListRow {
  subId: string;
  key: string; // nameKey of the observer
  n: number | null;
}

// item: this day, checklist or taxonomy request failed. late: no time left. stop: the run ends with an error.
class RunError extends Error {
  constructor(readonly kind: "item" | "late" | "stop", readonly text: string, readonly blockedMinutes = 0) {
    super(text);
  }
}
const isKind = (e: unknown, kind: RunError["kind"]): e is RunError => e instanceof RunError && e.kind === kind;
const badReply = () => new RunError("item", "bad reply");

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

// ---- Pure rules ----

export function nameKey(name: string): string {
  return name.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

export function dayPath(region: string, day: string): string {
  const [y, m, d] = day.split("-");
  return `/product/lists/${region}/${y}/${Number(m)}/${Number(d)}?maxResults=${LIST_LIMIT}`;
}

// Rows of the wanted observers. Anything that could hide one of their checklists is an error, never an empty answer.
export function readListRows(reply: unknown, wanted: { has(key: string): boolean }): ListRow[] {
  if (!Array.isArray(reply)) throw badReply();
  const named = reply.filter(isRecord).filter((r) => typeof r.userDisplayName === "string");
  if (reply.length > 0 && named.length === 0) throw badReply();
  return named.filter((r) => wanted.has(nameKey(String(r.userDisplayName)))).map((r) => {
    const subId = r.subId ?? r.subID;
    if (typeof subId !== "string" || !CHECKLIST_ID.test(subId)) throw badReply();
    return { subId, key: nameKey(String(r.userDisplayName)), n: Number.isInteger(r.numSpecies) ? Number(r.numSpecies) : null };
  });
}

export function checklistCodes(reply: unknown): string[] {
  if (!isRecord(reply) || !Array.isArray(reply.obs)) throw badReply();
  const codes = strings(reply.obs.filter(isRecord).map((o) => o.speciesCode)).filter((c) => c !== "");
  if (reply.obs.length > 0 && codes.length === 0) throw badReply();
  return [...new Set(codes)];
}

export function readTaxa(reply: unknown): Taxon[] {
  if (!Array.isArray(reply)) throw badReply();
  return reply.map((t: unknown) => {
    if (!isRecord(t) || typeof t.speciesCode !== "string" || typeof t.category !== "string" || typeof t.sciName !== "string") throw badReply();
    return { speciesCode: t.speciesCode, category: t.category, reportAs: typeof t.reportAs === "string" ? t.reportAs : null, sciName: t.sciName };
  });
}

// The species a taxon counts as. null: not a species. undefined: it should have one, but eBird does not name it.
export function parentCode(t: Taxon): string | null | undefined {
  if (t.category === "species") return t.speciesCode;
  if (["issf", "form", "intergrade"].includes(t.category)) return t.reportAs || undefined;
  return t.category === "domestic" && t.reportAs === "rocpig" ? t.reportAs : null;
}

// taxa: null = eBird does not return this code, no entry = not read. The answer is null when something is not read.
export function taxonRow(code: string, taxa: ReadonlyMap<string, Taxon | null>, etNames: Record<string, string>): TaxonRow | null {
  const unresolved: TaxonRow = { code, speciesCode: code, names: [] }; // the database asks for it again after 7 days
  const own = taxa.get(code);
  if (own === undefined) return null;
  if (own === null) return unresolved;
  const parent = parentCode(own);
  if (parent === null) return { code, speciesCode: null, names: [] };
  if (parent === undefined) return unresolved;
  const species = taxa.get(parent);
  if (species === undefined) return null;
  if (species === null) return unresolved;
  const names = [parent, code].filter((c) => Object.prototype.hasOwnProperty.call(etNames, c)).map((c) => etNames[c]);
  return { code, speciesCode: parent, sciName: species.sciName, names: [...new Set(names)] };
}

// ---- The run ----

interface Run {
  deps: Deps;
  counts: Counts;
  startMs: number;
  lastStartMs: number;
  base: string;
  failsInRow: number;
  startedAt: unknown;
  observers: Map<string, string[]>; // nameKey -> names as the database has them
  asked: Set<string>;
  taxa: Map<string, Taxon | null>;
  handledCodes: Set<string>;
}

const elapsed = (run: Run) => run.deps.now() - run.startMs;

async function waitForTurn(run: Run): Promise<void> {
  for (;;) {
    const now = run.deps.now();
    const startAt = Math.max(now, run.lastStartMs + PACE_MS);
    if (startAt - run.startMs >= START_LIMIT_MS) throw new RunError("late", "out of time");
    if (startAt === now) return;
    await run.deps.sleep(startAt - now);
  }
}

async function send(run: Run, path: string): Promise<{ status: number; text: string }> {
  await waitForTurn(run);
  run.lastStartMs = run.deps.now();
  run.counts.requests++;
  try {
    return await run.deps.get(run.base, path, REQUEST_TIMEOUT_MS);
  } catch (e) {
    const name = e instanceof Error || isRecord(e) ? (e as { name?: unknown }).name : "";
    throw new RunError("item", name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
  }
}

// Production runs the release branch, whose relay may not know these paths yet; the main branch deploy does.
async function sendToEitherBase(run: Run, type: RequestType, path: string): Promise<{ status: number; text: string }> {
  const isBadPath = (r: { status: number; text: string }) => r.status === 400 && r.text === "bad path";
  const first = await send(run, path);
  if (!isBadPath(first)) return first;
  const main = run.deps.bases[1];
  if (run.base === main) throw new RunError("stop", "bad path");
  run.base = main;
  run.counts.switched = true;
  run.deps.log(`${type}: bad path, using the main branch relay`);
  const second = await send(run, path);
  if (isBadPath(second)) throw new RunError("stop", "bad path");
  return second;
}

async function request(run: Run, type: RequestType, path: string): Promise<unknown> {
  const { status, text } = await sendToEitherBase(run, type, path);
  if (BLOCKED_STATUSES.includes(status)) throw new RunError("stop", `eBird HTTP ${status}`, BLOCKED_MINUTES);
  if (status === 401) throw new RunError("stop", "HTTP 401");
  if (status !== 200) throw new RunError("item", `HTTP ${status}`);
  try {
    return JSON.parse(text);
  } catch {
    throw badReply();
  }
}

async function save(run: Run, kind: SaveKind, payload: Record<string, unknown>, failure: "item" | "stop" = "item"): Promise<Record<string, unknown>> {
  const timeoutMs = Math.min(DB_TIMEOUT_MS, Math.max(1_000, SAVE_LIMIT_MS - elapsed(run)));
  try {
    const answer = await run.deps.save(kind, payload, timeoutMs);
    return isRecord(answer) ? answer : {};
  } catch {
    throw new RunError(failure, "save failed");
  }
}

async function saveFail(run: Run, item: { day: string } | { subId: string } | null, error: string): Promise<void> {
  run.counts.fails++;
  if (item) await save(run, "fail", { ...item, error }, "stop");
}

// Does one piece of work. An ordinary failure is recorded and the run goes on, but not after 3 in a row.
async function attempt<T>(run: Run, type: RequestType, item: { day: string } | { subId: string } | null, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (e) {
    if (!isKind(e, "item")) throw e;
    run.deps.log(`${type}: ${e.text}`);
    await saveFail(run, item, e.text);
    run.failsInRow++;
    if (run.failsInRow >= MAX_FAILS_IN_ROW) throw new RunError("stop", `${MAX_FAILS_IN_ROW} failures in a row, last: ${e.text}`);
    return null;
  }
}

// Fills run.taxa. No code is asked for twice in a run, so a code whose request failed stays unread.
async function lookUpTaxa(run: Run, codes: string[]): Promise<void> {
  const missing = [...new Set(codes)].filter((c) => !run.asked.has(c));
  const markUnknown = (code: string) => {
    run.taxa.set(code, null);
    run.counts.unknownCodes++;
    run.deps.log(`taxonomy: eBird does not return ${code}`);
  };
  for (const code of missing.filter((c) => !TAXON_CODE.test(c))) {
    run.asked.add(code);
    markUnknown(code);
  }
  const valid = missing.filter((c) => TAXON_CODE.test(c));
  for (let i = 0; i < valid.length; i += TAXA_PER_REQUEST) {
    const part = valid.slice(i, i + TAXA_PER_REQUEST);
    part.forEach((c) => run.asked.add(c));
    const found = new Map(readTaxa(await request(run, "taxonomy", `/ref/taxonomy/ebird?fmt=json&species=${part.join(",")}`)).map((t) => [t.speciesCode, t]));
    for (const code of part) {
      const taxon = found.get(code);
      if (taxon) run.taxa.set(code, taxon);
      else markUnknown(code);
    }
  }
}

async function readTaxaPart(run: Run, codes: string[]): Promise<void> {
  await lookUpTaxa(run, codes);
  const parents = codes.map((c) => run.taxa.get(c)).map((t) => (t ? parentCode(t) : null)).filter((p): p is string => typeof p === "string");
  let parentError: RunError | null = null;
  try {
    await lookUpTaxa(run, parents);
  } catch (e) {
    if (!isKind(e, "item") && !isKind(e, "late")) throw e;
    parentError = e;
  }
  const taxa = codes.map((c) => taxonRow(c, run.taxa, run.deps.etNames)).filter((r): r is TaxonRow => r !== null);
  if (taxa.length > 0) {
    await save(run, "taxa", { taxa });
    run.counts.taxa += taxa.length;
  }
  if (parentError) throw parentError;
  if (taxa.length > 0) run.failsInRow = 0;
}

async function readCodes(run: Run, codes: string[]): Promise<void> {
  const fresh = [...new Set(codes)].filter((c) => !run.handledCodes.has(c));
  for (let i = 0; i < fresh.length; i += TAXA_PER_REQUEST) {
    const part = fresh.slice(i, i + TAXA_PER_REQUEST);
    part.forEach((c) => run.handledCodes.add(c));
    await attempt(run, "taxonomy", null, () => readTaxaPart(run, part));
  }
}

async function readChecklists(run: Run, subIds: string[]): Promise<void> {
  const unknown: string[] = [];
  for (const subId of subIds) {
    const answer = await attempt(run, "checklist", { subId }, async () => {
      const codes = checklistCodes(await request(run, "checklist", `/product/checklist/view/${subId}`));
      const saved = await save(run, "checklist", { subId, codes });
      run.counts.checklists++;
      run.failsInRow = 0;
      return saved;
    });
    unknown.push(...strings(answer?.codes));
  }
  await readCodes(run, unknown);
}

async function readRegion(run: Run, type: "day" | "county", region: string, day: string): Promise<{ rows: ListRow[]; full: boolean }> {
  const reply = await request(run, type, dayPath(region, day));
  return { rows: readListRows(reply, run.observers), full: Array.isArray(reply) && reply.length >= LIST_LIMIT };
}

async function readCounties(run: Run, day: string): Promise<{ rows: ListRow[]; capped: boolean }> {
  run.counts.splitDays++;
  const parts: Array<{ rows: ListRow[]; full: boolean }> = [];
  for (const county of COUNTIES) {
    try {
      parts.push(await readRegion(run, "county", county, day));
    } catch (e) {
      // The next request would not start either, so the run ends quietly after this.
      if (isKind(e, "late")) await saveFail(run, { day }, e.text);
      throw e;
    }
  }
  return { rows: parts.flatMap((p) => p.rows), capped: parts.some((p) => p.full) };
}

async function readDay(run: Run, day: string): Promise<string[]> {
  const whole = await readRegion(run, "day", "EE", day);
  if (whole.full && elapsed(run) > SPLIT_LATEST_MS) {
    run.counts.postponedDays++;
    return [];
  }
  const split = whole.full ? await readCounties(run, day) : { rows: [], capped: false };
  const byId = new Map([...whole.rows, ...split.rows].map((r) => [r.subId, r]));
  const lists = [...byId.values()].flatMap((r) => (run.observers.get(r.key) ?? []).map((name) => ({ subId: r.subId, name, n: r.n })));
  const saved = await save(run, "day", { day, startedAt: run.startedAt, capped: split.capped, lists });
  run.counts.days++;
  if (split.capped) run.counts.cappedDays++;
  run.failsInRow = 0;
  return strings(saved.lists);
}

async function work(run: Run, claim: Record<string, unknown>): Promise<void> {
  run.startedAt = claim.startedAt;
  for (const name of strings(claim.observers)) run.observers.set(nameKey(name), [...(run.observers.get(nameKey(name)) ?? []), name]);
  await readCodes(run, strings(claim.codes));
  await readChecklists(run, strings(claim.lists));
  for (const day of strings(claim.days)) {
    const subIds = await attempt(run, "day", { day }, () => readDay(run, day));
    await readChecklists(run, subIds ?? []);
  }
}

// How the run ended, as the payload of the finish call.
function outcome(e: unknown): { error?: string; blockedMinutes?: number } {
  if (isKind(e, "late")) return {};
  if (isKind(e, "stop")) return e.blockedMinutes > 0 ? { blockedMinutes: e.blockedMinutes, error: e.text } : { error: e.text };
  const name = e instanceof Error && /^[A-Za-z]{1,40}$/.test(e.name) ? ` (${e.name})` : "";
  return { error: `unexpected error${name}` };
}

// Throws only when the claim fails; then there is no lease of ours to finish.
export async function runEbirdLists(deps: Deps): Promise<Counts | { skip: true }> {
  const startMs = deps.now();
  const claim = await deps.claim();
  if (!isRecord(claim)) throw new Error("claim failed");
  if (claim.skip === true) return { skip: true };

  const counts: Counts = {
    requests: 0, days: 0, splitDays: 0, cappedDays: 0, postponedDays: 0, checklists: 0, taxa: 0, unknownCodes: 0, fails: 0,
    switched: false, stopped: null, ms: 0,
  };
  const run: Run = {
    deps, counts, startMs, lastStartMs: -Infinity, base: deps.bases[0], failsInRow: 0, startedAt: null,
    observers: new Map(), asked: new Set(), taxa: new Map(), handledCodes: new Set(),
  };
  let end: { error?: string; blockedMinutes?: number } = {};
  try {
    await work(run, claim);
  } catch (e) {
    end = outcome(e);
  }
  try {
    await deps.save("finish", end, DB_TIMEOUT_MS);
  } catch {
    deps.log("finish: save failed");
  }
  return { ...counts, stopped: end.error ?? null, ms: deps.now() - startMs };
}
