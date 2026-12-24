// src/features/overview/RarityFindsLink.tsx
// P219: the way from Ulevaade to the list of rarity finds. Tase 1 gets the Premium lock.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Lock } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';

export function RarityFindsLink() {
  const { isAdmin, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [lockOpen, setLockOpen] = useState(false);
  const allowed = isAdmin || hasPermission(PERMISSIONS.alertGroups);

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
          <span className="block text-sm text-foreground/75">Leiu leht, asukoht ja vestlus</span>
        </span>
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
