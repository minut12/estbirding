// src/features/settings/SettingsTab.kaart.test.tsx
// P221: who sees what in the Kaart section of Seaded.
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ role: null as string | null }));
const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));
vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'a@b.ee' }, role: auth.role, isAdmin: false, hasPermission: () => false, signOut: () => {} }),
}));
vi.mock('@/lib/speciesMetaCloud', () => ({ refreshSpeciesMetaFromCloud: () => Promise.resolve() }));
vi.mock('./NotificationSettingsCard', () => ({ default: () => null }));
vi.mock('./RarityAlertsSection', () => ({ RarityAlertsSection: () => null }));
vi.mock('./AvatarManager', () => ({ default: () => null }));
vi.mock('./DeveloperSettings', () => ({ default: () => null }));
import SettingsTab from './SettingsTab';

const TITLE = 'Kriipsuta n\u00e4htud liigid automaatselt l\u00e4bi';
const show = async (role: string | null) => {
  auth.role = role;
  render(<MemoryRouter><SettingsTab page="home" onPageChange={() => {}} onBack={() => {}} /></MemoryRouter>);
  await act(async () => {});
};

describe('Seaded: Kaart (P221)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    db.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { auto_crossout: false }, error: null }) }) }) });
  });
  afterEach(cleanup);

  it('shows Tase 1 only the locked row and asks nothing', async () => {
    await show('user_level_1');
    expect(screen.getByRole('button', { name: `${TITLE}: ainult Premium` })).toBeTruthy();
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    expect(screen.queryByLabelText('Elurikkuse vaatleja nimi')).toBeNull();
    expect(screen.queryByLabelText('eBirdi nimi')).toBeNull(); // P222d
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it('shows Premium the GPS switch, both names and the new switch, in this order', async () => {
    await show('user_level_2');
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    const rows = [
      screen.getByLabelText('Elurikkuse vaatleja nimi'), screen.getByLabelText('eBirdi nimi'), screen.getByRole('switch', { name: TITLE }),
    ];
    rows.slice(1).forEach((row, i) => {
      expect(rows[i].compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });
  it('is hidden while the role is not known', async () => {
    await show(null);
    expect(screen.queryByText('Kaart')).toBeNull();
  });
});
