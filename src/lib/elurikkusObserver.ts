// src/lib/elurikkusObserver.ts
// P128/P211b: the user's Elurikkus observer name (as it appears in Elurikkus records). It belongs to
// the account (profiles.elurikkus_observer). localStorage keeps a device copy, because the Linnuliigid
// map iframe (same origin) reads that key for the "Sinu viimane vaatlus" line, also offline.
// In the database null = never set, '' = cleared by the user.
import { supabase } from '@/integrations/supabase/client';

export const ELURIKKUS_OBSERVER_KEY = 'estbirding.elurikkusObserver.v1';
export const ELURIKKUS_OBSERVER_EVENT = 'estbirding:elurikkus-observer';
/** P218d: the account has received the name (the event above only says that the device copy changed). */
export const ELURIKKUS_OBSERVER_SAVED_EVENT = 'estbirding:elurikkus-observer-saved';
// Whose name the device copy is, and whether the account still has to receive it.
const META_KEY = 'estbirding.elurikkusObserverMeta.v1';

// P228: a second spelling of the same person's name (profiles.elurikkus_observer_alias). Saved only online;
// this device copy is for the map iframe and Seaded.
export const ELURIKKUS_OBSERVER_ALIAS_KEY = 'estbirding.elurikkusObserverAlias.v1';

type ObserverMeta = { userId: string; pending: boolean };
export type ObserverSaveResult = 'account' | 'device';

let rev = 0; // bumped by every local save, so a slower answer never overwrites a newer name
let aliasRev = 0;

export function loadElurikkusObserver(): string {
  try {
    return localStorage.getItem(ELURIKKUS_OBSERVER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function loadElurikkusObserverAlias(): string {
  try {
    return localStorage.getItem(ELURIKKUS_OBSERVER_ALIAS_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeAlias(name: string): void {
  try {
    if (name) localStorage.setItem(ELURIKKUS_OBSERVER_ALIAS_KEY, name);
    else localStorage.removeItem(ELURIKKUS_OBSERVER_ALIAS_KEY);
  } catch {
    // storage unavailable (private mode): only the account copy remains
  }
}

const cleanName = (name: string) => name.trim().normalize('NFC');

/** The server compares names without capital letters. */
export const sameObserverName = (a: string, b: string): boolean => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();

/** '' removes the second name. false = nothing was changed. */
export async function saveElurikkusObserverAlias(name: string, userId: string): Promise<boolean> {
  const v = cleanName(name);
  aliasRev += 1;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .update({ elurikkus_observer_alias: v || null })
      .eq('id', userId)
      .select('id');
    if (error || !data || data.length === 0) return false;
  } catch {
    return false;
  }
  writeAlias(v);
  window.dispatchEvent(new Event(ELURIKKUS_OBSERVER_SAVED_EVENT)); // Pesakast and the crossouts ask again
  return true;
}

function readMeta(): ObserverMeta | null {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null') as ObserverMeta | null;
    return m && typeof m.userId === 'string' ? { userId: m.userId, pending: m.pending === true } : null;
  } catch {
    return null;
  }
}

/** P221: the device has a newer name than the account, so the server still answers about the old one. */
export function isObserverNamePending(userId: string): boolean {
  const meta = readMeta();
  return meta?.userId === userId && meta.pending;
}

function writeDevice(name: string, meta: ObserverMeta | null): void {
  try {
    if (name) localStorage.setItem(ELURIKKUS_OBSERVER_KEY, name);
    else localStorage.removeItem(ELURIKKUS_OBSERVER_KEY);
    if (meta) localStorage.setItem(META_KEY, JSON.stringify(meta));
    else localStorage.removeItem(META_KEY);
  } catch {
    // storage unavailable (private mode): only the account copy remains
  }
}

async function pushName(userId: string, name: string): Promise<boolean> {
  const at = rev;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .update({ elurikkus_observer: name })
      .eq('id', userId)
      .select('id');
    if (error || !data || data.length === 0) return false;
  } catch {
    return false;
  }
  if (at === rev) {
    writeDevice(name, { userId, pending: false });
    window.dispatchEvent(new Event(ELURIKKUS_OBSERVER_SAVED_EVENT));
  }
  return true;
}

/** Saves on the device at once, then to the account. 'device' = the account gets it at the next start. */
export async function saveElurikkusObserver(name: string, userId: string): Promise<ObserverSaveResult> {
  const v = cleanName(name);
  const meta = readMeta();
  // Unchanged: nothing to send. An empty field without meta only means the account's name has not arrived yet.
  if (v === loadElurikkusObserver() && !meta?.pending && (!v || meta?.userId === userId)) return 'account';
  rev += 1;
  writeDevice(v, { userId, pending: true });
  return (await pushName(userId, v)) ? 'account' : 'device';
}

/** Call before the profile request; call the result with the account's values from that request. */
export function beginObserverSync(userId: string): (accountName: string | null, accountAlias?: string | null) => Promise<void> {
  const at = rev;
  const aliasAt = aliasRev;
  return async (accountName, accountAlias = null) => {
    if (aliasAt === aliasRev && (accountAlias ?? '') !== loadElurikkusObserverAlias()) {
      writeAlias(accountAlias ?? '');
      window.dispatchEvent(new Event(ELURIKKUS_OBSERVER_EVENT));
    }
    if (at !== rev) return;
    const local = loadElurikkusObserver();
    const meta = readMeta();
    const mine = !meta || meta.userId === userId; // no meta = a name typed before P211b
    if (mine && meta?.pending) {
      await pushName(userId, local);
    } else if (mine && accountName === null && local) {
      await pushName(userId, local);
    } else {
      const next = accountName ?? '';
      writeDevice(next, { userId, pending: false });
      if (next !== local) window.dispatchEvent(new Event(ELURIKKUS_OBSERVER_EVENT));
    }
  };
}

/** Sign-out: drop the device copy, unless the account has not received it yet. */
export function forgetElurikkusObserver(): void {
  const meta = readMeta();
  if (meta && !meta.pending) writeDevice('', null);
  writeAlias('');
}
