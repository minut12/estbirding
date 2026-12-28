// src/features/settings/SecondObserverName.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ ok: true, saved: [] as (string | null)[], rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: db.rpc,
    from: () => ({
      update: (row: { elurikkus_observer_alias: string | null }) => ({
        eq: () => ({
          select: async () => {
            if (!db.ok) return { data: null, error: { message: 'offline' } };
            db.saved.push(row.elurikkus_observer_alias);
            return { data: [{ id: 'u1' }], error: null };
          },
        }),
      }),
    }),
  },
}));
import { SecondObserverName } from './SecondObserverName';

const answers = (...list: { state: string; records: number }[]) => {
  list.forEach((data) => db.rpc.mockResolvedValueOnce({ data, error: null }));
};
const show = () => render(<SecondObserverName userId="u1" firstName="Mari Maasikas" />);
const field = () => screen.getByLabelText('Teine nimi Elurikkuses');
const save = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: '+ Lisa teine nimi' }));
  fireEvent.change(field(), { target: { value: name } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvesta' })); });
};
const status = () => screen.getByRole('status').textContent;

describe('SecondObserverName (P228)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    db.ok = true;
    db.saved = [];
    db.rpc.mockReset();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('asks nothing until a name is saved, then waits for the count', async () => {
    answers({ state: 'loading', records: 0 }, { state: 'ok', records: 51 });
    show();
    expect(db.rpc).not.toHaveBeenCalled();
    await save('Mari Mets');
    expect(db.saved).toEqual(['Mari Mets']);
    expect(status()).toBe('Otsin vaatlusi...');
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(status()).toBe('Salvestatud. Leidsime selle nimega 51 vaatlust.');
    expect(db.rpc.mock.calls.map((c) => c[1])).toEqual([{ p_retry: true }, { p_retry: true }]);
  });
  it('says when nothing is found, and removes the name', async () => {
    answers({ state: 'loading', records: 0 }, { state: 'not_found', records: 0 });
    show();
    await save('Mari Metz');
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(status()).toContain('Selle nimega vaatlusi ei leidnud.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Eemalda teine nimi' })); });
    expect(db.saved).toEqual(['Mari Metz', null]);
    expect(status()).toBe('Teine nimi on eemaldatud.');
    expect(screen.queryByLabelText('Teine nimi Elurikkuses')).toBeNull();
  });
  it('asks again when only the capital letters of a name that was not found are corrected', async () => {
    answers({ state: 'not_found', records: 0 }, { state: 'loading', records: 0 }, { state: 'ok', records: 1 });
    show();
    await save('Mari Mets');
    expect(status()).toBe('Otsin vaatlusi...');
    await act(async () => { await vi.advanceTimersByTimeAsync(14_000); });
    expect(status()).toBe('Salvestatud. Leidsime selle nimega 1 vaatluse.');
  });
  it('does not take the first name again, and keeps the text when saving fails', async () => {
    show();
    await save('mari maasikas');
    expect(db.saved).toEqual([]);
    expect(status()).toContain('juba esimesel');
    db.ok = false;
    fireEvent.change(field(), { target: { value: 'Mari Mets' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvesta' })); });
    expect(status()).toContain('Proovi uuesti.');
    expect((field() as HTMLInputElement).value).toBe('Mari Mets');
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
