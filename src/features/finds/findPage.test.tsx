// src/features/finds/findPage.test.tsx
// P243: an old find has no driving directions, and "Kaart" hands over the place of this find.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { FindDetail } from './findsApi';
import { FindPage } from './FindPage';

const getFind = vi.hoisted(() => vi.fn());
vi.mock('./findsApi', async (original) => ({ ...(await original<typeof import('./findsApi')>()), getFind, getMarks: () => Promise.resolve([]), listFinds: () => Promise.resolve([]) }));
vi.mock('./useBirdPictures', () => ({ useAvatars: () => ({}), useSpeciesPhotos: () => ({}) }));
vi.mock('./FindChat', () => ({ FindChat: ({ info }: { info: React.ReactNode }) => <>{info}</> }));

const FIND: FindDetail = {
  id: '1', species: 'Kuninghahk', county: 'Saare maakond', groups: ['mega'], first: '2026-12-01', last: '2026-12-09', src: 'elurikkus',
  protected: false, place: 'Laok\u00fcla', lat: 59.3, lon: 24.1, open: false, observers: 1, birds: 1, time: null,
  like: 0, going: 0, seen: 0, missed: 0, mine: [], messages: 0, newTexts: 0, newPhotos: 0, reports: null, nickname: null, blocked: false, admin: false,
};
const State = () => <pre data-testid="state">{JSON.stringify(useLocation().state)}</pre>;
const open = async (find: FindDetail) => {
  getFind.mockResolvedValue(find);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/leid/1']}>
        <Routes><Route path="/leid/1" element={<FindPage id="1" onBack={() => {}} />} /><Route path="/" element={<State />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Kuninghahk' });
};

describe('FindPage', () => {
  beforeEach(() => { window.matchMedia ??= vi.fn().mockReturnValue({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }); });

  it('shows directions only while the find is open', async () => {
    await open({ ...FIND, open: true });
    expect(screen.getByText('Juhata kohale').closest('a')?.getAttribute('href')).toContain('destination=59.3,24.1');
  });

  it('a closed find has no directions; the map gets its exact place', async () => {
    await open(FIND);
    expect(screen.queryByText('Juhata kohale')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'N\u00e4ita kaardil' }));
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '').estbirding).toEqual({
      activeTab: 'kaart', mapId: 'rariliin', focusSpecies: 'Kuninghahk',
      focusFind: { lat: 59.3, lon: 24.1, last: '2026-12-09', place: 'Laok\u00fcla', county: 'Saare maakond', src: 'elurikkus' },
    });
  });
});
