// src/features/overview/RarityFindsLink.tsx
// P219: the way from Ulevaade to the list of rarity finds. Tase 1 gets the Premium lock.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Lock } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import { unreadText } from '@/features/finds/findText';
import { listFinds } from '@/features/finds/findsApi';

export function RarityFindsLink() {
  const { isAdmin, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [lockOpen, setLockOpen] = useState(false);
  const allowed = isAdmin || hasPermission(PERMISSIONS.alertGroups);
  // Same query as the list, so opening it shows the finds at once.
  const { data = [] } = useQuery({ queryKey: ['finds'], queryFn: listFinds, enabled: allowed, refetchInterval: 60_000 });
  const unread = {
    newTexts: data.reduce((n, f) => n + f.newTexts, 0),
    newPhotos: data.reduce((n, f) => n + f.newPhotos, 0),
  };
  const unreadLine = allowed ? unreadText(unread) : '';

  const open = () => {
    if (!allowed) { setLockOpen(true); return; }
    // An old { activeTab } in this entry would switch the tab when Back returns here (same as pesaNav).
    window.history.replaceState({ ...(window.history.state || {}), usr: null }, '');
    navigate('/leiud');
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="flex min-h-[60px] w-full items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Harulduste leiud</span>
          <span className={unreadLine ? 'block text-sm font-semibold' : 'block text-sm text-foreground/75'}>{unreadLine || 'Leiu leht, asukoht ja vestlus'}</span>
        </span>
        {unreadLine && (
          <span aria-hidden="true" className="grid h-[26px] min-w-[26px] shrink-0 place-items-center rounded-full bg-[#c93a26] px-[7px] text-sm font-extrabold tabular-nums text-white">
            {unread.newTexts + unread.newPhotos}
          </span>
        )}
        {allowed
          ? <ChevronRight className="h-5 w-5 shrink-0 text-foreground/65" aria-hidden="true" />
          : <Lock className="h-[18px] w-[18px] shrink-0 text-amber-800 dark:text-amber-400" aria-label="Premium" />}
      </button>
      <PremiumLockSheet
        open={lockOpen}
        onOpenChange={setLockOpen}
        title={<>Harulduste leiud</>}
        body={<>Premiumiga n&auml;ed k&otilde;iki mega- ja superharuldusi ning Eestile uusi liike ja saad teiste vaatlejatega vestelda. Tellimine tuleb peagi.</>}
      />
    </>
  );
}
