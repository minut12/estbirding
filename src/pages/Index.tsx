import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { KaartIcon, UlevaadeIcon, UudisedIcon, UritusedIcon, PesaIcon, type NavIcon } from '@/components/icons/NavIcons';
import MapTab from '@/features/map/MapTab';
import NewsTab from '@/features/news/NewsTab';
import EventsTab from '@/features/events/EventsTab';
import OverviewTab from '@/features/overview/OverviewTab';

import { PesaTab } from '@/features/pesa/PesaTab';
import { goToPesaView, readPesaView, type PesaView } from '@/features/pesa/pesaNav';
import { FindsScreen } from '@/features/finds/FindsScreen';
import { findsRoute } from '@/features/finds/findsRoute';
import { BoardScreen } from '@/features/board/BoardScreen';
import { boardRoute } from '@/features/board/boardRoute';
import { rememberPage } from '@/features/board/appInfo';
import VersionBanner from '@/components/VersionBanner';
import { cn } from '@/lib/utils';
import { refreshSpeciesMetaFromCloud } from '@/lib/speciesMetaCloud';
import { getMyProfile } from '@/services/profile';
import { useAuth } from '@/features/auth/AuthContext';
import { maps } from '@/features/map/config';
import { resolveAllowedMapSelection } from '@/features/map/access';

type Tab = 'kaart' | 'ulevaade' | 'uudised' | '\u00fcritused' | 'pesa';

const NEWS_HASHES = new Set(['#news', '#news-article']);

function resolveInitialTab(): Tab {
  if (readPesaView() !== 'hub') return 'pesa';
  if (typeof window !== 'undefined' && window.location.pathname === '/ulevaade') return 'ulevaade';
  const routerTab = window.history.state?.usr?.estbirding?.activeTab;
  if (routerTab === 'seaded') return 'pesa';
  const stateTab = window.history.state?.estbirding?.activeTab;
  if (stateTab === 'uudised') return 'uudised';
  if (NEWS_HASHES.has(window.location.hash)) return 'uudised';
  return 'kaart';
}

const tabs: { id: Tab; label: string; icon: NavIcon }[] = [
  { id: 'kaart', label: 'Kaart', icon: KaartIcon },
  { id: 'ulevaade', label: 'Ülevaade', icon: UlevaadeIcon },
  { id: 'uudised', label: 'Uudised', icon: UudisedIcon },
  { id: 'üritused', label: 'Üritused', icon: UritusedIcon },
  { id: 'pesa', label: 'Pesa', icon: PesaIcon },
];

export default function Index() {
  const { role, permissions } = useAuth();
  const location = useLocation();
  const [active, setActive] = useState<Tab>(() => resolveInitialTab());
  // P219: opened from a push, the find comes first; the map underneath loads when it is needed.
  const finds = findsRoute(location.pathname);
  const boardItem = boardRoute(location.pathname); // P226
  const layer = !!finds || !!boardItem;
  const [tabsNeeded, setTabsNeeded] = useState(!layer);
  if (!layer && !tabsNeeded) setTabsNeeded(true);
  const [selectedMapId, setSelectedMapId] = useState<string>('');
  const [pesaView, setPesaView] = useState<PesaView>(readPesaView);
  useEffect(() => { if (active !== 'pesa' && !layer) rememberPage(active, selectedMapId); }, [active, selectedMapId, layer]); // P226e: for a bug report
  const leavingPesaFor = useRef<Tab | null>(null);
  const backTimer = useRef(0); // set while the browser is going back inside Pesa

  // P218c: leaving Pesa from inside Seaded first takes its history steps along, so Back never hits a dead one.
  const finishLeavingPesa = () => {
    const next = leavingPesaFor.current;
    if (!next) return false;
    leavingPesaFor.current = null;
    setPesaView('hub');
    setActive(next);
    return true;
  };
  const openPesaView = (view: PesaView) => {
    if (backTimer.current) return; // a double tap must not go back twice
    if (goToPesaView(view)) { setPesaView(view); return; }
    backTimer.current = window.setTimeout(() => { backTimer.current = 0; finishLeavingPesa(); }, 1500); // in case the browser never answers
  };
  const selectTab = (id: Tab) => {
    if (backTimer.current || (active === 'pesa' && readPesaView() !== 'hub')) {
      leavingPesaFor.current = id;
      openPesaView('hub');
      return;
    }
    setActive(id);
  };

  // P93b/P93f: classic sidebar + Tolge page removed; migrate/clear leftovers.
  useEffect(() => {
    try {
      if (localStorage.getItem('estbirding.sidebarUi') === 'classic') localStorage.setItem('estbirding.sidebarUi', 'new');
      localStorage.removeItem('estbirding.proxyBase');
    } catch {}
  }, []);

  // location.key is in the deps because the tab bar is pure state (setActive) and never navigates:
  // after Ülevaade -> Kaart the pathname is still /ulevaade while active is 'kaart', so the iframe's
  // OPEN_ULEVAADE push to the same path would not re-run this effect and the tab would never switch.
  // location.state is left out (P218c): Pesa clears it in its entries, and Back must not re-run an old jump.
  useEffect(() => {
    if (location.pathname === '/ulevaade') { if (readPesaView() === 'hub') setActive('ulevaade'); return; }
    const nav = (location.state as { estbirding?: { activeTab?: string } } | null)?.estbirding;
    if (location.pathname === '/' && nav?.activeTab === 'kaart') setActive('kaart');
    // From /admin/users straight to Seaded, from a linked idea to the list; once (goToPesaView clears the router state).
    const step = nav?.activeTab === 'seaded' || nav?.activeTab === 'ideed' ? nav.activeTab : null;
    if (location.pathname === '/' && step && window.history.state?.usr) {
      setActive('pesa');
      openPesaView(step);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.key]);

  useEffect(() => {
    const resolved = resolveAllowedMapSelection({ role, permissions, maps, requestedId: selectedMapId });
    if (resolved && resolved.id !== selectedMapId) {
      setSelectedMapId(resolved.id);
    }
  }, [permissions, role, selectedMapId]);

  useEffect(() => {
    getMyProfile().catch(() => {});
    refreshSpeciesMetaFromCloud({ force: true }).catch(() => {});
    const id = window.setInterval(() => {
      refreshSpeciesMetaFromCloud().catch(() => {});
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      window.clearTimeout(backTimer.current);
      backTimer.current = 0;
      const view = readPesaView();
      if (leavingPesaFor.current && view !== 'hub') { openPesaView('hub'); return; } // a step was still left
      if (finishLeavingPesa()) return;
      setPesaView(view);
      if (view !== 'hub') { setActive('pesa'); return; }
      const stateTab = window.history.state?.estbirding?.activeTab;
      if (stateTab === 'uudised' || NEWS_HASHES.has(window.location.hash)) {
        setActive('uudised');
      } else if (window.location.pathname === '/') {
        setActive((prev) => (prev === 'uudised' ? 'kaart' : prev)); // P214
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only refs, setters and window.history are used
  }, []);

  useEffect(() => {
    if (active !== 'uudised') {
      // P214: leaving Uudised clears #news and its history state, so a reload does not reopen Uudised
      const st = window.history.state;
      if (NEWS_HASHES.has(window.location.hash) || st?.estbirding?.activeTab === 'uudised') {
        window.history.replaceState(
          { ...(st || {}), estbirding: undefined, estbirdingNews: undefined },
          '',
          window.location.pathname + window.location.search,
        );
      }
      return;
    }
    const nextHash = NEWS_HASHES.has(window.location.hash) ? window.location.hash : '#news';
    window.history.replaceState(
      {
        ...(window.history.state || {}),
        estbirding: { ...(window.history.state?.estbirding || {}), activeTab: 'uudised' },
        estbirdingNews: window.history.state?.estbirdingNews || { view: 'list' },
      },
      '',
      nextHash,
    );
  }, [active]);

  // React 18 has no typed `inert`; the attribute keeps focus and screen readers out of what the layer covers.
  const under = layer ? ({ inert: '' } as Record<string, string>) : {};
  return (
    <div className="relative flex flex-col h-[100dvh] min-h-[100dvh] bg-background overflow-hidden">
      {!layer && <VersionBanner />}
      {finds && <FindsScreen route={finds} />}
      {boardItem && <BoardScreen id={boardItem} />}

      <div {...under} className="flex-1 min-h-0 overflow-hidden relative max-[900px]:pb-[calc(84px+env(safe-area-inset-bottom))]">
        <div className={active === 'kaart' ? 'absolute inset-0' : 'absolute inset-0 invisible pointer-events-none'}>
          {tabsNeeded && <MapTab isActive={active === 'kaart' && !layer} onMapChange={setSelectedMapId} />}
        </div>
        {active === 'ulevaade' && <OverviewTab />}
        {active === 'uudised' && <NewsTab />}
        {active === 'üritused' && <EventsTab />}
        {active === 'pesa' && <PesaTab view={pesaView} onNavigate={openPesaView} onOpenMap={() => selectTab('kaart')} />}
      </div>

      <nav {...under} data-app-nav="bar" className="flex justify-center border-t border-border bg-card px-1.5 pt-1.5 pb-[calc(10px+env(safe-area-inset-bottom))] max-[900px]:hidden">
        <div className="flex w-full max-w-[600px]">
          {tabs.map(({ id, label, icon: Icon }) => {
            const on = active === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'flex-1 min-w-0 flex flex-col items-center gap-1 pt-1.5 pb-0.5 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                  on ? 'text-primary' : 'text-foreground/75 hover:text-foreground'
                )}
              >
                <span className="relative flex h-8 w-14 items-center justify-center">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-0 rounded-full bg-primary/15 transition-[transform,opacity] duration-300 [transition-timing-function:cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none',
                      on ? 'scale-x-100 opacity-100' : 'scale-x-50 opacity-0'
                    )}
                  />
                  <Icon active={on} className="relative h-[22px] w-[22px]" />
                </span>
                <span className={cn('text-[11.5px] leading-[14px] tracking-[-0.005em]', on ? 'font-bold text-foreground' : 'font-medium')}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <nav
        {...under}
        data-app-nav="dock"
        className="min-[901px]:hidden absolute z-40 left-1/2 -translate-x-1/2 bottom-[calc(12px+env(safe-area-inset-bottom))] max-w-[calc(100vw-16px)] flex gap-1 p-1.5 rounded-3xl border border-border bg-card/90 backdrop-blur-md shadow-[0_10px_30px_rgba(34,42,38,0.16),0_1px_2px_rgba(34,42,38,0.08)]"
      >
        {tabs.map(({ id, label, icon: Icon }) => {
          const on = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              aria-current={on ? 'page' : undefined}
              aria-label={label}
              className={cn(
                'h-12 min-w-12 px-[13px] flex items-center justify-center rounded-[18px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary active:scale-[0.97] motion-reduce:transform-none',
                on ? 'gap-2 bg-primary text-primary-foreground' : 'gap-0 text-foreground/75'
              )}
            >
              <Icon active={on} className="h-[22px] w-[22px] shrink-0" />
              <span
                aria-hidden="true"
                className={cn(
                  'overflow-hidden whitespace-nowrap text-[13px] font-bold tracking-[-0.005em] transition-[max-width] duration-300 [transition-timing-function:cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none',
                  on ? 'max-w-24' : 'max-w-0'
                )}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
