// src/features/auth/AuthContext.ebird.test.tsx
// P222d: the profile request at sign-in also brings the eBird name.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ userId: '', profile: vi.fn(), columns: vi.fn(), upserts: 0 }));
vi.mock('@/lib/pushDeviceOwner', () => ({ syncPushOwner: async () => {} }));
vi.mock('@/integrations/supabase/client', () => {
  const read = (table: string) => ({
    eq: () => ({
      maybeSingle: async () => ({ data: { status: 'active' }, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === 'user_roles' ? [{ role: 'user_level_2' }] : [], error: null }).then(ok),
    }),
  });
  return {
    supabase: {
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        getSession: async () => ({ data: { session: { user: { id: db.userId, email: 'a@b.ee' } } } }),
      },
      rpc: async () => ({ data: null, error: null }),
      from: (table: string) => ({
        select: () => read(table),
        upsert: () => {
          db.upserts += 1;
          return { select: (columns: string) => { db.columns(columns); return { maybeSingle: db.profile }; } };
        },
      }),
    },
  };
});
import { AuthProvider } from './AuthContext';
import { getEbirdObserver } from '@/lib/ebirdObserver';
import { loadElurikkusObserver, loadElurikkusObserverAlias } from '@/lib/elurikkusObserver';

let round = 0;
const signIn = async () => {
  render(<QueryClientProvider client={new QueryClient()}><AuthProvider>{null}</AuthProvider></QueryClientProvider>);
  await act(async () => {});
};

describe('sign-in and the eBird name (P222d)', () => {
  beforeEach(() => {
    round += 1;
    db.userId = `auth-${round}`; // the known name lives in the module, so every test has its own user
    db.upserts = 0;
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.clear();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('one request brings the eBird name and both Elurikkus names', async () => {
    db.profile.mockResolvedValue({
      data: { elurikkus_observer: 'Mari Mets', elurikkus_observer_alias: 'Mets Mari', ebird_observer: 'Mari M' }, error: null,
    });
    await signIn();
    expect(db.upserts).toBe(1);
    expect(db.columns).toHaveBeenCalledWith('elurikkus_observer, elurikkus_observer_alias, ebird_observer');
    expect(getEbirdObserver(db.userId)).toEqual({ status: 'ready', name: 'Mari M' });
    expect(loadElurikkusObserver()).toBe('Mari Mets');
    expect(loadElurikkusObserverAlias()).toBe('Mets Mari');
    expect(JSON.stringify({ ...localStorage })).not.toContain('Mari M"');
  });
  it.each([
    ['an error', { data: null, error: { message: 'x' } }],
    ['no profile', { data: null, error: null }],
  ])('%s: the name is not known', async (_name, reply) => {
    db.profile.mockResolvedValue(reply);
    await signIn();
    expect(getEbirdObserver(db.userId)).toEqual({ status: 'failed' });
  });
});
