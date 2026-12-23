import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ ok: true, writes: [] as { id: string; name: string }[] }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      update: (row: { elurikkus_observer: string }) => ({
        eq: (_col: string, id: string) => ({
          select: async () => {
            if (!db.ok) return { data: null, error: { message: 'offline' } };
            db.writes.push({ id, name: row.elurikkus_observer });
            return { data: [{ id }], error: null };
          },
        }),
      }),
    }),
  },
}));

import {
  ELURIKKUS_OBSERVER_KEY, beginObserverSync, forgetElurikkusObserver, loadElurikkusObserver, saveElurikkusObserver,
} from '@/lib/elurikkusObserver';

beforeEach(() => {
  localStorage.clear();
  db.ok = true;
  db.writes = [];
});

describe('elurikkusObserver (P211b)', () => {
  it('copies a name typed before P211b to an empty account', async () => {
    localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Maasikas');
    await beginObserverSync('u1')(null);
    expect(db.writes).toEqual([{ id: 'u1', name: 'Mari Maasikas' }]);
  });

  it('takes the account name on a new device and over an older device name', async () => {
    await beginObserverSync('u1')('Mari Maasikas');
    expect(loadElurikkusObserver()).toBe('Mari Maasikas');
    await beginObserverSync('u1')('Mari Mets');
    expect(loadElurikkusObserver()).toBe('Mari Mets');
    expect(db.writes).toEqual([]);
  });

  it('a name cleared on another device stays cleared', async () => {
    localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Maasikas');
    await beginObserverSync('u1')('');
    expect(loadElurikkusObserver()).toBe('');
    expect(db.writes).toEqual([]);
  });

  it('never gives one account the name of another', async () => {
    await saveElurikkusObserver('Mari Maasikas', 'u1');
    db.writes = [];
    await beginObserverSync('u2')(null);
    expect(loadElurikkusObserver()).toBe('');
    expect(db.writes).toEqual([]);
  });

  it('keeps an offline save and sends it at the next start', async () => {
    db.ok = false;
    expect(await saveElurikkusObserver('Mari Mets', 'u1')).toBe('device');
    forgetElurikkusObserver();
    expect(loadElurikkusObserver()).toBe('Mari Mets');
    db.ok = true;
    await beginObserverSync('u1')('Mari Maasikas');
    expect(db.writes).toEqual([{ id: 'u1', name: 'Mari Mets' }]);
    expect(loadElurikkusObserver()).toBe('Mari Mets');
  });

  it('ignores an account answer that is older than a save', async () => {
    const apply = beginObserverSync('u1');
    await saveElurikkusObserver('Mari Mets', 'u1');
    await apply('Mari Maasikas');
    expect(loadElurikkusObserver()).toBe('Mari Mets');
  });

  it('sign-out removes a synced name; an unchanged name is not sent twice', async () => {
    await saveElurikkusObserver('Mari Mets', 'u1');
    await saveElurikkusObserver('Mari Mets', 'u1');
    expect(db.writes).toHaveLength(1);
    forgetElurikkusObserver();
    expect(loadElurikkusObserver()).toBe('');
  });

  it('leaving an empty field before the account name has arrived does not erase it', async () => {
    await saveElurikkusObserver('', 'u1');
    expect(db.writes).toEqual([]);
  });

  it('clearing a saved name is sent to the account', async () => {
    await saveElurikkusObserver('Mari Mets', 'u1');
    await saveElurikkusObserver('', 'u1');
    expect(db.writes[1]).toEqual({ id: 'u1', name: '' });
  });
});
