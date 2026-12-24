// src/features/pesa/PesaTab.tsx
// P218c/P218d: Pesa, the user's own corner: Pesakast (Premium) and Seaded.
import { useState } from 'react';
import { ChevronRight, Settings } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import SettingsTab from '@/features/settings/SettingsTab';
import { Bar, eggSprite, Picture, type Sprite } from './PesakastArt';
import { Pesakast } from './Pesakast';
import { isReading, totals, waitingEggs } from './pesakastData';
import { eggsText, levelsText, T } from './pesakastTexts';
import { settingsPageOf, type PesaView } from './pesaNav';
import { usePesakast, type PesakastStore } from './usePesakast';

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

export function PesaTab({ view, onNavigate, onOpenMap }: PesaTabProps) {
  const { role, permissions, user, loading } = useAuth();
  const [lockOpen, setLockOpen] = useState(false);
  const settingsPage = settingsPageOf(view);
  const allowed = !!user && permissions.includes('pesakast.view');
  const store = usePesakast(allowed && !settingsPage ? user.id : null);

  if (settingsPage) {
    return (
      <SettingsTab
        page={settingsPage}
        onPageChange={(page) => onNavigate(page === 'home' ? 'seaded' : `seaded/${page}`)}
        onBack={() => onNavigate('hub')}
      />
    );
  }
  if (allowed && (view === 'pesakast' || view === 'pesakast/leht')) {
    return <Pesakast store={store} userId={user.id} view={view} onNavigate={onNavigate} onBack={() => onNavigate('hub')} onOpenMap={onOpenMap} />;
  }

  const hero = heroOf(store, allowed, loading);
  const openPesakast = () => {
    if (allowed) onNavigate('pesakast');
    else if (!loading) setLockOpen(true);
  };
  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto flex max-w-[720px] flex-col gap-3 px-4 pb-8 pt-6">
        <h1 className="mb-1 text-[26px] font-bold leading-tight">Pesa</h1>
        <button type="button" onClick={openPesakast} className="pk-wood pk-hero flex flex-col gap-3.5 p-4 text-left">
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
          onClick={() => onNavigate('seaded')}
          className="flex min-h-[72px] items-center gap-3.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
