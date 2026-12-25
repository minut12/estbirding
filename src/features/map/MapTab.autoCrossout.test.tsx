// src/features/map/MapTab.autoCrossout.test.tsx
// P221: which crossout list the map gets, and that the automatic names are never saved as the user's own.
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), upsert: vi.fn(), rows: [] as unknown[] }));
const auth = vi.hoisted(() => ({ permissions: [] as string[], role: 'user_level_2' }));
vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => {
    const builder: Record<string, unknown> = {
      upsert: (rows: unknown) => { db.upsert(table, rows); return Promise.resolve({ error: null }); },
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: table === 'map_species_preferences' ? db.rows : [], error: null }).then(ok),
    };
    for (const k of ['select', 'eq', 'order', 'limit', 'in', 'maybeSingle', 'single']) builder[k] = () => builder;
    return builder;
  };
  return { supabase: { from, rpc: db.rpc, auth: { getSession: async () => ({ data: { session: null } }) } } };
});
const user = { id: 'u1' };
vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user, session: null, isAdmin: false, role: auth.role, permissions: auth.permissions,
    hasPermission: (key: string) => auth.permissions.includes(key),
  }),
}));
import MapTab from './MapTab';
import { ELURIKKUS_OBSERVER_KEY } from '@/lib/elurikkusObserver';
import { clearAutoCrossout } from '@/lib/autoCrossout';

const MAPS = ['maps.view.ee', 'maps.view.eu', 'maps.view.rariliin'];
const AUTO = 'maps.auto_crossout';
const now = () => new Date().toISOString();
const page = () => <MemoryRouter><MapTab /></MemoryRouter>;
let post: ReturnType<typeof vi.fn>;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const loadMap = async () => {
  const frame = document.querySelector('iframe') as HTMLIFrameElement;
  Object.defineProperty(frame, 'contentWindow', { configurable: true, value: { postMessage: post } });
  fireEvent.load(frame);
  await wait(500);
};
const lists = () => post.mock.calls.map(([m]) => m as { type: string; hiddenSpecies?: string[] })
  .filter((m) => m.type === 'SPECIES_VISIBILITY_RESTORE').map((m) => [...(m.hiddenSpecies ?? [])].sort());
const seenCalls = () => db.rpc.mock.calls.filter(([fn]) => fn === 'get_my_seen_species').length;
const seen = (names: string[]) => ({ data: { state: 'ok', year: new Date().getFullYear(), count: names.length, names }, error: null });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'debug').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 404 })));
  localStorage.clear();
  localStorage.setItem(ELURIKKUS_OBSERVER_KEY, 'Mari Mets');
  post = vi.fn();
  db.upsert.mockReset();
  db.rpc.mockReset().mockImplementation(async (fn: string) =>
    (fn === 'get_my_seen_species' ? seen(['Kiivitaja', 'Sinitihane']) : { data: null, error: null }));
  db.rows = [
    { species_key: 'Rasvatihane', is_hidden: true, updated_at: now() },
    { species_key: 'Kiivitaja', is_hidden: false, updated_at: now() },
  ];
  auth.permissions = [...MAPS, AUTO];
});
afterEach(() => {
  cleanup();
  clearAutoCrossout('u1');
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('automatic crossouts on the map (P221)', () => {
  it('sends manual + automatic - brought back, and the manual list again after switching off', async () => {
    render(page());
    await loadMap();
    expect(seenCalls()).toBe(1);
    expect(lists().at(-1)).toEqual(['Rasvatihane', 'Sinitihane']);

    act(() => clearAutoCrossout('u1')); // switched off in Seaded
    expect(lists().at(-1)).toEqual(['Rasvatihane']);

    const stored = db.upsert.mock.calls.filter(([table]) => table === 'map_species_preferences');
    expect(stored).toEqual([]);
    expect(localStorage.getItem('speciesHidden.ee_map.u1')).toBe('["Rasvatihane"]');
  });
  it('undoes the automatic crossouts also when the list becomes empty', async () => {
    db.rows = [];
    render(page());
    await loadMap();
    expect(lists().at(-1)).toEqual(['Kiivitaja', 'Sinitihane']);
    act(() => clearAutoCrossout('u1'));
    expect(lists().at(-1)).toEqual([]);
  });
  it('saves only the tapped species', async () => {
    render(page());
    await loadMap();
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'SPECIES_VISIBILITY_CHANGED', speciesKey: 'Sinitihane', isHidden: false },
      }));
    });
    await wait(700);
    expect(db.upsert.mock.calls.filter(([table]) => table === 'map_species_preferences')).toEqual([
      ['map_species_preferences', [{ user_id: 'u1', map_scope: 'ee_map', species_key: 'Sinitihane', is_hidden: false }]],
    ]);
  });
  it('without the permission asks nothing and sends the manual list', async () => {
    auth.permissions = MAPS;
    render(page());
    await loadMap();
    expect(seenCalls()).toBe(0);
    expect(lists()).toEqual([[], ['Rasvatihane']]);
  });
  it('follows a permission that arrives late or is lost', async () => {
    auth.permissions = MAPS;
    const view = render(page());
    await loadMap();
    auth.permissions = [...MAPS, AUTO];
    view.rerender(page());
    await wait(0);
    expect(lists().at(-1)).toEqual(['Rasvatihane', 'Sinitihane']);
    auth.permissions = MAPS;
    view.rerender(page());
    await wait(0);
    expect(lists().at(-1)).toEqual(['Rasvatihane']);
  });
  it('leaves Rariliin alone', async () => {
    auth.permissions = ['maps.view.rariliin', AUTO];
    render(page());
    await loadMap();
    expect(document.querySelector('iframe')?.getAttribute('src')).toContain('rariliin');
    expect(seenCalls()).toBe(0);
    expect(lists().at(-1)).toEqual(['Kiivitaja', 'Rasvatihane']); // this mock has no is_hidden filter
  });
});
