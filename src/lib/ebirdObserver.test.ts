// src/lib/ebirdObserver.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ update: vi.fn(), save: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      update: (values: unknown) => {
        db.update(table, values);
        return { eq: (c: string, id: string) => ({ select: (cols: string) => db.save(c, id, cols) }) };
      },
    }),
  },
}));

type Lib = typeof import('./ebirdObserver');
let lib: Lib;
let stop: () => void;
const changed = vi.fn(); // the window event
const notified = vi.fn(); // the subscribers
const EVENT = 'estbirding:ebird-observer-changed';
const ready = (name: string) => ({ status: 'ready', name });
const saved = { data: [{ id: 'u1' }], error: null };

beforeEach(async () => {
  vi.resetModules(); // the name lives in the module
  lib = await import('./ebirdObserver');
  localStorage.clear();
  db.update.mockReset();
  db.save.mockReset().mockResolvedValue(saved);
  changed.mockReset();
  notified.mockReset();
  window.addEventListener(EVENT, changed);
  stop = lib.subscribeEbirdObserver(notified);
});
afterEach(() => {
  stop();
  window.removeEventListener(EVENT, changed);
});

describe('ebirdObserver (P222d)', () => {
  it('names the event the tests listen to', () => expect(lib.EBIRD_OBSERVER_CHANGED_EVENT).toBe(EVENT));

  it('is loading until the account answers; the first name is not a change', () => {
    expect(lib.getEbirdObserver('u1')).toEqual({ status: 'loading' });
    lib.beginEbirdSync('u1')('Mari Mets');
    expect(lib.getEbirdObserver('u1')).toEqual(ready('Mari Mets'));
    expect(notified).toHaveBeenCalledTimes(1);
    expect(changed).not.toHaveBeenCalled();
  });
  it('null and an empty text both mean no name', () => {
    lib.beginEbirdSync('u1')(null);
    lib.beginEbirdSync('u2')('');
    expect(lib.getEbirdObserver('u1')).toEqual(ready(''));
    expect(lib.getEbirdObserver('u2')).toEqual(ready(''));
  });
  it('keeps each name with its own user, and nothing for no user', () => {
    lib.beginEbirdSync('u1')('Mari Mets');
    expect(lib.getEbirdObserver('u2')).toEqual({ status: 'loading' });
    expect(lib.getEbirdObserver(null)).toEqual({ status: 'failed' });
  });
  it('a failure shows only while nothing is known, and a later answer repairs it', () => {
    lib.beginEbirdSync('u1')(undefined);
    expect(lib.getEbirdObserver('u1')).toEqual({ status: 'failed' });
    lib.beginEbirdSync('u1')('Mari Mets');
    lib.beginEbirdSync('u1')(undefined);
    expect(lib.getEbirdObserver('u1')).toEqual(ready('Mari Mets'));
    expect(changed).not.toHaveBeenCalled();
  });
  it('the same name again tells nobody and keeps the same snapshot; another name tells everybody', () => {
    lib.beginEbirdSync('u1')('Mari Mets');
    const before = lib.getEbirdObserver('u1');
    notified.mockClear();
    lib.beginEbirdSync('u1')('Mari Mets');
    expect(lib.getEbirdObserver('u1')).toBe(before);
    expect(notified).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
    lib.beginEbirdSync('u1')('Jaan Tamm');
    expect(notified).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('saves the name trimmed and in NFC to this account only, never on the device', async () => {
    lib.beginEbirdSync('u1')('');
    expect(await lib.saveEbirdObserver('  To\u0303nu Tamm ', 'u1')).toBe(true);
    expect(db.update).toHaveBeenCalledWith('profiles', { ebird_observer: 'T\u00f5nu Tamm' });
    expect(db.save).toHaveBeenCalledWith('id', 'u1', 'id');
    expect(lib.getEbirdObserver('u1')).toEqual(ready('T\u00f5nu Tamm'));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(localStorage).toHaveLength(0);
  });
  it('clears the name with an empty text', async () => {
    lib.beginEbirdSync('u1')('Mari Mets');
    expect(await lib.saveEbirdObserver(' ', 'u1')).toBe(true);
    expect(db.update).toHaveBeenCalledWith('profiles', { ebird_observer: '' });
    expect(lib.getEbirdObserver('u1')).toEqual(ready(''));
  });
  it.each<[string, () => Promise<unknown>]>([
    ['an error', async () => ({ data: null, error: { message: 'x' } })],
    ['no saved row', async () => ({ data: [], error: null })],
    ['a network failure', async () => { throw new Error('offline'); }],
  ])('keeps the known name after %s', async (_name, save) => {
    lib.beginEbirdSync('u1')('Mari Mets');
    db.save.mockImplementation(save);
    expect(await lib.saveEbirdObserver('Jaan Tamm', 'u1')).toBe(false);
    expect(lib.getEbirdObserver('u1')).toEqual(ready('Mari Mets'));
    expect(changed).not.toHaveBeenCalled();
  });

  it('drops a sync answer that began before or during a save', async () => {
    lib.beginEbirdSync('u1')('Mari Mets');
    const before = lib.beginEbirdSync('u1');
    let finish: (v: unknown) => void = () => {};
    db.save.mockImplementation(() => new Promise((r) => { finish = r; }));
    const saving = lib.saveEbirdObserver('Jaan Tamm', 'u1');
    const during = lib.beginEbirdSync('u1');
    before('Mari Mets');
    finish(saved);
    await saving;
    during('Mari Mets');
    expect(lib.getEbirdObserver('u1')).toEqual(ready('Jaan Tamm'));
    lib.beginEbirdSync('u1')('Uus Nimi');
    expect(lib.getEbirdObserver('u1')).toEqual(ready('Uus Nimi'));
  });
  it('a save of one user does not drop the sync of another', async () => {
    const other = lib.beginEbirdSync('u2');
    await lib.saveEbirdObserver('Jaan Tamm', 'u1');
    other('Mari Mets');
    expect(lib.getEbirdObserver('u2')).toEqual(ready('Mari Mets'));
  });
});
