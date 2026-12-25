// src/lib/autoCrossout.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));

import {
  AUTO_CROSSOUT_LIST_EVENT, clearAutoCrossout, getAutoCrossoutNames, getAutoCrossoutSnapshot,
  refreshAutoCrossout, refreshAutoCrossoutIfStale, watchAutoCrossout,
} from './autoCrossout';
import { ELURIKKUS_OBSERVER_EVENT, ELURIKKUS_OBSERVER_KEY, ELURIKKUS_OBSERVER_SAVED_EVENT } from './elurikkusObserver';

const HOUR = 60 * 60 * 1000;
const ok = (names: string[]) => ({ data: { state: 'ok', year: 2026, count: names.length, names }, error: null });
const state = (s: string, more: Record<string, unknown> = {}) => ({ data: { state: s, year: 2026, ...more }, error: null });
const names = (user = 'u1') => [...getAutoCrossoutNames(user)].sort();
const settle = () => vi.advanceTimersByTimeAsync(0);
const rename = (name: string, event: string) => {
  localStorage.setItem(ELURIKKUS_OBSERVER_KEY, name);
  window.dispatchEvent(new Event(event));
};
let stops: Array<() => void> = [];
const watch = (user = 'u1') => { const stop = watchAutoCrossout(user); stops.push(stop); return stop; };
const listChanged = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-23T12:00:00Z'));
  localStorage.clear();
  localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Mets');
  db.rpc.mockReset().mockResolvedValue(ok(['Sinitihane', 'Kiivitaja']));
  db.from.mockReset();
  listChanged.mockReset();
  window.addEventListener(AUTO_CROSSOUT_LIST_EVENT, listChanged);
});
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  clearAutoCrossout('u1');
  window.removeEventListener(AUTO_CROSSOUT_LIST_EVENT, listChanged);
  vi.useRealTimers();
});

describe('automatic crossout list (P221)', () => {
  it('keeps the names for this user, name and year, and never writes them to the manual list', async () => {
    watch();
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Kiivitaja', 'Sinitihane']);
    expect(getAutoCrossoutSnapshot('u1')).toEqual({ state: 'ok', count: 2, problem: null });
    expect(names('u2')).toEqual([]);
    expect(getAutoCrossoutSnapshot('u2').state).toBeNull();
    expect(db.from).not.toHaveBeenCalled();
    expect(Object.keys(localStorage).filter((k) => k.startsWith('species'))).toEqual([]);
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    expect(names()).toEqual([]);
  });
  it('says so only when the list really changed', async () => {
    watch();
    await refreshAutoCrossout('u1');
    await refreshAutoCrossout('u1');
    expect(listChanged).toHaveBeenCalledTimes(1);
    db.rpc.mockResolvedValue(ok([]));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual([]);
    expect(listChanged).toHaveBeenCalledTimes(2);
  });

  it.each(['off', 'no_name', 'invalid_name', 'not_found'])('%s clears the list', async (s) => {
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockResolvedValue(state(s));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual([]);
  });
  it('a lost permission clears the list', async () => {
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'premium required' } });
    await refreshAutoCrossout('u1');
    expect(names()).toEqual([]);
    expect(getAutoCrossoutSnapshot('u1').problem).toBe('failed');
  });
  it.each<[string, () => Promise<unknown>]>([
    ['another error', async () => ({ data: null, error: { code: '57014', message: 'timeout' } })],
    ['a network failure', async () => { throw new Error('offline'); }],
    ['an unknown state', async () => state('new_state', { names: [] })],
    ['names that are not texts', async () => state('ok', { names: [1] })],
    ['no year', async () => ({ data: { state: 'ok', names: [] }, error: null })],
    ['ok without names', async () => state('ok')],
  ])('%s keeps the list and reports a problem', async (_name, reply) => {
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockImplementation(reply);
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Kiivitaja', 'Sinitihane']);
    expect(getAutoCrossoutSnapshot('u1').problem).toBe('failed');
  });
  it.each(['busy', 'failed', 'loading'])('%s uses its names, and keeps the list without them', async (s) => {
    watch();
    db.rpc.mockResolvedValue(state(s, { names: ['Rasvatihane'] }));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Rasvatihane']);
    for (const more of [{ names: [] }, {}]) {
      db.rpc.mockResolvedValue(state(s, more));
      await refreshAutoCrossout('u1');
      expect(names()).toEqual(['Rasvatihane']);
    }
  });

  it('asks every 4 s while loading and stops after 45 questions', async () => {
    db.rpc.mockResolvedValue(state('loading', { names: [] }));
    watch();
    await refreshAutoCrossout('u1');
    await vi.advanceTimersByTimeAsync(4000);
    expect(db.rpc).toHaveBeenCalledTimes(2);
    expect(getAutoCrossoutSnapshot('u1').problem).toBeNull();
    await vi.advanceTimersByTimeAsync(4000 * 100);
    expect(db.rpc).toHaveBeenCalledTimes(45);
    expect(getAutoCrossoutSnapshot('u1')).toMatchObject({ state: 'loading', problem: 'slow' });
  });
  it('one lost answer does not end the polling, three in a row do', async () => {
    db.rpc.mockResolvedValueOnce(state('loading')).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(state('loading'));
    db.rpc.mockRejectedValue(new Error('x'));
    watch();
    await refreshAutoCrossout('u1');
    await vi.advanceTimersByTimeAsync(4000 * 20);
    expect(db.rpc).toHaveBeenCalledTimes(6);
    expect(getAutoCrossoutSnapshot('u1').problem).toBe('failed');
  });

  it('a new observer name drops the old list at once and asks again', async () => {
    watch();
    await refreshAutoCrossout('u1');
    for (const [name, event] of [['Jaan Tamm', ELURIKKUS_OBSERVER_SAVED_EVENT], ['Mari Mets', ELURIKKUS_OBSERVER_EVENT]]) {
      listChanged.mockClear();
      db.rpc.mockClear().mockResolvedValue(ok(['Rasvatihane']));
      rename(name, event);
      expect(names()).toEqual([]);
      expect(listChanged).toHaveBeenCalled();
      await settle();
      expect(db.rpc).toHaveBeenCalledTimes(1);
      expect(names()).toEqual(['Rasvatihane']);
    }
  });
  it('does not ask while the account still has the old name', async () => {
    localStorage.setItem('estbirding.elurikkusObserverMeta.v1', JSON.stringify({ userId: 'u1', pending: true }));
    watch();
    await refreshAutoCrossout('u1');
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it('drops an answer that a newer question, a clear or a user change made old', async () => {
    const answers: Array<(v: unknown) => void> = [];
    db.rpc.mockImplementation(() => new Promise((r) => { answers.push(r); }));
    const stop = watch();
    void refreshAutoCrossout('u1');
    void refreshAutoCrossout('u1');
    answers[1](ok(['Kiivitaja']));
    await settle();
    answers[0](ok(['Sinitihane']));
    await settle();
    expect(names()).toEqual(['Kiivitaja']);
    void refreshAutoCrossout('u1');
    clearAutoCrossout('u1');
    answers[2](ok(['Sinitihane']));
    await settle();
    expect(names()).toEqual([]);
    void refreshAutoCrossout('u1');
    stop();
    watch('u2');
    answers[3](ok(['Sinitihane']));
    await settle();
    expect([names('u1'), names('u2')]).toEqual([[], []]);
    void refreshAutoCrossout('u1'); // not the watched user any more
    expect(answers).toHaveLength(4);
  });

  it('asks when the page becomes visible, but not more than once an hour', async () => {
    watch();
    watch();
    await refreshAutoCrossout('u1');
    const show = async () => { document.dispatchEvent(new Event('visibilitychange')); await settle(); };
    await show();
    expect(db.rpc).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + HOUR + 1000);
    await show();
    expect(db.rpc).toHaveBeenCalledTimes(2); // two watchers, one listener
    await refreshAutoCrossoutIfStale('u1');
    expect(db.rpc).toHaveBeenCalledTimes(2);
  });
  it('stops polling and listening when the last watcher leaves', async () => {
    db.rpc.mockResolvedValue(state('loading'));
    const first = watch();
    const second = watch();
    await refreshAutoCrossout('u1');
    first();
    await vi.advanceTimersByTimeAsync(4000);
    expect(db.rpc).toHaveBeenCalledTimes(2);
    second();
    await vi.advanceTimersByTimeAsync(40000);
    rename('Jaan Tamm', ELURIKKUS_OBSERVER_SAVED_EVENT);
    await settle();
    expect(db.rpc).toHaveBeenCalledTimes(2);
  });
});
