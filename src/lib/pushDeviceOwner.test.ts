// src/lib/pushDeviceOwner.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string } },
  sessionError: null as null | { message: string },
  linkResult: { data: true as boolean | null, error: null as null | { message: string } },
  calls: [] as string[],
  beforeLink: null as null | (() => Promise<void>),
}));
vi.mock('@/config/supabaseClient', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: db.session }, error: db.sessionError }) },
    rpc: async (fn: string) => { if (fn === 'push_sub_link') await db.beforeLink?.(); db.calls.push(fn); return fn === 'push_sub_link' ? db.linkResult : { data: null, error: null }; },
  },
}));
import { resetPushOwner, syncPushOwner } from './pushDeviceOwner';

const setEndpoint = (endpoint: string | null) => Object.defineProperty(navigator, 'serviceWorker', {
  configurable: true,
  value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => (endpoint ? { endpoint } : null) } }) },
});

describe('device owner for the alert groups (P210b)', () => {
  beforeEach(() => {
    resetPushOwner();
    setEndpoint('https://push/1');
    Object.assign(db, { session: null, sessionError: null, linkResult: { data: true, error: null }, calls: [], beforeLink: null });
  });

  it('links once per user and links again for another user', async () => {
    db.session = { user: { id: 'a' } };
    await syncPushOwner();
    await syncPushOwner();
    expect(db.calls).toEqual(['push_sub_link']);
    db.session = { user: { id: 'b' } };
    await syncPushOwner();
    expect(db.calls).toHaveLength(2);
  });
  it('unlinks when signed out, but not when the session could not be checked', async () => {
    db.sessionError = { message: 'offline' };
    await syncPushOwner();
    expect(db.calls).toEqual([]);
    db.sessionError = null;
    await syncPushOwner();
    expect(db.calls).toEqual(['push_sub_unlink']);
  });
  it('tries again when the row was missing or the call failed', async () => {
    db.session = { user: { id: 'a' } };
    db.linkResult = { data: false, error: null };
    await syncPushOwner();
    db.linkResult = { data: null, error: { message: 'x' } };
    await syncPushOwner();
    expect(db.calls).toHaveLength(2);
  });
  it('runs one at a time, so a sign-out wins over a slow link', async () => {
    db.session = { user: { id: 'a' } };
    db.beforeLink = async () => { db.session = null; void syncPushOwner(); await new Promise((r) => setTimeout(r, 20)); };
    await syncPushOwner();
    await syncPushOwner();
    expect(db.calls).toEqual(['push_sub_link', 'push_sub_unlink']);
  });
  it('does nothing on a device without notifications', async () => {
    setEndpoint(null);
    await syncPushOwner();
    expect(db.calls).toEqual([]);
  });
});
