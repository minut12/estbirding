// src/features/board/board.test.tsx
// P226d: Ideed ja vead in Pesa with the real router and browser history; the database answers from memory.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Index from '@/pages/Index';
import type { BoardDetail } from './boardApi';

const auth = vi.hoisted(() => ({ role: 'admin', permissions: ['board.view'] }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/features/map/MapTab', () => ({ default: () => null }));
vi.mock('@/features/news/NewsTab', () => ({ default: () => null }));
vi.mock('@/features/events/EventsTab', () => ({ default: () => null }));
vi.mock('@/features/overview/OverviewTab', () => ({ default: () => null }));
vi.mock('@/components/VersionBanner', () => ({ default: () => null }));
vi.mock('@/lib/speciesMetaCloud', () => ({ refreshSpeciesMetaFromCloud: () => Promise.resolve() }));
vi.mock('@/services/profile', () => ({ getMyProfile: () => Promise.resolve(null) }));
vi.mock('@/features/settings/SettingsTab', () => ({ default: () => null }));

const [A, B, C] = ['1', '2', '3'].map((n) => `${n}0000000-0000-0000-0000-000000000000`);
const detail = (o: Partial<BoardDetail>): BoardDetail => ({
  id: A, kind: 'idea', title: 'Esimene', body: '<img src=x onerror=alert(1)>', topic: 'kaart', status: 'planned', at: '2026-12-20T10:00:00Z', mine: false, name: 'Mari',
  mergedInto: null, votes: 2, voted: false, comments: 0, expected: '', answer: null, answerAt: null, answerName: null, merged: [], thread: [], ...o,
});
let rows: BoardDetail[];
let fail: string | null;
let nickname: string | null;
const calls = (fn: string) => rpc.mock.calls.filter((c) => c[0] === fn);

const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BrowserRouter future={{ v7_startTransition: false, v7_relativeSplatPath: false }}>
      <Routes>{['/', '/ideed/:itemId'].map((p) => <Route key={p} path={p} element={<Index />} />)}</Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const back = () => act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 30)); });
const openList = async () => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Pesa' })[0]);
  click(/^Ideed ja vead/);
  await screen.findByRole('heading', { name: 'Ideed ja vead' });
  await screen.findByRole('button', { name: /^Ideed/ });
};
const wideScreen = (on: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: on, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  window.history.pushState(null, '', '/');
  auth.role = 'admin';
  auth.permissions = ['board.view'];
  fail = null;
  nickname = 'Kristian';
  rows = [detail({}), detail({ id: B, title: 'Teine', votes: 5 }), detail({ id: C, kind: 'bug', title: 'Kaart on hall', status: 'doing' })];
  wideScreen(false);
  rpc.mockReset().mockImplementation(async (fn: string, args: { p_item: string; p_on: boolean; p_name: string }) => {
    if (fn === 'board_list') return { data: { nickname, blocked: false, admin: true, items: rows.filter((r) => !r.mergedInto) }, error: null };
    if (fn === 'board_get') return { data: rows.find((r) => r.id === args.p_item) ?? null, error: null };
    if (fn === 'board_set_nickname') { nickname = args.p_name; return { data: nickname, error: null }; }
    if (fn === 'board_vote') {
      if (fail) return { data: null, error: { message: fail } };
      if (!nickname) return { data: null, error: { message: 'nickname_missing' } };
      rows = rows.map((r) => (r.id === args.p_item ? { ...r, voted: args.p_on, votes: r.votes + (args.p_on ? 1 : -1) } : r));
      return { data: rows.find((r) => r.id === args.p_item)?.votes, error: null };
    }
    throw new Error(fn);
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('who sees it', () => {
  it.each([['user_level_1', ['board.view']], ['user_level_2', ['board.view']], ['admin', []]] as const)('no row for %s %j', async (role, permissions) => {
    auth.role = role;
    auth.permissions = [...permissions];
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Pesa' })[0]);
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
    expect(screen.queryByText('Ideed ja vead')).toBeNull();
  });
  it('a link does not open it for others either', async () => {
    auth.role = 'user_level_1';
    window.history.pushState(null, '', `/ideed/${A}`);
    show();
    expect(await screen.findByText('Ideed ja vead avanevad peagi.')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('list', () => {
  it('shows ideas by votes, and bugs with their own words', async () => {
    show();
    await openList();
    expect(within(screen.getByRole('list')).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Teine'), expect.stringContaining('Esimene')]);
    click(/^Vead/);
    expect(screen.getByText('Parandamisel')).toBeTruthy();
    expect(screen.queryByText('Teine')).toBeNull();
  });
  it('Back closes the filter first, then the list', async () => {
    show();
    await openList();
    click('Filtreeri');
    expect(await screen.findByRole('dialog')).toBeTruthy();
    await back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Teine')).toBeTruthy();
    await back();
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
  });
  it('says when nothing has been sent', async () => {
    rows = [];
    show();
    await openList();
    expect(screen.getByText('Ideid veel ei ole.')).toBeTruthy();
  });
});

describe('one item', () => {
  it('opens at its own address, shows text as text, and Back returns to the list', async () => {
    show();
    await openList();
    click(/^Esimene/);
    expect(await screen.findByRole('heading', { name: 'Esimene' })).toBeTruthy();
    expect(window.location.pathname).toBe(`/ideed/${A}`);
    expect(document.querySelector('img[src="x"]')).toBeNull();
    await back();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Esimene' })).toBeNull());
    expect(screen.getByRole('heading', { name: 'Ideed ja vead' })).toBeTruthy();
  });
  it('opened from a link, the arrow leads to the list', async () => {
    window.history.replaceState(null, '', `/ideed/${A}`);
    show();
    await screen.findByRole('heading', { name: 'Esimene' });
    click('Tagasi');
    expect(await screen.findByRole('heading', { name: 'Ideed ja vead' })).toBeTruthy();
    expect(window.location.pathname).toBe('/');
  });
  it('a merged item leads to the one it is part of', async () => {
    rows = [detail({ mergedInto: B }), detail({ id: B, title: 'Teine' })];
    window.history.replaceState(null, '', `/ideed/${A}`);
    show();
    expect(await screen.findByRole('heading', { name: 'Teine' })).toBeTruthy();
    expect(window.location.pathname).toBe(`/ideed/${B}`);
  });
  it('says when it is gone', async () => {
    window.history.replaceState(null, '', '/ideed/vale');
    show();
    expect(await screen.findByText(/^Seda enam ei ole/)).toBeTruthy();
  });
  it('stands beside the list on a computer, without a new address', async () => {
    wideScreen(true);
    show();
    await openList();
    click(/^Esimene/);
    expect(await screen.findByRole('heading', { name: 'Esimene' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Ideed ja vead' })).toBeTruthy();
    expect(window.location.pathname).toBe('/');
  });
});

describe('voting', () => {
  const voteButton = () => screen.getByRole('button', { name: /leta: Esimene/ });
  it('counts once for a double tap, and can be taken back', async () => {
    show();
    await openList();
    fireEvent.click(voteButton());
    fireEvent.click(voteButton());
    await waitFor(() => expect(voteButton().textContent).toBe('3'));
    await waitFor(() => expect(calls('board_vote')).toHaveLength(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    fireEvent.click(voteButton());
    await waitFor(() => expect(voteButton().textContent).toBe('2'));
    expect(calls('board_vote')[1][1]).toEqual({ p_item: A, p_on: false });
  });
  it('keeps the rows in place, so a second tap does not hit another item', async () => {
    rows = [detail({ votes: 2 }), detail({ id: B, title: 'Teine', votes: 2, at: '2026-12-21T10:00:00Z' })];
    show();
    await openList();
    const titles = () => within(screen.getByRole('list')).getAllByRole('listitem').map((li) => (li.textContent?.includes('Teine') ? 'Teine' : 'Esimene'));
    expect(titles()).toEqual(['Teine', 'Esimene']);
    fireEvent.click(voteButton());
    await waitFor(() => expect(voteButton().textContent).toBe('3'));
    await waitFor(() => expect(calls('board_list').length).toBeGreaterThan(1)); // refreshed after the vote
    expect(titles()).toEqual(['Teine', 'Esimene']);
  });
  it('a vote during the first load does not leave the open item loading', async () => {
    wideScreen(true);
    show();
    await openList();
    const answer = rpc.getMockImplementation()!;
    let release = () => {};
    const slow = new Promise<void>((r) => { release = r; });
    let first = true;
    rpc.mockImplementation(async (fn: string, args: unknown) => {
      if (fn === 'board_get' && first) { first = false; await slow; }
      return answer(fn, args);
    });
    click(/^Esimene/);
    fireEvent.click(voteButton());
    await waitFor(() => expect(calls('board_vote')).toHaveLength(1));
    release();
    expect(await screen.findByRole('heading', { name: 'Esimene' })).toBeTruthy();
  });
  it('a hidden item takes no votes', async () => {
    rows = [detail({ hidden: 'admin' })];
    show();
    await openList();
    expect((voteButton() as HTMLButtonElement).disabled).toBe(true);
  });
  it('goes back to the old number when the database refuses', async () => {
    fail = 'blocked';
    show();
    await openList();
    fireEvent.click(voteButton());
    await waitFor(() => expect(calls('board_vote')).toHaveLength(1));
    await waitFor(() => expect(voteButton().textContent).toBe('2'));
    expect(voteButton().getAttribute('aria-pressed')).toBe('false');
  });
  it('asks for a name first, then votes', async () => {
    nickname = null;
    show();
    await openList();
    fireEvent.click(voteButton());
    fireEvent.change(await screen.findByLabelText('Nimi vestluses'), { target: { value: 'Mari' } });
    click('Salvesta');
    await waitFor(() => expect(voteButton().textContent).toBe('3'));
    expect(calls('board_set_nickname')[0][1]).toEqual({ p_name: 'Mari' });
  });
  it('the list shows a vote given on the open item', async () => {
    show();
    await openList();
    click(/^Esimene/);
    fireEvent.click(await screen.findByRole('button', { name: /leta$/ }));
    await waitFor(() => expect(calls('board_vote')).toHaveLength(1));
    await back();
    await waitFor(() => expect(voteButton().textContent).toBe('3'));
  });
});
