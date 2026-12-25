/**
 * Species visibility persistence service.
 * Cloud-backed (Supabase) with localStorage cache, per-user + per-map scope.
 */
import { supabase } from '@/integrations/supabase/client';

export type MapScope =
  | 'ee_map'
  | 'europe_map'
  | 'rariliin_map'
  | 'usa_co_map'
  | 'usa_pa_map'
  | 'usa_i70_map';

const CACHE_PREFIX = 'speciesHidden';
const BROUGHT_BACK_PREFIX = 'speciesBroughtBack';

// ── Year reset: crossouts in these scopes count only within the current Europe/Tallinn year ──

// P110: Euroopa and Rariliin also reset on 1 Jan (Kristian, 9 Oct 2026).
export const YEAR_BOUND_SCOPES: ReadonlySet<MapScope> = new Set<MapScope>(['ee_map', 'europe_map', 'rariliin_map']);

// P221: the user's own Elurikkus species of this year are crossed out automatically in these scopes only.
export const AUTO_CROSSOUT_SCOPES: ReadonlySet<MapScope> = new Set<MapScope>(['ee_map', 'europe_map']);

export function tallinnYear(d: Date): number {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric' }).format(d));
}

/** Spring window for Kevadranne UI: 1 Jan - 1 Jul inclusive, Europe/Tallinn. */
export function isSpringWindow(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 0);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 0);
  return month < 7 || (month === 7 && day === 1);
}

export function isCurrentTallinnYear(iso: string | null | undefined, now: Date = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return tallinnYear(d) === tallinnYear(now);
}

type HiddenRow = { species_key: string; updated_at: string | null };
type MarkRow = HiddenRow & { is_hidden: boolean };

// ── Local cache helpers ──

function cacheKey(scope: MapScope, userId: string): string {
  return `${CACHE_PREFIX}.${scope}.${userId}`;
}

function cacheTimestampKey(scope: MapScope, userId: string): string {
  return `${CACHE_PREFIX}.${scope}.${userId}.ts`;
}

export function loadLocalHidden(scope: MapScope, userId: string): Set<string> {
  try {
    if (YEAR_BOUND_SCOPES.has(scope) && !isCurrentTallinnYear(localStorage.getItem(cacheTimestampKey(scope, userId)))) {
      return new Set();
    }
    const raw = localStorage.getItem(cacheKey(scope, userId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}

function saveLocalHidden(scope: MapScope, userId: string, hidden: Set<string>): void {
  try {
    localStorage.setItem(cacheKey(scope, userId), JSON.stringify([...hidden]));
    localStorage.setItem(cacheTimestampKey(scope, userId), new Date().toISOString());
  } catch { /* quota */ }
}

// P221: species the user brought back by hand this year; the automatic crossout leaves them alone.
export function loadLocalBroughtBack(scope: MapScope, userId: string): Set<string> {
  try {
    const key = `${BROUGHT_BACK_PREFIX}.${scope}.${userId}`;
    if (!AUTO_CROSSOUT_SCOPES.has(scope) || !isCurrentTallinnYear(localStorage.getItem(`${key}.ts`))) return new Set();
    const arr: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return new Set(Array.isArray(arr) ? arr.filter((v): v is string => typeof v === 'string') : []);
  } catch { return new Set(); }
}

function saveLocalBroughtBack(scope: MapScope, userId: string, broughtBack: ReadonlySet<string>): void {
  try {
    const key = `${BROUGHT_BACK_PREFIX}.${scope}.${userId}`;
    localStorage.setItem(key, JSON.stringify([...broughtBack]));
    localStorage.setItem(`${key}.ts`, new Date().toISOString());
  } catch { /* quota */ }
}

type EffectiveHiddenInput = {
  scope: MapScope;
  manual: ReadonlySet<string>;
  auto: ReadonlySet<string>;
  broughtBack: ReadonlySet<string>;
};

/** What the map crosses out: (manual + automatic) - brought back; in other scopes the manual list as it is. */
export function effectiveHidden({ scope, manual, auto, broughtBack }: EffectiveHiddenInput): Set<string> {
  if (!AUTO_CROSSOUT_SCOPES.has(scope)) return new Set(manual);
  return new Set([...manual, ...auto].filter((name) => !broughtBack.has(name)));
}

// ── Cloud helpers ──

const prefsTable = () => supabase.from('map_species_preferences' as any);

// P221: taps in the automatic scopes. A tap that the cloud has not confirmed wins over a cloud reload.
type Tap = {
  scope: MapScope;
  userId: string;
  species: string;
  isHidden: boolean;
  at: string;
  /** Order of taps, loads and confirmations in this session. */
  seq: number;
  state: 'queued' | 'sending' | 'failed' | 'saved';
  /** When it was confirmed, in the same order; 0 = not confirmed. */
  savedSeq: number;
};
const _taps = new Map<string, Tap>();
let _seq = 0;
let _lastTapUser = '';

async function sendTaps(batch: ReadonlyArray<readonly [string, Tap]>): Promise<void> {
  batch.forEach(([key, tap]) => _taps.set(key, { ...tap, state: 'sending' }));
  let problem: string | null = null;
  try {
    const { error } = await prefsTable().upsert(
      batch.map(([, t]) => ({ user_id: t.userId, map_scope: t.scope, species_key: t.species, is_hidden: t.isHidden })),
      { onConflict: 'user_id,map_scope,species_key' },
    );
    if (error) problem = error.message;
  } catch (e) {
    problem = e instanceof Error ? e.message : String(e);
  }
  if (problem !== null) console.warn('[speciesVisibility] cloud save error', problem);
  const savedSeq = problem === null ? ++_seq : 0;
  batch.forEach(([key, sent]) => {
    const tap = _taps.get(key);
    if (tap?.seq !== sent.seq) return; // a newer tap on the same species is still waiting
    _taps.set(key, { ...tap, state: problem === null ? 'saved' : 'failed', savedSeq });
  });
}

/** New taps, and the failed ones of the user who is tapping now, each in its own request so one cannot block another. */
function flushTaps(): void {
  const groups = new Map<string, Array<readonly [string, Tap]>>();
  _taps.forEach((tap, key) => {
    const retry = tap.state === 'failed' && tap.userId === _lastTapUser && isCurrentTallinnYear(tap.at);
    if (tap.state !== 'queued' && !retry) return;
    const group = `${tap.userId}|${tap.state}`;
    groups.set(group, [...(groups.get(group) ?? []), [key, tap]]);
  });
  groups.forEach((batch) => { void sendTaps(batch); });
}

async function loadCloudMarks(scope: MapScope, userId: string): Promise<Set<string>> {
  const startedAt = ++_seq;
  const { data, error } = await prefsTable()
    .select('species_key, is_hidden, updated_at')
    .eq('user_id', userId)
    .eq('map_scope', scope);

  if (error) {
    console.warn('[speciesVisibility] cloud load error', error.message);
    return loadLocalHidden(scope, userId);
  }

  const rows = (data ?? []) as unknown as MarkRow[];
  const marks = new Map(rows.filter((r) => isCurrentTallinnYear(r.updated_at)).map((r) => [r.species_key, r.is_hidden]));
  console.log(`[prefs] scope=${scope} year-reset dropped=${rows.length - marks.size}`);
  _taps.forEach((tap) => {
    if (tap.scope !== scope || tap.userId !== userId || !isCurrentTallinnYear(tap.at)) return;
    // Confirmed after this load began: the answer may be older than the save.
    if (tap.state !== 'saved' || tap.savedSeq > startedAt) marks.set(tap.species, tap.isHidden);
  });
  const pick = (isHidden: boolean) => new Set([...marks].filter(([, v]) => v === isHidden).map(([name]) => name));
  const hidden = pick(true);
  saveLocalHidden(scope, userId, hidden);
  saveLocalBroughtBack(scope, userId, pick(false));
  return hidden;
}

export async function loadCloudHidden(scope: MapScope, userId: string): Promise<Set<string>> {
  if (AUTO_CROSSOUT_SCOPES.has(scope)) return loadCloudMarks(scope, userId);

  const { data, error } = await prefsTable()
    .select('species_key, updated_at')
    .eq('user_id', userId)
    .eq('map_scope', scope)
    .eq('is_hidden', true);

  if (error) {
    console.warn('[speciesVisibility] cloud load error', error.message);
    return loadLocalHidden(scope, userId);
  }

  const rows = (data ?? []) as unknown as HiddenRow[];
  let kept: HiddenRow[] = rows;
  if (YEAR_BOUND_SCOPES.has(scope)) {
    kept = rows.filter(r => isCurrentTallinnYear(r.updated_at));
    console.log(`[prefs] scope=${scope} year-reset dropped=${rows.length - kept.length}`);
  }

  const hidden = new Set(kept.map(r => r.species_key));
  // Update local cache
  saveLocalHidden(scope, userId, hidden);
  return hidden;
}

/** Debounced save queue — batches multiple toggles into one upsert */
const _pendingSaves = new Map<string, { scope: MapScope; userId: string; species: string; isHidden: boolean }>();
let _saveTimer: ReturnType<typeof setTimeout> | null = null;
const SAVE_DEBOUNCE_MS = 600;

function flushSaves(): void {
  flushTaps();
  if (_pendingSaves.size === 0) return;
  const batch = [..._pendingSaves.values()];
  _pendingSaves.clear();

  const rows = batch.map(b => ({
    user_id: b.userId,
    map_scope: b.scope,
    species_key: b.species,
    is_hidden: b.isHidden,
  }));

  prefsTable()
    .upsert(rows, { onConflict: 'user_id,map_scope,species_key' })
    .then(({ error }) => {
      if (error) console.warn('[speciesVisibility] cloud save error', error.message);
    });
}

export function saveSpeciesVisibility(
  scope: MapScope,
  userId: string,
  speciesKey: string,
  isHidden: boolean,
): void {
  // Update local cache immediately
  const local = loadLocalHidden(scope, userId);
  if (isHidden) local.add(speciesKey);
  else local.delete(speciesKey);
  saveLocalHidden(scope, userId, local);

  // Queue cloud save
  const key = `${scope}|${userId}|${speciesKey}`;
  _lastTapUser = userId;
  if (AUTO_CROSSOUT_SCOPES.has(scope)) {
    const back = loadLocalBroughtBack(scope, userId);
    if (isHidden) back.delete(speciesKey);
    else back.add(speciesKey);
    saveLocalBroughtBack(scope, userId, back);
    _taps.set(key, {
      scope, userId, species: speciesKey, isHidden, at: new Date().toISOString(), seq: ++_seq, state: 'queued', savedSeq: 0,
    });
  } else {
    _pendingSaves.set(key, { scope, userId, species: speciesKey, isHidden });
  }
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(flushSaves, SAVE_DEBOUNCE_MS);
}

/** Load preferences: try cloud first, fallback to local cache */
export async function loadSpeciesVisibility(scope: MapScope, userId: string): Promise<Set<string>> {
  try {
    return await loadCloudHidden(scope, userId);
  } catch {
    return loadLocalHidden(scope, userId);
  }
}
