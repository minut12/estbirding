// src/lib/autoCrossout.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));

import {
  AUTO_CROSSOUT_LIST_EVENT, clearAutoCrossout, getAutoCrossoutNames, getAutoCrossoutSnapshot,
  refreshAutoCrossout, refreshAutoCrossoutIfStale, subscribeAutoCrossoutStatus, watchAutoCrossout,
} from './autoCrossout';
import { EBIRD_OBSERVER_CHANGED_EVENT } from './ebirdObserver';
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
    expect(getAutoCrossoutSnapshot('u1')).toEqual({ state: 'ok', count: 2, problem: null, sources: null, ebirdDays: null });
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

describe('automatic crossout with an eBird name (P222d)', () => {
  const MIN = 60 * 1000;
  /** An answer with the state of both sources. */
  const both = (all: string, elurikkus: string, ebird: string, list: string[] = [], done = 120) => state(all, {
    count: list.length, names: list, sources: { elurikkus, ebird }, ebirdDays: { done, total: 361 },
  });
  const snapshot = () => getAutoCrossoutSnapshot('u1');

  it.each([
    ['no sources', {}],
    ['sources that are not an object', { sources: 'x', ebirdDays: 3 }],
    ['an unknown source state', { sources: { elurikkus: 'ok', ebird: 'new_state' }, ebirdDays: { done: '1', total: 2 } }],
  ])('%s: the answer still counts, as before', async (_name, more) => {
    db.rpc.mockResolvedValue(state('ok', { count: 1, names: ['Kiivitaja'], ...more }));
    watch();
    await refreshAutoCrossout('u1');
    expect(snapshot()).toEqual({ state: 'ok', count: 1, problem: null, sources: null, ebirdDays: null });
    expect(names()).toEqual(['Kiivitaja']);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(db.rpc).toHaveBeenCalledTimes(1);
  });

  it.each(['ok', 'no_name', 'not_found', 'invalid_name'])('Elurikkus %s: the names replace the list while eBird loads', async (elurikkus) => {
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockResolvedValue(both('loading', elurikkus, 'loading', ['Rasvatihane']));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Rasvatihane']);
    db.rpc.mockResolvedValue(both('loading', elurikkus, 'loading', []));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual([]);
  });
  it.each(['loading', 'busy', 'failed'])('Elurikkus %s: only a list with names replaces the old one', async (elurikkus) => {
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockResolvedValue(both(elurikkus === 'failed' ? 'ok' : elurikkus, elurikkus, 'ok', []));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Kiivitaja', 'Sinitihane']);
    db.rpc.mockResolvedValue(both(elurikkus === 'failed' ? 'ok' : elurikkus, elurikkus, 'ok', ['Rasvatihane']));
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Rasvatihane']);
  });
  it('works without an Elurikkus name and keeps the shape of the device cache', async () => {
    localStorage.removeItem(ELURIKKUS_OBSERVER_KEY);
    db.rpc.mockResolvedValue(both('ok', 'no_name', 'ok', ['Kiivitaja'], 361));
    watch();
    await refreshAutoCrossout('u1');
    expect(names()).toEqual(['Kiivitaja']);
    expect(JSON.parse(localStorage.getItem('estbirding.autoCrossout.v1.u1') ?? '')).toEqual({ name: '', year: 2026, names: ['Kiivitaja'] });
  });

  it('asks once a minute while only eBird loads, also when the state is ok, and says when just the days moved', async () => {
    const redraw = vi.fn();
    const stop = subscribeAutoCrossoutStatus(redraw);
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja'], 1));
    watch();
    await refreshAutoCrossout('u1');
    expect(redraw).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MIN - 1);
    expect(db.rpc).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(db.rpc).toHaveBeenCalledTimes(2);
    expect(redraw).toHaveBeenCalledTimes(1); // the same answer
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja'], 2));
    await vi.advanceTimersByTimeAsync(MIN);
    expect(redraw).toHaveBeenCalledTimes(2);
    expect(snapshot().ebirdDays).toEqual({ done: 2, total: 361 });
    db.rpc.mockResolvedValue(both('ok', 'ok', 'ok', ['Kiivitaja'], 361));
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(db.rpc).toHaveBeenCalledTimes(4);
    stop();
  });
  it('stops quietly after 60 questions about eBird', async () => {
    db.rpc.mockResolvedValue(both('loading', 'no_name', 'loading'));
    watch();
    await refreshAutoCrossout('u1');
    await vi.advanceTimersByTimeAsync(200 * MIN);
    expect(db.rpc).toHaveBeenCalledTimes(1 + 60);
    expect(snapshot()).toMatchObject({ state: 'loading', problem: null, sources: { ebird: 'loading' } });
  });
  it('lost answers while only eBird loads change nothing', async () => {
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja']));
    watch();
    await refreshAutoCrossout('u1');
    const before = snapshot();
    db.rpc.mockRejectedValue(new Error('offline'));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    await refreshAutoCrossout('u1');
    expect(db.rpc).toHaveBeenCalledTimes(7);
    expect(snapshot()).toBe(before);
    expect(names()).toEqual(['Kiivitaja']);
    db.rpc.mockResolvedValue(both('ok', 'ok', 'ok', ['Kiivitaja'], 361));
    await vi.advanceTimersByTimeAsync(MIN);
    expect(snapshot().sources?.ebird).toBe('ok');
  });
  it('asks every 4 s for Elurikkus first, then once a minute for eBird', async () => {
    db.rpc.mockResolvedValue(both('loading', 'loading', 'loading'));
    watch();
    await refreshAutoCrossout('u1');
    await vi.advanceTimersByTimeAsync(4000);
    expect(db.rpc).toHaveBeenCalledTimes(2);
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja']));
    await vi.advanceTimersByTimeAsync(4000);
    expect(db.rpc).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(MIN - 1);
    expect(db.rpc).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(db.rpc).toHaveBeenCalledTimes(4);
  });
  it('after 45 questions Elurikkus is slow, and eBird is still asked about', async () => {
    db.rpc.mockResolvedValue(both('loading', 'loading', 'loading'));
    watch();
    await refreshAutoCrossout('u1');
    await vi.advanceTimersByTimeAsync(44 * 4000);
    expect(db.rpc).toHaveBeenCalledTimes(45);
    expect(snapshot().problem).toBe('slow');
    await vi.advanceTimersByTimeAsync(MIN - 1);
    expect(db.rpc).toHaveBeenCalledTimes(45);
    db.rpc.mockRejectedValueOnce(new Error('x'));
    await vi.advanceTimersByTimeAsync(1);
    expect(snapshot()).toMatchObject({ state: 'loading', problem: 'slow' });
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja']));
    await vi.advanceTimersByTimeAsync(MIN);
    expect(db.rpc).toHaveBeenCalledTimes(47);
    expect(snapshot().problem).toBeNull();
  });
  it('questions about eBird do not use up those of Elurikkus', async () => {
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja']));
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockRejectedValue(new Error('x'));
    await vi.advanceTimersByTimeAsync(50 * MIN);
    db.rpc.mockClear().mockResolvedValue(both('loading', 'loading', 'loading'));
    await vi.advanceTimersByTimeAsync(MIN);
    expect(snapshot()).toMatchObject({ state: 'loading', problem: null });
    await vi.advanceTimersByTimeAsync(44 * 4000);
    expect(db.rpc).toHaveBeenCalledTimes(45);
    expect(snapshot().problem).toBeNull();
    await vi.advanceTimersByTimeAsync(4000);
    expect(snapshot().problem).toBe('slow');
  });
  it('three lost answers in a row still fail while Elurikkus loads', async () => {
    db.rpc.mockResolvedValueOnce(both('loading', 'loading', 'loading')).mockRejectedValue(new Error('x'));
    watch();
    await refreshAutoCrossout('u1');
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(db.rpc).toHaveBeenCalledTimes(4);
    expect(snapshot()).toMatchObject({ state: null, problem: 'failed', sources: null });
  });
  it('a lost permission ends the eBird polling too', async () => {
    db.rpc.mockResolvedValue(both('ok', 'ok', 'loading', ['Kiivitaja']));
    watch();
    await refreshAutoCrossout('u1');
    db.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'premium required' } });
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(db.rpc).toHaveBeenCalledTimes(2);
    expect(names()).toEqual([]);
    expect(snapshot().problem).toBe('failed');
  });

  it('a new eBird name drops the list and status, tells the map and asks again', async () => {
    const stop = watch();
    db.rpc.mockResolvedValue(both('ok', 'ok', 'ok', ['Kiivitaja'], 361));
    await refreshAutoCrossout('u1');
    listChanged.mockClear();
    db.rpc.mockClear().mockResolvedValue(both('ok', 'ok', 'loading', ['Rasvatihane'], 0));
    window.dispatchEvent(new Event(EBIRD_OBSERVER_CHANGED_EVENT));
    expect(names()).toEqual([]);
    expect(snapshot().state).toBeNull();
    expect(listChanged).toHaveBeenCalled();
    await settle();
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(names()).toEqual(['Rasvatihane']);
    stop();
    window.dispatchEvent(new Event(EBIRD_OBSERVER_CHANGED_EVENT));
    await settle();
    expect(db.rpc).toHaveBeenCalledTimes(1);
  });
});
