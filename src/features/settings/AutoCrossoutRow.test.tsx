// src/features/settings/AutoCrossoutRow.test.tsx
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), load: vi.fn(), update: vi.fn(), save: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));
import { AutoCrossoutRow } from './AutoCrossoutRow';
import { clearAutoCrossout, getAutoCrossoutNames } from '@/lib/autoCrossout';
import { ELURIKKUS_OBSERVER_EVENT, ELURIKKUS_OBSERVER_KEY } from '@/lib/elurikkusObserver';

const TITLE = 'Kriipsuta n\u00e4htud liigid automaatselt l\u00e4bi';
const show = (locked = false) => render(<AutoCrossoutRow locked={locked} userId="u1" icon={null} />);
const sw = () => screen.getByRole('switch', { name: TITLE });
const isOn = () => sw().getAttribute('aria-checked') === 'true';
const ready = (on: boolean) => waitFor(() => { expect(sw().hasAttribute('disabled')).toBe(false); expect(isOn()).toBe(on); });
const answer = (state: string, more: Record<string, unknown> = {}) => ({ data: { state, year: new Date().getFullYear(), ...more }, error: null });
const status = () => screen.getByRole('status').textContent;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Mets');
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
    expect(screen.getByText('Lisa enne oma Elurikkuse vaatleja nimi.')).toBeTruthy();
    expect(sw().hasAttribute('disabled')).toBe(true);
    await act(async () => {
      localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Mets');
      window.dispatchEvent(new Event(ELURIKKUS_OBSERVER_EVENT));
    });
    expect(screen.queryByText('Lisa enne oma Elurikkuse vaatleja nimi.')).toBeNull();
    expect(sw().hasAttribute('disabled')).toBe(false);
  });
});
