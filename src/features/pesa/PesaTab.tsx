// src/features/pesa/PesaTab.tsx
// P218c: Pesa, the user's own corner: Pesakast (coming) and Seaded.
import { ChevronRight, Settings } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import SettingsTab from '@/features/settings/SettingsTab';
import { settingsPageOf, type PesaView } from './pesaNav';
import nestUrl from './nest.png';

type PesaTabProps = { view: PesaView; onNavigate: (view: PesaView) => void };

export function PesaTab({ view, onNavigate }: PesaTabProps) {
  const { role } = useAuth();
  if (view !== 'hub') {
    return (
      <SettingsTab
        page={settingsPageOf(view)}
        onPageChange={(page) => onNavigate(page === 'home' ? 'seaded' : `seaded/${page}`)}
        onBack={() => onNavigate('hub')}
      />
    );
  }
  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto flex max-w-[720px] flex-col gap-3 px-4 pb-8 pt-6">
        <h1 className="mb-1 text-[26px] font-bold leading-tight">Pesa</h1>
        <section className="flex items-center gap-3.5 rounded-[10px] border-[3px] border-[#20140b] bg-[#5b3a21] p-4 text-[#ffeec9] shadow-[inset_3px_3px_0_#8a5f38,inset_-3px_-3px_0_#3d2514]">
          <span className="m-[9px] grid h-[84px] w-[84px] shrink-0 place-items-center rounded-full bg-[#1c110a] shadow-[0_0_0_5px_#20140b,0_0_0_9px_#c79a5f]">
            <img src={nestUrl} alt="" className="h-16 w-16 [image-rendering:pixelated]" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[24px] font-bold leading-tight text-[#ffd34d]">Pesakast</h2>
            <p className="mt-1 text-[15px] leading-snug">Sinu saavutused. Tulekul.</p>
          </div>
        </section>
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
    </div>
  );
}
