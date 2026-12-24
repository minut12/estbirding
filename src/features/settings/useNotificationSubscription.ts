import { useCallback, useEffect, useRef, useState } from 'react';
import { deletePushSub, upsertPushSub } from '@/lib/pushSubscriptionApi';
import { buildBellSpecies, formatDeviceLabel } from '@/lib/bellSpecies';
import { setPushOff } from '@/lib/pushOptOut';

// Exported for src/lib/pushReconcile.ts (P35) — the app-shell reconcile must use
// the same key and the same default species list as this hook.
export const VAPID_PUBLIC_KEY =
  'BMcJJwiQiFdVYrzz8wpoMp0kA2zbw4o4QHgebWs1WV0LexhjNPek5JX1ZHM8xswOXP_VJqUl_1UoA83tKEtpldI';

export type SubscriptionState =
  | { status: 'unsupported' }
  | { status: 'unknown' }
  | { status: 'denied' }
  | { status: 'unsubscribed' }
  | { status: 'subscribed'; endpoint: string };

export interface SubscriptionAPI {
  state: SubscriptionState;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  busy: boolean;
  error: string | null;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try { return String(err); } catch { return 'tundmatu viga'; }
}

export function useNotificationSubscription(): SubscriptionAPI {
  const [state, setState] = useState<SubscriptionState>({ status: 'unknown' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Initial check
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupported()) {
        if (!cancelled) setState({ status: 'unsupported' });
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (cancelled) return;
        if (sub) {
          setState({ status: 'subscribed', endpoint: sub.endpoint });
          return;
        }
        if (Notification.permission === 'denied') {
          setState({ status: 'denied' });
          return;
        }
        setState({ status: 'unsubscribed' });
      } catch (err) {
        if (cancelled) return;
        setState({ status: 'unsubscribed' });
        setError(errorMessage(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    if (busy) return;
    if (!isSupported()) {
      setError('Sinu seade või brauser ei toeta push-teavitusi.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'denied') {
        if (mountedRef.current) {
          setState({ status: 'denied' });
          setError('Brauser keelas teavituste loa.');
        }
        return;
      }
      if (perm !== 'granted') {
        // 'default' — user dismissed the prompt; stay unsubscribed, no hard error
        if (mountedRef.current) {
          setState({ status: 'unsubscribed' });
          setError('Teavituste luba on jätkuvalt küsimata.');
        }
        return;
      }
      setPushOff(false);

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
        });
      }
      const json = sub.toJSON();
      const endpoint = json.endpoint ?? sub.endpoint;
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!endpoint || !p256dh || !auth) {
        throw new Error('Push-tellimuse võtmed puuduvad.');
      }

      const bell = buildBellSpecies();
      const deviceLabel = formatDeviceLabel(navigator.userAgent || '', location.host);

      const upsertErr = await upsertPushSub({
        endpoint,
        p256dh,
        auth,
        species: bell.length > 0 ? bell : null,
        deviceLabel,
      });
      if (upsertErr) throw new Error(upsertErr);

      if (mountedRef.current) {
        setState({ status: 'subscribed', endpoint });
      }
    } catch (err) {
      if (mountedRef.current) setError(errorMessage(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [busy]);

  const disable = useCallback(async () => {
    if (busy) return;
    if (!isSupported()) return;
    setPushOff(true); // P210b: before anything else, so nothing subscribes again
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        try {
          await sub.unsubscribe();
        } catch (err) {
          console.warn('[push] unsubscribe() threw', err);
        }
        const delErr = await deletePushSub(endpoint);
        if (delErr) throw new Error(delErr);
      }
      if (mountedRef.current) {
        setState({ status: 'unsubscribed' });
      }
    } catch (err) {
      if (mountedRef.current) setError(errorMessage(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [busy]);

  return { state, enable, disable, busy, error };
}
