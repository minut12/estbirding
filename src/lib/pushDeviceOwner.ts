// src/lib/pushDeviceOwner.ts
// P210b: this device's push row belongs to the signed-in user, so the Premium alert groups reach it.
// Signed out = no owner. The species bells do not depend on it.
import { supabase } from '@/config/supabaseClient';
import { log } from '@/lib/eventLog';

let lastSynced: string | null = null;
let queue: Promise<void> = Promise.resolve();

async function currentEndpoint(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  return sub?.endpoint ?? null;
}

/**
 * Links the device to the signed-in user, or unlinks it when nobody is signed in. Never throws.
 * One at a time: a slow link must not finish after the unlink of a sign-out.
 */
export function syncPushOwner(): Promise<void> {
  queue = queue.then(syncOnce);
  return queue;
}

async function syncOnce(): Promise<void> {
  try {
    const endpoint = await currentEndpoint();
    if (!endpoint) return;
    // An error means the session could not be checked (offline): keep the owner as it is.
    const { data, error } = await supabase.auth.getSession();
    if (error) return;
    const userId = data.session?.user.id ?? '';
    const key = `${endpoint}|${userId}`;
    if (key === lastSynced) return;
    const res = userId
      ? await supabase.rpc('push_sub_link', { p_endpoint: endpoint })
      : await supabase.rpc('push_sub_unlink', { p_endpoint: endpoint });
    if (res.error) {
      log(`push-owner: ${res.error.message}`);
      return;
    }
    // false = the row is not saved yet; the reconcile that saves it calls this again.
    if (!userId || res.data === true) lastSynced = key;
  } catch (err) {
    log(`push-owner: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** The row was written or deleted, so the owner must be checked again. */
export function resetPushOwner(): void {
  lastSynced = null;
}
