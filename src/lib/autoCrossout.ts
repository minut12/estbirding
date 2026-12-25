// src/lib/autoCrossout.ts
// P221: the user's own Elurikkus species of this year, which the maps cross out automatically (Premium).
// The list lives only here and in its own device cache: never in map_species_preferences or the manual cache.
import { supabase } from '@/integrations/supabase/client';
import {
  ELURIKKUS_OBSERVER_EVENT, ELURIKKUS_OBSERVER_SAVED_EVENT, isObserverNamePending, loadElurikkusObserver,
} from '@/lib/elurikkusObserver';
import { tallinnYear } from '@/lib/speciesVisibility';

/** The list of species changed: the map has to be told. */
export const AUTO_CROSSOUT_LIST_EVENT = 'estbirding:auto-crossout-list';
/** The status for Seaded changed. */
export const AUTO_CROSSOUT_STATUS_EVENT = 'estbirding:auto-crossout-status';

const CACHE_PREFIX = 'estbirding.autoCrossout.v1.';
const POLL_MS = 4000;
const MAX_QUESTIONS = 45; // about three minutes
const MAX_MISSES = 3; // lost answers in a row while the server reads the observations
const MAX_AGE_MS = 60 * 60 * 1000;
const NO_PERMISSION = '42501';

const STATES = ['off', 'no_name', 'invalid_name', 'loading', 'busy', 'failed', 'not_found', 'ok'] as const;
export type AutoCrossoutState = (typeof STATES)[number];
/** slow = still loading after the last question; failed = no usable answer. */
export type AutoCrossoutProblem = 'slow' | 'failed' | null;
export type AutoCrossoutSnapshot = {
  readonly state: AutoCrossoutState | null;
  readonly count: number | null;
  readonly problem: AutoCrossoutProblem;
};
type SeenAnswer = { state: AutoCrossoutState; year: number; count: number | null; names: string[] | null };
type Reply = { kind: 'answer'; answer: SeenAnswer } | { kind: 'denied' } | { kind: 'error' };
type CachedList = { name: string; year: number; names: string[] };

const NOTHING: AutoCrossoutSnapshot = { state: null, count: null, problem: null };

let watchers = 0;
let watchedUser: string | null = null; // the only user questions are asked for
let status: { userId: string; snapshot: AutoCrossoutSnapshot } | null = null;
let seq = 0; // an answer older than the latest question is dropped
let timer = 0;
let questions = 0;
let misses = 0;
let asking = false;
let answeredAt: number | null = null; // null = no finished answer yet

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** null = not an answer this app understands. */
function parseAnswer(data: unknown): SeenAnswer | null {
  if (!isRecord(data)) return null;
  const { state: rawState, year, count, names } = data;
  const state = STATES.find((s) => s === rawState);
  if (!state || typeof year !== 'number' || !Number.isInteger(year)) return null;
  const hasNames = names !== undefined && names !== null;
  if (hasNames && !(Array.isArray(names) && names.every((n) => typeof n === 'string'))) return null;
  if (state === 'ok' && !hasNames) return null;
  return { state, year, count: typeof count === 'number' ? count : null, names: hasNames ? (names as string[]) : null };
}

async function fetchSeen(): Promise<Reply> {
  try {
    const { data, error } = await supabase.rpc('get_my_seen_species');
    if (error) return { kind: error.code === NO_PERMISSION ? 'denied' : 'error' };
    const answer = parseAnswer(data);
    return answer ? { kind: 'answer', answer } : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

// Device cache: one list per user, valid only for the same observer name and Tallinn year

function readList(userId: string): string[] {
  try {
    const c: unknown = JSON.parse(localStorage.getItem(CACHE_PREFIX + userId) ?? 'null');
    if (!isRecord(c) || c.name !== loadElurikkusObserver() || c.year !== tallinnYear(new Date())) return [];
    return Array.isArray(c.names) ? c.names.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

function writeList(userId: string, list: CachedList | null): void {
  const before = readList(userId);
  try {
    if (list) localStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(list));
    else localStorage.removeItem(CACHE_PREFIX + userId);
  } catch { /* quota: the last list stays */ }
  const after = readList(userId);
  const same = before.length === after.length && new Set([...before, ...after]).size === new Set(before).size;
  if (!same) window.dispatchEvent(new Event(AUTO_CROSSOUT_LIST_EVENT));
}

/** Names to cross out automatically; empty for another user, observer name or year. */
export function getAutoCrossoutNames(userId: string): Set<string> {
  return new Set(readList(userId));
}

// Status

export function getAutoCrossoutSnapshot(userId: string): AutoCrossoutSnapshot {
  return status?.userId === userId ? status.snapshot : NOTHING;
}

function setSnapshot(userId: string, next: AutoCrossoutSnapshot): void {
  const now = getAutoCrossoutSnapshot(userId);
  if (now.state === next.state && now.count === next.count && now.problem === next.problem) return;
  status = { userId, snapshot: next };
  window.dispatchEvent(new Event(AUTO_CROSSOUT_STATUS_EVENT));
}

// Questions

/** Drops the answer on its way and the next poll. */
function stopAsking(): void {
  seq += 1;
  window.clearTimeout(timer);
  timer = 0;
  asking = false;
}

function applyAnswer(userId: string, name: string, { state, year, count, names }: SeenAnswer): void {
  const mayBePartial = state === 'loading' || state === 'busy' || state === 'failed';
  if (names && (state === 'ok' || (mayBePartial && names.length > 0))) writeList(userId, { name, year, names });
  else if (!mayBePartial) writeList(userId, null);
  setSnapshot(userId, { state, count, problem: state === 'loading' && questions >= MAX_QUESTIONS ? 'slow' : null });
}

async function ask(userId: string): Promise<void> {
  stopAsking();
  if (isObserverNamePending(userId)) return; // the saved-event asks again once the account has the new name
  const mine = seq;
  const name = loadElurikkusObserver();
  asking = true;
  questions += 1;
  const reply = await fetchSeen();
  if (mine !== seq) return;
  asking = false;

  if (reply.kind === 'answer') {
    misses = 0;
    answeredAt = Date.now();
    applyAnswer(userId, name, reply.answer);
  } else if (reply.kind === 'denied') {
    answeredAt = Date.now();
    writeList(userId, null);
    setSnapshot(userId, { state: null, count: null, problem: 'failed' });
    return;
  } else {
    misses += 1;
    const retrying = getAutoCrossoutSnapshot(userId).state === 'loading' && misses < MAX_MISSES && questions < MAX_QUESTIONS;
    if (!retrying) {
      answeredAt = null;
      setSnapshot(userId, { state: null, count: null, problem: 'failed' });
      return;
    }
  }
  // An event handler may have asked, or stopped watching, meanwhile.
  if (mine === seq && getAutoCrossoutSnapshot(userId).state === 'loading' && questions < MAX_QUESTIONS) {
    timer = window.setTimeout(() => { timer = 0; void ask(userId); }, POLL_MS);
  }
}

/** Asks now, with a new round of polling. Only for the watched user: the server answers about whoever is signed in. */
export async function refreshAutoCrossout(userId: string): Promise<void> {
  if (watchedUser !== userId) return;
  questions = 0;
  misses = 0;
  await ask(userId);
}

/** Asks only when nothing is being asked and the last answer is over an hour old (or there is none). */
export async function refreshAutoCrossoutIfStale(userId: string): Promise<void> {
  if (asking || timer !== 0) return;
  if (answeredAt !== null && Date.now() - answeredAt <= MAX_AGE_MS) return;
  await refreshAutoCrossout(userId);
}

/** Setting switched off or observer name changed: no list, no status, and no late answer. */
export function clearAutoCrossout(userId: string): void {
  if (watchedUser === userId) {
    stopAsking();
    answeredAt = null;
  }
  writeList(userId, null);
  setSnapshot(userId, NOTHING);
}

// Watching

function onNameSaved(): void {
  if (!watchedUser) return;
  clearAutoCrossout(watchedUser);
  // The old list already reads as empty under the new name, so say it here.
  window.dispatchEvent(new Event(AUTO_CROSSOUT_LIST_EVENT));
  void refreshAutoCrossout(watchedUser);
}

function onNameArrived(): void {
  if (!watchedUser) return;
  setSnapshot(watchedUser, NOTHING);
  window.dispatchEvent(new Event(AUTO_CROSSOUT_LIST_EVENT));
  void refreshAutoCrossout(watchedUser);
}

function onVisible(): void {
  if (watchedUser && document.visibilityState === 'visible') void refreshAutoCrossoutIfStale(watchedUser);
}

/** Shared by the map and Seaded: the listeners exist once, until the last one stops watching. */
export function watchAutoCrossout(userId: string): () => void {
  if (watchedUser !== userId) {
    stopAsking();
    answeredAt = null;
    watchedUser = userId;
  }
  watchers += 1;
  if (watchers === 1) {
    window.addEventListener(ELURIKKUS_OBSERVER_SAVED_EVENT, onNameSaved);
    window.addEventListener(ELURIKKUS_OBSERVER_EVENT, onNameArrived);
    document.addEventListener('visibilitychange', onVisible);
  }
  let watching = true;
  return () => {
    if (!watching) return;
    watching = false;
    watchers -= 1;
    if (watchers > 0) return;
    if (asking || timer !== 0) answeredAt = null; // unfinished: the next watcher asks again
    stopAsking();
    watchedUser = null;
    window.removeEventListener(ELURIKKUS_OBSERVER_SAVED_EVENT, onNameSaved);
    window.removeEventListener(ELURIKKUS_OBSERVER_EVENT, onNameArrived);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
