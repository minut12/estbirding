// src/features/settings/EbirdNameRow.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), update: vi.fn(), save: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));
import { EbirdNameRow } from './EbirdNameRow';
import { clearAutoCrossout, refreshAutoCrossout, watchAutoCrossout } from '@/lib/autoCrossout';
import { beginEbirdSync } from '@/lib/ebirdObserver';

const HINT = 'Sel aastal ei leitud eBirdist selle nimega avalikke Eesti vaatlusnimekirju. Kontrolli nime.';
const LOAD_PROBLEM = 'Valikuid ei \u00f5nnestunud laadida. Proovi hiljem uuesti.';
let round = 0;
let userId = ''; // the known name lives in the module, so every test has its own user
let stopWatching: () => void = () => {};
const field = () => screen.getByLabelText<HTMLInputElement>('eBirdi nimi');
const button = () => screen.getByRole<HTMLButtonElement>('button');
const show = (id: string | null = userId) => render(<EbirdNameRow userId={id} icon={null} />);
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const press = () => act(async () => { fireEvent.click(button()); });
const sync = (name: string | null | undefined) => act(() => { beginEbirdSync(userId)(name); });

beforeEach(() => {
  round += 1;
  userId = `user-${round}`;
  localStorage.clear();
  vi.clearAllMocks();
  db.save.mockResolvedValue({ data: [{ id: userId }], error: null });
  db.from.mockImplementation(() => ({
    update: (values: unknown) => { db.update(values); return { eq: () => ({ select: () => db.save() }) }; },
  }));
});
afterEach(() => {
  cleanup();
  stopWatching();
  stopWatching = () => {};
  clearAutoCrossout(userId);
});

describe('eBird name row (P222d)', () => {
  it('is locked until the name arrives, and says nothing meanwhile', () => {
    show();
    expect([field().disabled, button().disabled]).toEqual([true, true]);
    expect(screen.queryByRole('alert')).toBeNull();
    sync('Mari Mets');
    expect(field().disabled).toBe(false);
    expect(field().value).toBe('Mari Mets');
    expect(field().maxLength).toBe(120);
    expect(button().disabled).toBe(true); // nothing to save
  });
  it('stays locked with a text when the name could not be loaded or there is no user', () => {
    beginEbirdSync(userId)(undefined);
    show();
    expect(screen.getByRole('alert').textContent).toBe(LOAD_PROBLEM);
    expect([field().disabled, button().disabled]).toEqual([true, true]);
    cleanup();
    show(null);
    expect(screen.getByRole('alert').textContent).toBe(LOAD_PROBLEM);
    expect(field().disabled).toBe(true);
  });
  it('saves with the button, clears with Enter, and keeps nothing on the device', async () => {
    beginEbirdSync(userId)(null);
    show();
    type(' Mari Mets ');
    await press();
    expect(db.update).toHaveBeenCalledWith({ ebird_observer: 'Mari Mets' });
    expect(screen.getByRole('status').textContent).toBe('Salvestatud sinu kontole.');
    expect(field().value).toBe('Mari Mets');
    type('');
    await act(async () => { fireEvent.keyDown(field(), { key: 'Enter' }); });
    expect(db.update).toHaveBeenLastCalledWith({ ebird_observer: '' });
    expect(screen.getByRole('status').textContent).toBe('Nimi eemaldatud.');
    await act(async () => { fireEvent.keyDown(field(), { key: 'Enter' }); }); // unchanged
    expect(db.update).toHaveBeenCalledTimes(2);
    expect(localStorage).toHaveLength(0);
  });
  it('shows that it is saving and sends the name once', async () => {
    let finish: (v: unknown) => void = () => {};
    db.save.mockImplementation(() => new Promise((r) => { finish = r; }));
    beginEbirdSync(userId)('');
    show();
    type('Mari Mets');
    await press();
    expect(button().textContent).toBe('Salvestan...');
    await act(async () => { fireEvent.keyDown(field(), { key: 'Enter' }); });
    expect(db.update).toHaveBeenCalledTimes(1);
    await act(async () => { finish({ data: [{ id: userId }], error: null }); });
    expect(button().textContent).toBe('Salvesta');
  });
  it('a failed save keeps the typed name', async () => {
    db.save.mockResolvedValue({ data: [], error: null });
    beginEbirdSync(userId)('Mari Mets');
    show();
    type('Jaan Tamm');
    await press();
    expect(screen.getByRole('alert').textContent).toBe('Salvestamine eba\u00f5nnestus. Proovi uuesti.');
    expect(field().value).toBe('Jaan Tamm');
    expect(button().disabled).toBe(false);
  });
  it('a name that arrives does not replace a text being typed', () => {
    beginEbirdSync(userId)('Mari Mets');
    show();
    type('Jaan');
    sync('Uus Nimi');
    expect(field().value).toBe('Jaan');
  });

  it.each<[string, string, string, unknown, boolean]>([
    ['not found', 'Mari Mets', 'not_found', { done: 361, total: 361 }, true],
    ['not found, but no days yet', 'Mari Mets', 'not_found', { done: 0, total: 0 }, false],
    ['not found, days unknown', 'Mari Mets', 'not_found', null, false],
    ['loading', 'Mari Mets', 'loading', { done: 1, total: 361 }, false],
    ['ok', 'Mari Mets', 'ok', { done: 361, total: 361 }, false],
    ['no saved name', '', 'not_found', { done: 361, total: 361 }, false],
  ])('hint: %s', async (_name, name, ebird, ebirdDays, visible) => {
    db.rpc.mockResolvedValue({
      data: { state: 'not_found', year: new Date().getFullYear(), count: 0, names: [], sources: { elurikkus: 'no_name', ebird }, ebirdDays },
      error: null,
    });
    beginEbirdSync(userId)(name);
    stopWatching = watchAutoCrossout(userId);
    show();
    await act(async () => { await refreshAutoCrossout(userId); });
    expect(screen.queryByText(HINT) !== null).toBe(visible);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe('');
  });
});
