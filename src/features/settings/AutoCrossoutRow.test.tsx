// src/features/settings/AutoCrossoutRow.test.tsx
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), load: vi.fn(), update: vi.fn(), save: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));
import { AutoCrossoutRow } from './AutoCrossoutRow';
import { clearAutoCrossout, getAutoCrossoutNames } from '@/lib/autoCrossout';
import { beginEbirdSync, saveEbirdObserver } from '@/lib/ebirdObserver';
import { ELURIKKUS_OBSERVER_EVENT, ELURIKKUS_OBSERVER_KEY } from '@/lib/elurikkusObserver';

const TITLE = 'Kriipsuta n\u00e4htud liigid automaatselt l\u00e4bi';
const show = (locked = false, userId = 'u1') => render(<AutoCrossoutRow locked={locked} userId={userId} icon={null} />);
const sw = () => screen.getByRole('switch', { name: TITLE });
const isOn = () => sw().getAttribute('aria-checked') === 'true';
const ready = (on: boolean) => waitFor(() => { expect(sw().hasAttribute('disabled')).toBe(false); expect(isOn()).toBe(on); });
const answer = (state: string, more: Record<string, unknown> = {}) => ({ data: { state, year: new Date().getFullYear(), ...more }, error: null });
const status = () => screen.getByRole('status').textContent;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Mets');
  beginEbirdSync('u1')(''); // P222d: known, and no eBird name
  vi.clearAllMocks();
  db.load.mockResolvedValue({ data: { auto_crossout: true }, error: null });
  db.save.mockResolvedValue({ data: [{ id: 'u1' }], error: null });
  db.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ maybeSingle: db.load }) }),
    update: (values: unknown) => { db.update(values); return { eq: (c: string, id: string) => ({ select: () => db.save(c, id) }) }; },
  }));
  db.rpc.mockResolvedValue(answer('ok', { count: 2, names: ['Kiivitaja', 'Sinitihane'] }));
});
afterEach(() => { cleanup(); clearAutoCrossout('u1'); });

describe('automatic crossout row (P221)', () => {
  it('shows Tase 1 a lock, and reads and asks nothing', () => {
    show(true);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Premium')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `${TITLE}: ainult Premium` }));
    expect(screen.getByRole('dialog').textContent).toContain('Tellimine tuleb peagi');
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it('switching on saves only this setting and asks for the list', async () => {
    db.load.mockResolvedValue({ data: { auto_crossout: false }, error: null });
    show();
    expect(sw().hasAttribute('disabled')).toBe(true);
    await ready(false);
    expect(db.rpc).not.toHaveBeenCalled();
    fireEvent.click(sw());
    await waitFor(() => expect(status()).toBe('T\u00e4navu n\u00e4htud: 2 liiki'));
    expect(db.update).toHaveBeenCalledWith({ auto_crossout: true });
    expect(db.save).toHaveBeenCalledWith('id', 'u1');
  });
  it('switching off drops the automatic list', async () => {
    show();
    await waitFor(() => expect(getAutoCrossoutNames('u1').size).toBe(2));
    fireEvent.click(sw());
    await waitFor(() => expect(getAutoCrossoutNames('u1').size).toBe(0));
    expect(isOn()).toBe(false);
    expect(status()).toBe('');
  });
  it.each([
    ['an error', async () => ({ data: null, error: { message: 'x' } })],
    ['no saved row', async () => ({ data: [], error: null })],
    ['a network failure', async () => { throw new Error('offline'); }],
  ])('returns to its old position after %s', async (_name, save) => {
    db.save.mockImplementation(save);
    show();
    await ready(true);
    fireEvent.click(sw());
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Salvestamine eba\u00f5nnestus. Proovi uuesti.'));
    expect(isOn()).toBe(true);
    expect(getAutoCrossoutNames('u1').size).toBe(2);
  });
  it.each([
    [answer('ok', { count: 1, names: ['Kiivitaja'] }), 'T\u00e4navu n\u00e4htud: 1 liik'],
    [answer('loading'), 'Loen sinu vaatlusi'],
    [answer('not_found'), 'Elurikkusest ei leitud selle nimega vaatlusi. Kontrolli nime, ka suurt\u00e4hti.'],
    [answer('invalid_name'), 'Elurikkusest ei leitud selle nimega vaatlusi. Kontrolli nime, ka suurt\u00e4hti.'],
    [answer('busy'), 'Vaatluste laadimine eba\u00f5nnestus.'],
    [answer('failed'), 'Vaatluste laadimine eba\u00f5nnestus.'],
    [{ data: null, error: { message: 'x' } }, 'Vaatluste laadimine eba\u00f5nnestus.'],
  ])('status %#', async (reply, text) => {
    db.rpc.mockResolvedValue(reply);
    show();
    await waitFor(() => expect(status()).toBe(text));
  });
  it('asks for the observer name first, and wakes up when it arrives', async () => {
    localStorage.removeItem(ELURIKKUS_OBSERVER_KEY);
    db.load.mockResolvedValue({ data: { auto_crossout: false }, error: null });
    show();
    await act(async () => {});
    expect(screen.getByText('Lisa enne oma Elurikkuse v\u00f5i eBirdi nimi.')).toBeTruthy();
    expect(sw().hasAttribute('disabled')).toBe(true);
    await act(async () => {
      localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Mets');
      window.dispatchEvent(new Event(ELURIKKUS_OBSERVER_EVENT));
    });
    expect(screen.queryByText('Lisa enne oma Elurikkuse v\u00f5i eBirdi nimi.')).toBeNull();
    expect(sw().hasAttribute('disabled')).toBe(false);
  });
});

describe('automatic crossout row with eBird (P222d)', () => {
  const NO_NAME = 'Lisa enne oma Elurikkuse v\u00f5i eBirdi nimi.';
  const NOT_FOUND = 'Elurikkusest ei leitud selle nimega vaatlusi. Kontrolli nime, ka suurt\u00e4hti.';
  const FAILED = 'Vaatluste laadimine eba\u00f5nnestus.';
  const SEEN = 'T\u00e4navu n\u00e4htud: 2 liiki';
  const DAYS = (text: string) => `Loen sinu eBirdi nimekirju: ${text} 361-st. See v\u00f5tab umbes pool tundi.`;
  const both = (state: string, elurikkus: string, ebird: string, more: Record<string, unknown> = {}) => answer(state, {
    count: 2, names: ['Kiivitaja', 'Sinitihane'], sources: { elurikkus, ebird }, ebirdDays: { done: 361, total: 361 }, ...more,
  });
  const lines = () => [...screen.getByRole('status').children].map((p) => p.textContent);
  const showLines = async (reply: unknown) => {
    db.rpc.mockResolvedValue(reply);
    show();
    await waitFor(() => expect(db.rpc).toHaveBeenCalled());
    await act(async () => {});
    return lines();
  };

  it.each<[string, unknown, string[]]>([
    ['eBird only', both('ok', 'no_name', 'ok'), [SEEN, 'Vaatlused: eBird.org']],
    ['Elurikkus only', both('ok', 'ok', 'no_name', { ebirdDays: null }), [SEEN, 'Vaatlused: Elurikkus']],
    ['both', both('ok', 'ok', 'ok'), [SEEN, 'Vaatlused: Elurikkus, eBird.org']],
    ['Elurikkus failed', both('ok', 'failed', 'ok'), [SEEN, 'Vaatlused: eBird.org', FAILED]],
    ['Elurikkus busy', both('busy', 'busy', 'ok'), [SEEN, 'Vaatlused: eBird.org', FAILED]],
    ['Elurikkus not found', both('ok', 'not_found', 'ok'), [SEEN, 'Vaatlused: eBird.org', NOT_FOUND]],
    ['Elurikkus name invalid', both('ok', 'invalid_name', 'ok'), [SEEN, 'Vaatlused: eBird.org', NOT_FOUND]],
    ['Elurikkus loading', both('loading', 'loading', 'ok'), [SEEN, 'Vaatlused: eBird.org', 'Loen sinu vaatlusi']],
    ['eBird not found, Elurikkus ok', both('ok', 'ok', 'not_found'), [SEEN, 'Vaatlused: Elurikkus']],
    ['eBird only and nothing found', both('not_found', 'no_name', 'not_found', { count: 0, names: [] }), []],
    ['eBird only on 1 January', both('not_found', 'no_name', 'not_found', { count: 0, names: [], ebirdDays: { done: 0, total: 0 } }), []],
    ['both loading', both('loading', 'loading', 'loading', { ebirdDays: { done: 120, total: 361 } }), ['Loen sinu vaatlusi', DAYS('120 p\u00e4eva')]],
    ['no days read', both('loading', 'no_name', 'loading', { ebirdDays: { done: 0, total: 361 } }), [DAYS('0 p\u00e4eva')]],
    ['one day read', both('loading', 'no_name', 'loading', { ebirdDays: { done: 1, total: 361 } }), [DAYS('1 p\u00e4ev')]],
    ['all days read', both('loading', 'no_name', 'loading'), ['Loen sinu eBirdi nimekirju.']],
    ['days unknown', both('loading', 'no_name', 'loading', { ebirdDays: null }), ['Loen sinu eBirdi nimekirju.']],
    ['Elurikkus ok, eBird loading', both('ok', 'ok', 'loading', { ebirdDays: { done: 21, total: 361 } }), [SEEN, 'Vaatlused: Elurikkus', DAYS('21 p\u00e4eva')]],
  ])('%s', async (_name, reply, expected) => {
    expect(await showLines(reply)).toEqual(expected);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(NO_NAME)).toBeNull();
  });

  it('tells about eBird, and that it can take 8 hours', async () => {
    show();
    await act(async () => {});
    expect(screen.getByText('Kui lisad vaatluse Elurikkusesse v\u00f5i eBirdi, kriipsutab rakendus liigi Linnuliigid ja Euroopa kaardil ise l\u00e4bi. '
      + 'Selleks v\u00f5ib kuluda kuni 8 tundi. K\u00e4sitsi tagasi toodud liike ei muudeta.')).toBeTruthy();
  });
  it('an eBird name alone is enough for the switch', async () => {
    localStorage.removeItem(ELURIKKUS_OBSERVER_KEY);
    db.load.mockResolvedValue({ data: { auto_crossout: false }, error: null });
    show();
    await act(async () => {});
    expect(screen.getByText(NO_NAME)).toBeTruthy();
    await act(async () => { await saveEbirdObserver('Mari Mets', 'u1'); });
    expect(screen.queryByText(NO_NAME)).toBeNull();
    expect(sw().hasAttribute('disabled')).toBe(false);
  });
  it.each([['loading', 'u-loading'], ['failed', 'u-failed']])('eBird name %s and no Elurikkus name: locked, but asks for no name', async (state, userId) => {
    localStorage.removeItem(ELURIKKUS_OBSERVER_KEY);
    if (state === 'failed') beginEbirdSync(userId)(undefined);
    db.load.mockResolvedValue({ data: { auto_crossout: false }, error: null });
    show(false, userId);
    await act(async () => {});
    expect(sw().hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText(NO_NAME)).toBeNull();
    clearAutoCrossout(userId);
  });
});
