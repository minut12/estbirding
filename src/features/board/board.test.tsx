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
const prepare = vi.hoisted(() => ({ wait: Promise.resolve() }));
const upload = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc, storage: { from: () => ({ upload, createSignedUrls: async (paths: string[]) => ({ data: paths.map((p) => ({ path: p, signedUrl: `https://x.test/${p}`, error: null })), error: null }) }) } },
}));
vi.mock('@/features/finds/photo', () => ({ preparePhoto: async (f: Blob) => { await prepare.wait; return new Blob([f], { type: 'image/jpeg' }); } }));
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
const NEW = '90000000-0000-0000-0000-000000000000';
const detail = (o: Partial<BoardDetail>): BoardDetail => ({
  id: A, kind: 'idea', title: 'Esimene', body: '<img src=x onerror=alert(1)>', topic: 'kaart', status: 'planned', at: '2026-12-20T10:00:00Z', mine: false, name: 'Mari',
  mergedInto: null, votes: 2, voted: false, comments: 0, expected: '', answer: null, answerAt: null, answerName: null, merged: [], thread: [], reported: false, ...o,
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
  upload.mockReset().mockResolvedValue({ error: null });
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
  Element.prototype.scrollIntoView = () => {};
  rpc.mockReset().mockImplementation(async (fn: string, args: { p_item: string; p_on: boolean; p_name: string; p_title: string; p_body: string; p_kind: 'idea' | 'bug'; p_comment: number | null; p_photos: string[] }) => {
    if (['board_add', 'board_comment'].includes(fn) && (fail || !nickname)) return { data: null, error: { message: fail ?? 'nickname_missing' } };
    if (fn === 'board_add') {
      rows = [...rows, detail({ id: NEW, kind: args.p_kind, title: args.p_title, body: args.p_body, status: 'new', mine: true, voted: true, votes: 1, photos: args.p_photos })];
      return { data: NEW, error: null };
    }
    if (fn === 'board_comment') {
      rows = rows.map((r) => (r.id === args.p_item ? { ...r, comments: r.comments + 1, thread: [...r.thread, { id: 90, name: nickname, mine: true, admin: true, body: args.p_body, at: r.at, reported: false }] } : r));
      return { data: 90, error: null };
    }
    if (fn === 'board_answer') { const a = args as unknown as { p_status: BoardDetail['status']; p_answer: string }; if (fail) return { data: null, error: { message: fail } }; rows = rows.map((r) => (r.id === args.p_item ? { ...r, status: a.p_status, answer: a.p_answer || null } : r)); return { data: true, error: null }; }
    if (fn === 'board_hide') { rows = rows.map((r) => (r.id === args.p_item ? { ...r, hidden: (args as unknown as { p_hidden: boolean }).p_hidden ? 'admin' : null } : r)); return { data: true, error: null }; }
    if (fn === 'board_merge') { const m = args as unknown as { p_from: string; p_to: string }; rows = rows.map((r) => (r.id === m.p_from ? { ...r, mergedInto: m.p_to } : r)); return { data: true, error: null }; }
    if (fn === 'board_reports_clear') { rows = rows.map((r) => ({ ...r, reports: 0 })); return { data: true, error: null }; }
    if (fn === 'board_news') return { data: rows.filter((r) => r.isNew || r.news).length, error: null };
    if (fn === 'board_seen') { rows = rows.map((r) => ({ ...r, isNew: false })); return { data: null, error: null }; }
    if (fn === 'board_read') { rows = rows.map((r) => (r.id === args.p_item ? { ...r, isNew: false, news: false } : r)); return { data: null, error: null }; }
    if (fn === 'board_block' || fn === 'find_unblock') return { data: true, error: null };
    if (fn === 'board_report') return { data: null, error: null };
    if (fn === 'board_delete') {
      rows = args.p_comment === null ? rows.filter((r) => r.id !== args.p_item) : rows.map((r) => ({ ...r, thread: r.thread.filter((c) => c.id !== args.p_comment) }));
      return { data: true, error: null };
    }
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
  it.each(['user_level_1', 'user_level_2', 'admin'])('a row for %s', async (role) => {
    auth.role = role;
    show();
    await openList();
    expect(screen.getByRole('button', { name: 'Juhend' })).toBeTruthy();
  });
  it('Back takes an open guide along', async () => {
    const guide = { open: vi.fn(), close: vi.fn(), isOpen: () => true, setPremium: vi.fn() };
    window.EBGuide = guide;
    show();
    await openList();
    click('Juhend');
    await waitFor(() => expect(guide.open).toHaveBeenCalledWith('ideed', expect.anything()));
    expect(guide.close).not.toHaveBeenCalled();
    await back();
    await waitFor(() => expect(guide.close).toHaveBeenCalled());
    delete window.EBGuide;
  });
  it('no row without the permission', async () => {
    auth.permissions = [];
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Pesa' })[0]);
    expect(await screen.findByRole('heading', { name: 'Pesa' })).toBeTruthy();
    expect(screen.queryByText('Ideed ja vead')).toBeNull();
  });
  it('a link does not open it without the permission either', async () => {
    auth.permissions = [];
    window.history.pushState(null, '', `/ideed/${A}`);
    show();
    expect(await screen.findByText('Sa ei saa seda lehte avada.')).toBeTruthy();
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
    expect(screen.getByRole('heading', { name: /^Mis v/ })).toBeTruthy();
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
    fireEvent.change(await screen.findByRole('textbox', { name: 'Sinu nimi' }), { target: { value: 'Mari' } });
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

describe('sending', () => {
  const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const openForm = async (kind: 'idea' | 'bug') => {
    show();
    await openList();
    if (kind === 'bug') click(/^Vead/);
    click(kind === 'bug' ? 'Teata veast' : 'Lisa idee');
    await screen.findByRole('heading', { name: kind === 'bug' ? 'Teata veast' : 'Lisa idee' });
  };

  it('sends an idea, shows it, and Back leads to the list, not to the form', async () => {
    await openForm('idea');
    expect(window.location.pathname).toBe('/ideed/uus-idee');
    type('Pealkiri', '  Uus m\u00f5te ');
    type('Kirjeldus', 'Tekst');
    click('Saada idee');
    expect(await screen.findByRole('heading', { name: 'Uus m\u00f5te' })).toBeTruthy();
    expect(calls('board_add')[0][1]).toMatchObject({ p_kind: 'idea', p_title: 'Uus m\u00f5te', p_body: 'Tekst', p_expected: '', p_photos: [] });
    expect(window.location.pathname).toBe(`/ideed/${NEW}`);
    await back();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Uus m\u00f5te' })).toBeNull());
    expect(screen.getByRole('button', { name: /^Uus m\u00f5te/ })).toBeTruthy();
    click('Lisa idee');
    expect(((await screen.findByLabelText('Pealkiri')) as HTMLInputElement).value).toBe(''); // sent drafts are gone
  });
  it('says what is missing and sends nothing', async () => {
    await openForm('bug');
    click('Saada veateade');
    expect(screen.getByText(/v\u00e4hemalt 3/)).toBeTruthy();
    type('Pealkiri', 'Kaart kadus');
    click('Saada veateade');
    expect(screen.getByText('Kirjuta, mis juhtus.')).toBeTruthy();
    expect(calls('board_add')).toHaveLength(0);
    cleanup();
  });
  it('sends a bug with pictures and only the promised app details', async () => {
    await openForm('bug');
    type('Pealkiri', 'Pilt puudu');
    type('Mis juhtus?', 'T\u00fchi');
    type('Mida ootasid?', 'Pilt');
    const file = document.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(file, { target: { files: [1, 2, 3, 4].map((n) => new File(['x'], `${n}.png`, { type: 'image/png' })) } });
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Eemalda pilt/ })).toHaveLength(3));
    expect(screen.queryByRole('button', { name: 'Lisa pilt' })).toBeNull();
    click('Saada veateade');
    await waitFor(() => expect(calls('board_add')).toHaveLength(1));
    const sent = calls('board_add')[0][1];
    expect(upload).toHaveBeenCalledTimes(3);
    expect(sent.p_photos).toEqual(upload.mock.calls.map((c) => c[0]));
    expect(sent.p_photos[0]).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect(Object.keys(sent.p_info).sort()).toEqual(['device', 'page', 'version']);
    expect(await screen.findAllByRole('button', { name: /^Ava pilt suurelt/ })).toHaveLength(3);
  });
  it('keeps the text when sending fails, and does not upload a picture twice', async () => {
    fail = 'too_fast';
    await openForm('bug');
    type('Pealkiri', 'Teine katse');
    type('Mis juhtus?', 'Tekst');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.png')] } });
    await screen.findByRole('button', { name: /^Eemalda pilt/ });
    click('Saada veateade');
    await waitFor(() => expect(calls('board_add')).toHaveLength(1));
    await screen.findByRole('button', { name: 'Saada veateade' });
    await back();
    fail = null;
    click('Teata veast');
    expect(((await screen.findByLabelText('Pealkiri')) as HTMLInputElement).value).toBe('Teine katse');
    click('Saada veateade');
    await waitFor(() => expect(calls('board_add')).toHaveLength(2));
    expect(upload).toHaveBeenCalledTimes(1);
  });
  it('leaves the user alone after Back while a picture uploads, and does not offer the same text again', async () => {
    let done = (_: { error: null }) => {};
    upload.mockReturnValue(new Promise((r) => { done = r; }));
    await openForm('bug');
    type('Pealkiri', 'Aeglane');
    type('Mis juhtus?', 'Tekst');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.png')] } });
    await screen.findByRole('button', { name: /^Eemalda pilt/ });
    click('Saada veateade');
    await waitFor(() => expect(upload).toHaveBeenCalled());
    await back();
    click('Teata veast');
    expect(((await screen.findByLabelText('Pealkiri')) as HTMLInputElement).value).toBe('');
    done({ error: null });
    await waitFor(() => expect(calls('board_add')).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(window.location.pathname).toBe('/ideed/uus-viga');
  });
  it('waits for a picture that is still being prepared', async () => {
    let ready = () => {};
    prepare.wait = new Promise<void>((r) => { ready = r; });
    await openForm('bug');
    type('Pealkiri', 'Suur pilt');
    type('Mis juhtus?', 'Tekst');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.png')] } });
    fireEvent.submit(document.querySelector('form')!);
    await new Promise((r) => setTimeout(r, 20));
    expect(calls('board_add')).toHaveLength(0);
    ready();
    await screen.findByRole('button', { name: /^Eemalda pilt/ });
    click('Saada veateade');
    await waitFor(() => expect(calls('board_add')[0]?.[1].p_photos).toHaveLength(1));
  });
  it('shows similar ideas, and what is written stays while looking at one', async () => {
    await openForm('idea');
    type('Pealkiri', 'Esimese moodi');
    expect(screen.getByText('Sarnased ideed')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('heading', { name: 'Sarnased ideed' }).parentElement!).getByRole('button', { name: 'Esimene' }));
    expect(await screen.findByRole('heading', { name: 'Esimene' })).toBeTruthy();
    await back();
    expect(((await screen.findByLabelText('Pealkiri')) as HTMLInputElement).value).toBe('Esimese moodi');
    type('Pealkiri', '');
  });
  it('asks for a name before a picture is uploaded', async () => {
    nickname = null;
    await openForm('idea');
    type('Pealkiri', 'Nimega idee');
    click('Saada idee');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Sinu nimi' }), { target: { value: 'Mari' } });
    expect(calls('board_add')).toHaveLength(0);
    click('Salvesta');
    expect(await screen.findByRole('heading', { name: 'Nimega idee' })).toBeTruthy();
    expect(calls('board_add')).toHaveLength(1);
  });
  it('opens the form beside the list on a computer', async () => {
    wideScreen(true);
    await openForm('idea');
    expect(window.location.pathname).toBe('/');
    type('Pealkiri', 'Arvutist');
    click('Saada idee');
    expect(await screen.findByRole('heading', { name: 'Arvutist' })).toBeTruthy();
  });
});

describe('comments, reports, deleting', () => {
  const openItem = async (id = A) => { window.history.replaceState(null, '', `/ideed/${id}`); show(); await screen.findByRole('heading', { level: 1 }); };
  const menu = async (name: string) => { fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' }); return screen.findByRole('menu'); };

  it('sends a comment and shows it', async () => {
    await openItem();
    fireEvent.change(screen.getByLabelText('Kirjuta kommentaar'), { target: { value: ' Hea m\u00f5te ' } });
    click('Saada');
    expect(await screen.findByText('Hea m\u00f5te')).toBeTruthy();
    expect(calls('board_comment')[0][1]).toEqual({ p_item: A, p_body: 'Hea m\u00f5te' });
    expect((screen.getByLabelText('Kirjuta kommentaar') as HTMLTextAreaElement).value).toBe('');
  });
  it('reports what others wrote; own things can only be deleted', async () => {
    rows = [detail({ thread: [{ id: 7, name: 'Kalle', mine: false, admin: false, body: 'x', at: '2026-12-20T10:00:00Z', reported: false }] })];
    await openItem();
    const m = await menu('Valikud, Kalle');
    expect(within(m).queryByText('Kustuta')).toBeNull();
    fireEvent.click(within(m).getByText('Teata sobimatust sisust'));
    await waitFor(() => expect(calls('board_report')[0]?.[1]).toEqual({ p_item: A, p_comment: 7 }));
  });
  it('deletes an own item after asking, and goes to the list', async () => {
    rows = [detail({ mine: true }), detail({ id: B, title: 'Teine' })];
    await openItem();
    fireEvent.click(within(await menu('Valikud')).getByText('Kustuta'));
    const ask = await screen.findByRole('alertdialog');
    expect(calls('board_delete')).toHaveLength(0);
    fireEvent.click(within(ask).getByRole('button', { name: 'Kustuta' }));
    await waitFor(() => expect(calls('board_delete')[0]?.[1]).toEqual({ p_item: A, p_comment: null }));
    expect(await screen.findByRole('heading', { name: 'Ideed ja vead' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Esimene')).toBeNull());
  });
});

describe('admin tools', () => {
  const asAdmin = (o: Partial<BoardDetail> = {}) => { rows = rows.map((r) => ({ ...r, reports: 0, hidden: null, blocked: false, ...(r.id === A ? o : {}) })); };
  const manage = async () => {
    window.history.replaceState(null, '', `/ideed/${A}`);
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Halda' }));
    return screen.findByRole('dialog');
  };
  const press = (box: HTMLElement, name: string | RegExp) => fireEvent.click(within(box).getByRole('button', { name }));

  it('are not there when the database does not say admin', async () => {
    window.history.replaceState(null, '', `/ideed/${A}`);
    show();
    await screen.findByRole('heading', { name: 'Esimene' });
    expect(screen.queryByRole('button', { name: 'Halda' })).toBeNull();
  });
  it('saves a status and an answer', async () => {
    asAdmin();
    const box = await manage();
    expect((within(box).getByRole('button', { name: 'Salvesta' }) as HTMLButtonElement).disabled).toBe(true);
    press(box, 'Valmis');
    fireEvent.change(within(box).getByLabelText('Ametlik vastus'), { target: { value: ' Tehtud ' } });
    press(box, 'Salvesta');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls('board_answer')[0][1]).toEqual({ p_item: A, p_status: 'done', p_answer: 'Tehtud' });
    expect(screen.getByText('Tehtud')).toBeTruthy();
    expect(screen.getByText('Valmis')).toBeTruthy();
  });
  it('keeps an answer that could not be saved, also after closing', async () => {
    asAdmin();
    fail = 'network down';
    let box = await manage();
    fireEvent.change(within(box).getByLabelText('Ametlik vastus'), { target: { value: 'Pikk vastus' } });
    press(box, 'Salvesta');
    await waitFor(() => expect((within(box).getByRole('button', { name: 'Salvesta' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.keyDown(box, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fail = null;
    click('Halda');
    box = await screen.findByRole('dialog');
    expect((within(box).getByLabelText('Ametlik vastus') as HTMLTextAreaElement).value).toBe('Pikk vastus');
    press(box, 'Salvesta');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('merges only after asking, offers only the same kind, and opens the other one', async () => {
    asAdmin();
    const box = await manage();
    press(box, /^\u00dchenda teisega/);
    expect(within(box).queryByText('Kaart on hall')).toBeNull();
    expect(within(box).queryByRole('button', { name: /^Esimene/ })).toBeNull();
    press(box, /^Teine/);
    const ask = await screen.findByRole('alertdialog');
    expect(ask.textContent).toContain('Esimene');
    expect(calls('board_merge')).toHaveLength(0);
    fireEvent.click(within(ask).getByRole('button', { name: '\u00dchenda' }));
    expect(await screen.findByRole('heading', { name: 'Teine' })).toBeTruthy();
    expect(calls('board_merge')[0][1]).toEqual({ p_from: A, p_to: B });
    expect(window.location.pathname).toBe(`/ideed/${B}`);
  });
  it('hides, and shows again', async () => {
    asAdmin();
    press(await manage(), /^Peida/);
    expect(await screen.findByText('Peidetud')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    click('Halda');
    const box = await screen.findByRole('dialog');
    expect(within(box).queryByRole('button', { name: /^\u00dchenda/ })).toBeNull();
    press(box, /^N\u00e4ita uuesti/);
    await waitFor(() => expect(calls('board_hide').map((c) => c[1].p_hidden)).toEqual([true, false]));
  });
  it('does not offer to bring back what its author deleted', async () => {
    asAdmin({ hidden: 'author' });
    const box = await manage();
    expect(screen.getByText('Autor kustutas')).toBeTruthy();
    expect(within(box).queryByRole('button', { name: /^(Peida|N\u00e4ita|\u00dchenda)/ })).toBeNull();
  });
  it('blocks after asking, and never offers it for an own item', async () => {
    asAdmin();
    press(await manage(), /^Blokeeri kasutaja/);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Blokeeri' }));
    await waitFor(() => expect(calls('board_block')[0]?.[1]).toEqual({ p_item: A, p_comment: null }));
    cleanup();
    asAdmin({ mine: true });
    expect(within(await manage()).queryByRole('button', { name: /^Blokeeri/ })).toBeNull();
  });
  it('shows reports, filters by them and marks them as seen', async () => {
    asAdmin({ reports: 2 });
    show();
    await openList();
    click('Filtreeri');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('switch', { name: 'Ainult teatatud' }));
    await back();
    await waitFor(() => expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(1));
    click(/^Esimene/);
    fireEvent.click(await screen.findByRole('button', { name: 'M\u00e4rgi vaadatuks' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'M\u00e4rgi vaadatuks' })).toBeNull());
    expect(calls('board_reports_clear')[0][1]).toEqual({ p_item: A, p_count: 2 });
  });
  it('says what comes back when an item with merged ones is deleted', async () => {
    asAdmin({ merged: [{ id: B, title: 'Teine', body: '', name: 'Mari', reports: 0 }] });
    window.history.replaceState(null, '', `/ideed/${A}`);
    show();
    fireEvent.keyDown(await screen.findByRole('button', { name: 'Valikud' }), { key: 'Enter' });
    fireEvent.click(within(await screen.findByRole('menu')).getByText('Kustuta'));
    expect((await screen.findByRole('alertdialog')).textContent).toContain('Siia \u00fchendatud tulevad loendisse tagasi');
  });
  it('does not put an old draft over an answer that was given meanwhile', async () => {
    asAdmin();
    let box = await manage();
    fireEvent.change(within(box).getByLabelText('Ametlik vastus'), { target: { value: 'Vana mustand' } });
    cleanup();
    asAdmin({ answer: 'Uus vastus' });
    box = await manage();
    expect((within(box).getByLabelText('Ametlik vastus') as HTMLTextAreaElement).value).toBe('Uus vastus');
    expect((within(box).getByRole('button', { name: 'Salvesta' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('says so and loads the item again when somebody else was faster', async () => {
    asAdmin();
    const box = await manage();
    rpc.mockImplementationOnce(async () => { asAdmin({ status: 'done' }); return { data: false, error: null }; });
    press(box, 'Valmis');
    press(box, 'Salvesta');
    await waitFor(() => expect((within(box).getByRole('button', { name: 'Salvesta' }) as HTMLButtonElement).disabled).toBe(true));
    await waitFor(() => expect(calls('board_get').length).toBeGreaterThan(1));
  });
});

describe('what is new', () => {
  const dots = () => screen.queryAllByText(/^Midagi uut/).length;
  it('counts on the row in Pesa, marks the rows, and goes away after reading', async () => {
    rows = [detail({ isNew: true }), detail({ id: B, title: 'Teine', news: true })];
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Pesa' })[0]);
    expect(await screen.findByText('2 uut')).toBeTruthy();
    click(/^Ideed ja vead/);
    await waitFor(() => expect(dots()).toBe(2));
    await waitFor(() => expect(calls('board_seen')).toHaveLength(1));
    await back();
    expect(await screen.findByText('1 uus')).toBeTruthy(); // the new one was seen in the list, the comment was not read
    click(/^Ideed ja vead/);
    click(/^Midagi uut: Teine/);
    await waitFor(() => expect(calls('board_read')[0]?.[1]).toEqual({ p_item: B }));
    await back();
    await waitFor(() => expect(dots()).toBe(0));
    await back();
    await waitFor(() => expect(screen.queryByText(/^\d+ uu/)).toBeNull());
  });
  it('is not asked for people who do not see the board', async () => {
    auth.permissions = [];
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Pesa' })[0]);
    await screen.findByRole('heading', { name: 'Pesa' });
    expect(calls('board_news')).toHaveLength(0);
  });
  it('a hidden item is not marked as read', async () => {
    rows = [detail({ hidden: 'admin', reports: 0 })];
    window.history.replaceState(null, '', `/ideed/${A}`);
    show();
    await screen.findByRole('heading', { name: 'Esimene' });
    expect(calls('board_read')).toHaveLength(0);
  });
});

describe('the answer of the server is lost', () => {
  it('sends the same id again, and a new one after the text changed', async () => {
    fail = 'fetch failed';
    show();
    await openList();
    click('Lisa idee');
    fireEvent.change(await screen.findByLabelText('Pealkiri'), { target: { value: 'Kadunud vastus' } });
    for (const n of [1, 2]) {
      click('Saada idee');
      await waitFor(() => expect(calls('board_add')).toHaveLength(n));
      await screen.findByRole('button', { name: 'Saada idee' });
    }
    fireEvent.change(screen.getByLabelText('Pealkiri'), { target: { value: 'Teine tekst' } });
    fail = null;
    click('Saada idee');
    await screen.findByRole('heading', { name: 'Teine tekst' });
    const ids = calls('board_add').map((c) => c[1].p_id);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });
});
