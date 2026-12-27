// src/features/pesa/PesaTab.tsx
// P218c/P218d: Pesa, the user's own corner: Pesakast (Premium), Minu liigid maakonniti (Premium) and Seaded.
import { useState } from 'react';
import { ChevronRight, MessageCirclePlus, Settings } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import { canSeeBoard } from '@/features/board/boardAccess';
import { BoardPage } from '@/features/board/BoardPage';
import { T as BOARD } from '@/features/board/boardText';
import SettingsTab from '@/features/settings/SettingsTab';
import { Bar, eggSprite, Picture, type Sprite } from './PesakastArt';
import { Counties } from './Counties';
import { Pesakast } from './Pesakast';
import { isReading, nameMissing, totals, waitingEggs, type PesakastData } from './pesakastData';
import { countiesText, eggsText, levelsText, T } from './pesakastTexts';
import { settingsPageOf, type PesaView } from './pesaNav';
import { usePesakast, type PesakastStore } from './usePesakast';

const ROW = 'flex min-h-[72px] items-center gap-3.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

type PesaTabProps = { view: PesaView; onNavigate: (view: PesaView) => void; onOpenMap: () => void };

function heroOf({ data, problem }: PesakastStore, allowed: boolean, authLoading: boolean): { picture: Sprite; text: string; bar?: { got: number; all: number } } {
  if (!allowed) return authLoading ? { picture: 'nest', text: T.hubPlain } : { picture: 'lock', text: T.hubLocked };
  if (!data) return { picture: 'nest', text: problem ? T.hubFailed : T.hubPlain };
  if (data.state === 'no_name') return { picture: 'nest', text: T.hubNoName };
  if (data.state === 'invalid_name' || (data.state === 'not_found' && !data.records)) return { picture: 'nest', text: T.hubCheckName };
  if (isReading(data)) return { picture: 'nest', text: problem ? T.slow : T.hubReading, bar: data.records ? totals(data) : undefined };
  if (!data.records) return { picture: 'nest', text: T.hubPlain };
  const eggs = waitingEggs(data);
  return { picture: eggs.length ? eggSprite(eggs[0].earned) : 'nest', text: eggsText(eggs.length), bar: totals(data) };
}

function countiesLineOf(d: PesakastData | null): string {
  if (!d) return T.countiesPlain;
  if (nameMissing(d)) return T.countiesNoName;
  if (d.records) return countiesText(d);
  return isReading(d) ? T.hubReading : T.countiesPlain;
}

export function PesaTab({ view, onNavigate, onOpenMap }: PesaTabProps) {
  const { role, permissions, user, loading } = useAuth();
  const board = canSeeBoard(role, permissions);
  const boardStep = view === 'ideed' || view === 'ideed/filter';
  const [lockOpen, setLockOpen] = useState(false);
  const [county, setCounty] = useState<string>(); // the one a Pesakast sheet asked to open
  const settingsPage = settingsPageOf(view);
  const allowed = !!user && permissions.includes('pesakast.view');
  const store = usePesakast(allowed && !settingsPage && !boardStep ? user.id : null);

  if (settingsPage) {
    return (
      <SettingsTab
        page={settingsPage}
        onPageChange={(page) => onNavigate(page === 'home' ? 'seaded' : `seaded/${page}`)}
        onBack={() => onNavigate('hub')}
      />
    );
  }
  if (allowed && (view === 'maakonnad' || view === 'maakonnad/leht')) {
    return (
      <Counties
        store={store} sheetStep={view === 'maakonnad/leht'} onSheet={(open) => onNavigate(open ? 'maakonnad/leht' : 'maakonnad')}
        onBack={() => onNavigate('hub')} onOpenName={() => onNavigate('pesakast')}
      />
    );
  }
  if (board && boardStep) {
    return (
      <BoardPage
        filterOpen={view === 'ideed/filter'} onFilterOpen={(open) => onNavigate(open ? 'ideed/filter' : 'ideed')}
        onBack={() => onNavigate('hub')}
      />
    );
  }
  if (allowed && view !== 'hub' && !boardStep) {
    const counties = view === 'pesakast/maakonnad' || view === 'pesakast/maakonnad/leht';
    return (
      <>
        {/* Stays mounted under the county page, so Back finds the same place. */}
        <div className={counties ? 'invisible' : undefined}>
          <Pesakast
            store={store} userId={user.id} covered={counties} view={view === 'pesakast/leht' ? view : 'pesakast'} onNavigate={onNavigate}
            onBack={() => onNavigate('hub')} onOpenMap={onOpenMap} onOpenCounties={(county) => { setCounty(county); onNavigate('pesakast/maakonnad'); }}
          />
        </div>
        {counties && (
          <Counties
            start={county} store={store} sheetStep={view === 'pesakast/maakonnad/leht'}
            onSheet={(open) => { setCounty(undefined); onNavigate(open ? 'pesakast/maakonnad/leht' : 'pesakast/maakonnad'); }}
            onBack={() => onNavigate('pesakast')} onOpenName={() => onNavigate('pesakast')}
          />
        )}
      </>
    );
  }

  const hero = heroOf(store, allowed, loading);
  const openPremium = (page: 'pesakast' | 'maakonnad') => {
    if (allowed) onNavigate(page);
    else if (!loading) setLockOpen(true);
  };
  const { data } = store;
  const countiesLine = allowed ? countiesLineOf(data) : loading ? T.countiesPlain : T.countiesLocked;
  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto flex max-w-[720px] flex-col gap-3 px-4 pb-8 pt-6">
        <h1 className="mb-1 text-[26px] font-bold leading-tight">Pesa</h1>
        <button type="button" onClick={() => openPremium('pesakast')} className="pk-wood pk-hero flex flex-col gap-3.5 p-4 text-left">
          <span className="flex items-center gap-3.5">
            <span className="pk-hole m-[9px] h-[104px] w-[104px] shadow-[0_0_0_5px_#20140b,0_0_0_9px_#c79a5f]">
              <Picture name={hero.picture} size={80} className={hero.picture.startsWith('e') ? 'pk-wob' : undefined} />
            </span>
            <span className="min-w-0">
              <span className="pk-font block text-[24px] min-[360px]:text-[32px] leading-none text-[#ffd34d]">{T.title}</span>
              <span className="mt-1.5 block text-[15px] leading-snug">{hero.text}</span>
            </span>
          </span>
          {hero.bar && (
            <span className="flex items-center gap-2.5 text-[14px] font-semibold">
              <Bar got={hero.bar.got} all={hero.bar.all} className="bg-[#1c110a]" /><span className="whitespace-nowrap">{levelsText(hero.bar.got, hero.bar.all)}</span>
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => openPremium(data && nameMissing(data) ? 'pesakast' : 'maakonnad')}
          className={ROW}
        >
          <Picture name="maakonnas" size={48} />
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">{T.counties}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{countiesLine}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
        {board && (
          <button type="button" onClick={() => onNavigate('ideed')} className={ROW}>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-accent text-primary">
              <MessageCirclePlus className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold">{BOARD.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{BOARD.hubLine}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigate('seaded')}
          className={ROW}
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-accent text-primary">
            <Settings className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">Seaded</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{role === 'user_level_1' ? 'Teavitused ja konto' : 'Teavitused, vaatleja nimi, konto'}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </div>
      <PremiumLockSheet open={lockOpen} onOpenChange={setLockOpen} title={T.lockTitle} body={T.lockBody} />
    </div>
  );
}
