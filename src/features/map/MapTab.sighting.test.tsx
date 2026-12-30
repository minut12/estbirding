// src/features/map/MapTab.sighting.test.tsx
// P227e: only an admin's map gets the chip "Lisa vaatlus lingist", and only an admin's app opens the sheet.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ isAdmin: false }));
vi.mock('@/integrations/supabase/client', () => {
  const builder: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok) };
  for (const k of ['select', 'eq', 'order', 'limit', 'in', 'maybeSingle', 'single', 'upsert']) builder[k] = () => builder;
  return { supabase: { from: () => builder, rpc: async () => ({ data: null, error: null }), auth: { getSession: async () => ({ data: { session: null } }) } } };
});
vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({ user: null, session: null, isAdmin: auth.isAdmin, role: auth.isAdmin ? 'admin' : 'user_level_2', permissions: ['maps.view.ee'], hasPermission: () => true }),
}));
vi.mock('@/features/sightings/SightingSheet', () => ({ default: ({ open }: { open: boolean }) => <div>{open ? 'sheet open' : 'sheet closed'}</div> }));
import MapTab from './MapTab';

const page = () => <MemoryRouter><MapTab /></MemoryRouter>;
let post: ReturnType<typeof vi.fn>;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const loadMap = async () => {
  const frame = document.querySelector('iframe') as HTMLIFrameElement;
  Object.defineProperty(frame, 'contentWindow', { configurable: true, value: { postMessage: post } });
  fireEvent.load(frame);
  await wait(500);
};
const chip = () => post.mock.calls.map(([m]) => m as { type: string; permissions?: { addSighting?: boolean } }).filter((m) => m.type === 'APP_PERMISSIONS').map((m) => m.permissions?.addSighting);
const tap = async (source: unknown = (document.querySelector('iframe') as HTMLIFrameElement).contentWindow) => {
  await act(async () => {
    window.dispatchEvent(Object.assign(new Event('message'), { data: { type: 'SIGHTING_LINK_OPEN' }, origin: window.location.origin, source }));
  });
  await wait(50);
};

beforeEach(() => {
  vi.useFakeTimers();
  for (const k of ['log', 'debug', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 404 })));
  post = vi.fn();
  auth.isAdmin = false;
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Lisa vaatlus lingist on the map', () => {
  it('others get no chip, and a message opens nothing', async () => {
    render(page());
    await loadMap();
    await tap();
    expect(chip().every((on) => on === false)).toBe(true);
    expect(screen.queryByText('sheet open')).toBeNull();
  });

  it('an admin gets the chip, also when the role comes after the map, and the sheet opens', async () => {
    const { rerender } = render(page());
    await loadMap();
    auth.isAdmin = true;
    rerender(page());
    await wait(50);
    expect(chip().at(-1)).toBe(true);
    await tap(window); // not the map
    expect(screen.queryByText('sheet open')).toBeNull();
    await tap();
    expect(screen.getByText('sheet open')).toBeTruthy();
    auth.isAdmin = false;
    rerender(page());
    await wait(50);
    expect(chip().at(-1)).toBe(false);
    expect(screen.queryByText(/sheet/)).toBeNull();
  });
});
