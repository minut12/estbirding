// src/features/pesa/pesaTab.test.tsx
// P218c: the Pesa tab with the real router and browser history; the other tabs and the settings page are stand-ins.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Index from '@/pages/Index';

vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => ({ role: 'admin', permissions: [] }) }));
vi.mock('@/features/map/MapTab', () => ({ default: ({ isActive }: { isActive: boolean }) => <div>{isActive ? 'kaart-lahti' : 'kaart-peidus'}</div> }));
vi.mock('@/features/news/NewsTab', () => ({ default: () => <div>uudised-leht</div> }));
vi.mock('@/features/events/EventsTab', () => ({ default: () => <div>uritused-leht</div> }));
vi.mock('@/features/overview/OverviewTab', () => ({ default: () => <div>ulevaade-leht</div> }));
vi.mock('@/components/VersionBanner', () => ({ default: () => null }));
vi.mock('@/lib/speciesMetaCloud', () => ({ refreshSpeciesMetaFromCloud: () => Promise.resolve() }));
vi.mock('@/services/profile', () => ({ getMyProfile: () => Promise.resolve(null) }));
vi.mock('@/features/settings/SettingsTab', () => ({
  default: ({ page, onPageChange, onBack }: { page: string; onPageChange: (p: string) => void; onBack: () => void }) => (
    <div>
      <p>seaded:{page}</p>
      <button onClick={() => onPageChange('versions')}>ava versioonid</button>
      <button onClick={() => onPageChange('species')}>ava liigid</button>
      <button onClick={() => onPageChange('home')}>seadete algus</button>
      <button onClick={onBack}>tagasi pessa</button>
    </div>
  ),
}));

function Admin() {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/', { state: { estbirding: { activeTab: 'seaded' } } })}>kasutajad tagasi</button>;
}
const show = () =>
  render(
    <BrowserRouter future={{ v7_startTransition: false, v7_relativeSplatPath: false }}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/ulevaade" element={<Index />} />
        <Route path="/admin/users" element={<Admin />} />
      </Routes>
    </BrowserRouter>,
  );
const tab = (name: string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const back = () => act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 30)); });
const hub = () => screen.findByRole('heading', { name: 'Pesa' });
const openSeaded = async () => { tab('Pesa'); await hub(); click(/^Seaded/); await screen.findByText('seaded:home'); };

describe('Pesa tab', () => {
  beforeEach(() => { window.history.pushState(null, '', '/'); });
  afterEach(cleanup);

  it('opens Seaded from the hub and Back returns to the hub', async () => {
    show();
    await openSeaded();
    await back();
    expect(await hub()).toBeTruthy();
    expect(screen.queryByText('seaded:home')).toBeNull();
  });

  it('goes back one step at a time from a settings page', async () => {
    show();
    await openSeaded();
    click('ava versioonid');
    expect(await screen.findByText('seaded:versions')).toBeTruthy();
    click('ava liigid'); // side menu on a computer: replaces, adds no step
    expect(await screen.findByText('seaded:species')).toBeTruthy();
    await back();
    expect(await screen.findByText('seaded:home')).toBeTruthy();
    await back();
    expect(await hub()).toBeTruthy();
  });

  it('has the same steps on the arrows in the page', async () => {
    show();
    await openSeaded();
    click('ava versioonid');
    await screen.findByText('seaded:versions');
    click('seadete algus');
    expect(await screen.findByText('seaded:home')).toBeTruthy();
    click('ava versioonid');
    await screen.findByText('seaded:versions');
    click('tagasi pessa');
    expect(await hub()).toBeTruthy();
  });

  it('takes its history steps along when another tab is opened', async () => {
    window.history.replaceState({ mark: 'base' }, '');
    show();
    await openSeaded();
    click('ava versioonid');
    await screen.findByText('seaded:versions');
    tab('Kaart');
    expect(await screen.findByText('kaart-lahti')).toBeTruthy();
    expect(window.history.state.mark).toBe('base');
    tab('Pesa');
    expect(await hub()).toBeTruthy();
  });

  it('opens Uudised from Seaded and stays there', async () => {
    show();
    await openSeaded();
    tab('Uudised');
    expect(await screen.findByText('uudised-leht')).toBeTruthy();
    await waitFor(() => expect(window.location.hash).toBe('#news'));
    expect(screen.queryByText('kaart-lahti')).toBeNull();
  });

  it('a second tap while leaving wins', async () => {
    show();
    await openSeaded();
    tab('Kaart');
    tab('\u00dclevaade');
    expect(await screen.findByText('ulevaade-leht')).toBeTruthy();
  });

  it('tapping Pesa inside Seaded shows the hub', async () => {
    show();
    await openSeaded();
    tab('Pesa');
    expect(await hub()).toBeTruthy();
  });

  it('comes from the users page straight to Seaded, and Back shows the hub', async () => {
    window.history.pushState(null, '', '/admin/users');
    show();
    click('kasutajad tagasi');
    expect(await screen.findByText('seaded:home')).toBeTruthy();
    await back();
    expect(await hub()).toBeTruthy();
    expect(screen.queryByText('seaded:home')).toBeNull();
  });

  it('an old jump to the map in the router state does not pull Back to the map', async () => {
    window.history.replaceState({ usr: { estbirding: { activeTab: 'kaart' } }, key: 'k1', idx: 0 }, '');
    show();
    await openSeaded();
    await back();
    expect(await hub()).toBeTruthy();
    expect(window.history.state.usr).toBeNull(); // Chrome hands out a new copy on Back, which would re-run the jump
    expect(screen.queryByText('kaart-lahti')).toBeNull();
  });

  it('is not pulled to Ulevaade when the address is still /ulevaade', async () => {
    window.history.pushState({ usr: { from: 'kaart' }, key: 'k2', idx: 0 }, '', '/ulevaade');
    show();
    expect(await screen.findByText('ulevaade-leht')).toBeTruthy();
    await openSeaded();
    await back();
    expect(await hub()).toBeTruthy();
    click(/^Seaded/);
    await screen.findByText('seaded:home');
    cleanup();
    show(); // reload
    expect(await screen.findByText('seaded:home')).toBeTruthy();
    tab('Kaart');
    expect(await screen.findByText('kaart-lahti')).toBeTruthy();
    expect(screen.queryByText('ulevaade-leht')).toBeNull();
  });

  it('a double tap on the arrow goes back once', async () => {
    window.history.replaceState({ mark: 'base' }, '');
    show();
    await openSeaded();
    click('tagasi pessa');
    click('tagasi pessa');
    expect(await hub()).toBeTruthy();
    expect(window.history.state.mark).toBe('base');
  });

  it('a tab tapped right after an arrow leaves no step behind', async () => {
    window.history.replaceState({ mark: 'base' }, '');
    show();
    await openSeaded();
    click('ava versioonid');
    await screen.findByText('seaded:versions');
    click('seadete algus');
    tab('Uudised');
    expect(await screen.findByText('uudised-leht')).toBeTruthy();
    expect(window.history.state.mark).toBe('base');
    expect(window.history.state.estbirding.pesa).toBeUndefined();
  });

  it('a reload inside Seaded opens Seaded again', async () => {
    show();
    await openSeaded();
    cleanup();
    show();
    expect(await screen.findByText('seaded:home')).toBeTruthy();
  });
});
