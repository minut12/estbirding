// src/lib/ebirdObserver.ts
// P222d: the user's eBird name (as eBird shows it). It belongs to the account (profiles.ebird_observer) and is kept
// only in memory: no map needs it, so there is no device copy. In the database null = never set, '' = cleared.
import { supabase } from '@/integrations/supabase/client';

/** The account's name is now another one than the known one. The first arrival of a name is not a change. */
export const EBIRD_OBSERVER_CHANGED_EVENT = 'estbirding:ebird-observer-changed';

/** loading = the account has not answered yet; failed = it could not be read; ready with '' = no name. */
export type EbirdObserver =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly name: string };

const LOADING: EbirdObserver = { status: 'loading' };
const FAILED: EbirdObserver = { status: 'failed' };

const observers = new Map<string, EbirdObserver>(); // by user id
const revs = new Map<string, number>(); // bumped by every save, so a slower answer never overwrites a newer name
const listeners = new Set<() => void>();

const revOf = (userId: string): number => revs.get(userId) ?? 0;

export function getEbirdObserver(userId: string | null): EbirdObserver {
  return userId ? observers.get(userId) ?? LOADING : FAILED;
}

export function subscribeEbirdObserver(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

function setObserver(userId: string, next: EbirdObserver): void {
  const before = getEbirdObserver(userId);
  const known = before.status === 'ready' && next.status === 'ready';
  if (before.status === next.status && !(known && before.name !== next.name)) return;
  observers.set(userId, next);
  listeners.forEach((onChange) => onChange());
  if (known) window.dispatchEvent(new Event(EBIRD_OBSERVER_CHANGED_EVENT));
}

/** Call before the profile request; call the result with the account's value, or undefined if the request failed. */
export function beginEbirdSync(userId: string): (accountName: string | null | undefined) => void {
  const at = revOf(userId);
  return (accountName) => {
    if (at !== revOf(userId)) return;
    if (accountName !== undefined) setObserver(userId, { status: 'ready', name: accountName ?? '' });
    else if (getEbirdObserver(userId).status !== 'ready') setObserver(userId, FAILED);
  };
}

async function pushName(name: string, userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('profiles').update({ ebird_observer: name }).eq('id', userId).select('id');
    return !error && !!data && data.length > 0;
  } catch {
    return false;
  }
}

/** Saves to the account. false = not saved, and the known name stays. */
export async function saveEbirdObserver(name: string, userId: string): Promise<boolean> {
  const v = name.trim().normalize('NFC');
  revs.set(userId, revOf(userId) + 1);
  const saved = await pushName(v, userId);
  revs.set(userId, revOf(userId) + 1); // also drops an answer that was asked for during the save
  if (saved) setObserver(userId, { status: 'ready', name: v });
  return saved;
}
