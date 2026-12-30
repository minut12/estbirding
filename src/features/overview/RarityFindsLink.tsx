// src/features/overview/RarityFindsLink.tsx
// P219: the way from Ulevaade to the list of rarity finds. Tase 1 gets the Premium lock.
// P243: a dark card with the newest find, in the look of the pages it opens.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Lock } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import { datesText, levelClass, levelShort, unreadBadge, unreadText, whereShort } from '@/features/finds/findText';
import { largePhoto, listFinds, type Find } from '@/features/finds/findsApi';
import { useAvatars, useSpeciesPhotos } from '@/features/finds/useBirdPictures';
import { cn } from '@/lib/utils';

const CARD = 'finds-look relative flex w-full overflow-hidden rounded-2xl border border-border bg-background text-left focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2';
const INTRO = 'Leiu leht, asukoht ja vestlus';

function NewestFind({ find }: { find: Find }) {
  const photo = useSpeciesPhotos([find.species])[find.species];
  const avatar = useAvatars()[find.species];
  const src = photo ? largePhoto(photo.url) : avatar;
  return (
    <>
      {src && <img src={src} alt="" className="absolute inset-y-0 right-0 h-full w-[72%] object-cover object-[50%_35%] min-[901px]:w-1/2" />}
      <span className="absolute inset-0 bg-[linear-gradient(90deg,hsl(var(--background))_28%,hsl(var(--background)/.82)_50%,hsl(var(--background)/.08)_82%),linear-gradient(transparent_45%,hsl(var(--background)/.75))] min-[901px]:bg-[linear-gradient(90deg,hsl(var(--background))_50%,hsl(var(--background)/.08)_82%)]" />
      <span className="relative mt-auto block pr-12">
        <span className="mb-1.5 inline-block rounded-full bg-primary px-2.5 py-1 text-xs font-extrabold leading-none text-primary-foreground">{levelShort(find)}</span>
        <b className="block text-[17px] font-extrabold leading-tight [overflow-wrap:anywhere]">{find.species}</b>
        <span className="mt-0.5 block text-sm leading-snug">{whereShort(find)}. {datesText(find).split(',')[0].split('\u2013').pop()}</span>
      </span>
    </>
  );
}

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
  const unreadLine = unreadText(unread);
  const newest = data.reduce<Find | undefined>((a, f) => (!a || f.last > a.last ? f : a), undefined);

  const open = () => {
    // An old { activeTab } in this entry would switch the tab when Back returns here (same as pesaNav).
    window.history.replaceState({ ...(window.history.state || {}), usr: null }, '');
    navigate('/leiud');
  };

  if (allowed) {
    return (
      <button type="button" onClick={open} className={cn(CARD, 'min-h-[158px] flex-col px-[17px] pb-3.5 pt-[15px]', newest && levelClass(newest))}>
        <span className={cn('relative z-10 block text-[23px] font-extrabold leading-tight tracking-[-.02em]', unreadLine && 'pr-20')}>Harulduste leiud</span>
        {newest ? <NewestFind find={newest} /> : <span className="mt-1 block text-sm text-muted-foreground">{INTRO}</span>}
        {unreadLine && (
          <>
            <span aria-hidden="true" className="absolute right-3.5 top-3.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-extrabold tabular-nums text-[#12201a]">{unreadBadge(unread)}</span>
            <span className="sr-only">. {unreadLine}</span>
          </>
        )}
        <span aria-hidden="true" className="absolute bottom-3.5 right-3.5 grid h-9 w-9 place-items-center rounded-full bg-foreground text-background"><ChevronRight className="h-5 w-5" /></span>
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setLockOpen(true)} className={cn(CARD, 'items-center gap-3 px-[17px] py-4')}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-card text-amber-400"><Lock className="h-5 w-5" aria-label="Premium" /></span>
        <span className="min-w-0">
          <span className="block text-[19px] font-extrabold leading-tight tracking-[-.02em]">Harulduste leiud</span>
          <span className="mt-1 block text-sm leading-snug text-foreground/85">{INTRO}</span>
        </span>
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
