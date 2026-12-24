// P35: guarantee a live push subscription AND a push_subscriptions row on every
// app launch, independent of whether the linnuliigid iframe is ever opened.
//
// Chrome rotated the last live subscription on 2026-09-10; the server correctly
// deleted the 410'd row, and nothing on the client ever re-registered, because
// the only reconcile lived inside that iframe. This one runs from the app shell.
//
// Reconcile re-saves the endpoint keys + device label on every run. It writes the
// species list only when the bell set is non-empty and differs from the stored
// one (P196c); it never writes an empty list.
import { log } from '@/lib/eventLog';
import { getPushSub, upsertPushSub } from '@/lib/pushSubscriptionApi';
import { isPushOff } from '@/lib/pushOptOut';
import { resetPushOwner, syncPushOwner } from '@/lib/pushDeviceOwner';
import { buildBellSpecies, formatDeviceLabel, planReconcileUpsert } from '@/lib/bellSpecies';
import {
  VAPID_PUBLIC_KEY,
  urlBase64ToUint8Array,
} from '@/features/settings/useNotificationSubscription';

export type ReconcileResult = 'ok' | 'resubscribed' | 'upserted' | 'patched' | 'skipped';

function isPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function skipped(reason: string, silent = false): ReconcileResult {
  if (!silent) log(`♻️ push-reconcile: skipped: ${reason}`);
  return 'skipped';
}

/** P210b: after the row is saved, the device is linked to the signed-in user (or unlinked). */
export async function reconcilePushSubscription(): Promise<ReconcileResult> {
  const outcome = await reconcileRow();
  resetPushOwner();
  await syncPushOwner();
  return outcome;
}

async function reconcileRow(): Promise<ReconcileResult> {
  // Bail silently: these two fire on every launch for anyone who has not opted
  // in, and would otherwise flood the 150-line event log.
  if (!isPushSupported()) return skipped('unsupported', true);
  if (Notification.permission !== 'granted') {
    return skipped(`permission ${Notification.permission}`, true);
  }
  if (isPushOff()) return skipped('switched off in Seaded', true);

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();

  let didResubscribe = false;
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
    });
    didResubscribe = true;
    log('♻️ push-reconcile: resubscribed');
  }

  // A fresh subscription always implies a DB write below, so surface that as the
  // outcome — it is the signal that the previous endpoint had gone away.
  const finish = (outcome: ReconcileResult): ReconcileResult =>
    didResubscribe ? 'resubscribed' : outcome;

  const json = sub.toJSON();
  const endpoint = json.endpoint ?? sub.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return skipped('tellimuse võtmed puuduvad');

  const bell = buildBellSpecies();
  const deviceLabel = formatDeviceLabel(navigator.userAgent || '', location.host);

  const { row, error: selectErr } = await getPushSub(endpoint);
  if (selectErr) {
    // Unknown stored list: refresh keys + label only, never touch species.
    log(`\u267b\ufe0f push-reconcile: select failed (${selectErr}), keys refreshed only`);
    const keysOnly = planReconcileUpsert({ endpoint, p256dh, auth, bell: [], stored: null, deviceLabel });
    const keysErr = await upsertPushSub(keysOnly);
    if (keysErr) return skipped(`upsert: ${keysErr}`);
    return finish('ok');
  }

  const stored = row ? (Array.isArray(row.subscribed_species) ? row.subscribed_species : []) : null;
  const args = planReconcileUpsert({ endpoint, p256dh, auth, bell, stored, deviceLabel });
  const upsertErr = await upsertPushSub(args);
  if (upsertErr) return skipped(`upsert: ${upsertErr}`);

  if (!row) {
    log('♻️ push-reconcile: row upserted');
    return finish('upserted');
  }
  if (args.species !== null) {
    log('\u267b\ufe0f push-reconcile: species updated');
    return finish('patched');
  }
  log('\u267b\ufe0f push-reconcile: keys refreshed');
  return finish('ok');
}
