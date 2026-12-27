// src/features/pesa/pesaNav.ts
// P218c: the steps inside the Pesa tab (hub -> Seaded -> one settings page, hub -> Pesakast -> an open egg or info
// sheet, and Minu liigid maakonniti with one open county from the hub or from Pesakast), one browser history entry per step, so the phone's back button goes one step back. The step lives in history.state.estbirding, next to Uudised's.
export type SettingsPage = 'home' | 'news' | 'species' | 'event_log' | 'versions';
type SettingsView = 'seaded' | `seaded/${Exclude<SettingsPage, 'home'>}`;
export type PesakastView = 'pesakast' | 'pesakast/leht';
export type CountiesView = 'maakonnad' | 'maakonnad/leht' | 'pesakast/maakonnad' | 'pesakast/maakonnad/leht';
/** P226: the list of ideas and bugs, and its filter sheet. */
export type BoardView = 'ideed' | 'ideed/filter';
export type PesaView = 'hub' | SettingsView | PesakastView | CountiesView | BoardView;

const VIEWS: readonly PesaView[] = ['seaded', 'seaded/news', 'seaded/species', 'seaded/event_log', 'seaded/versions', 'pesakast', 'pesakast/leht',
  'maakonnad', 'maakonnad/leht', 'pesakast/maakonnad', 'pesakast/maakonnad/leht', 'ideed', 'ideed/filter'];

type HistoryState = { usr?: unknown; estbirding?: { activeTab?: string; pesa?: string } } | null;

function pesaDepth(view: PesaView): number {
  return view === 'hub' ? 0 : view.split('/').length;
}

/** null = the step is not in Seaded. */
export function settingsPageOf(view: PesaView): SettingsPage | null {
  if (view === 'seaded') return 'home';
  return view.startsWith('seaded/') ? (view.slice('seaded/'.length) as SettingsPage) : null;
}

/** The step the current history entry stands for. */
export function readPesaView(): PesaView {
  const nav = (window.history.state as HistoryState)?.estbirding;
  return (nav?.activeTab === 'pesa' && VIEWS.find((v) => v === nav.pesa)) || 'hub';
}

/** Moves to a step. Returns false when the browser goes back instead: the popstate event then shows the step. */
export function goToPesaView(next: PesaView): boolean {
  const state = window.history.state as HistoryState;
  const steps = pesaDepth(next) - pesaDepth(readPesaView());
  if (steps < 0) {
    window.history.go(steps);
    return false;
  }
  // usr is React Router's location.state. An old { activeTab } in it would switch the tab again when Back returns here.
  const base = { ...(state || {}), usr: null };
  if (steps > 0) window.history.replaceState(base, '');
  const entry = { ...base, estbirding: { activeTab: 'pesa', pesa: next } };
  if (steps > 0) window.history.pushState(entry, '');
  else if (next !== 'hub') window.history.replaceState(entry, '');
  return true;
}
