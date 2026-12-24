// src/lib/pushOptOut.ts
// P210b: notifications were switched off in Seaded on this device. Browser permission stays granted, so
// without this flag the launch reconcile and the Linnuliigid map would subscribe the device again.
// The same key is read in public/maps/linnuliigid/index.html.
const KEY = 'estbirding.pushOff.v1';

export function isPushOff(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setPushOff(off: boolean): void {
  try {
    if (off) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch { /* storage blocked */ }
}
