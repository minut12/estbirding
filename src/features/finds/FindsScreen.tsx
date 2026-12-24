// src/features/finds/FindsScreen.tsx
// P219: full-screen layer over the app for /leiud (all finds) and /leid/<id> (one find). Premium only.
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthContext';
import { PERMISSIONS } from '@/features/auth/permissions';
import { FindList } from './FindList';
import { FindPage } from './FindPage';
import type { FindsRoute } from './findsRoute';

export function FindsScreen({ route }: { route: FindsRoute }) {
  const { role, isAdmin, hasPermission, refreshRole } = useAuth();
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, [route.view]);

  // The phone keyboard covers the page instead of making it shorter: keep the message box above it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      if (!box.current || vv.scale > 1.01) return;
      box.current.style.top = `${vv.offsetTop}px`;
      box.current.style.height = `${vv.height}px`;
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);

  // Opened from a push there is nothing to go back to: a find leads to the list, the list to the map.
  const back = () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate(route.view === 'find' ? '/leiud' : '/', { replace: true });
  };

  return (
    <div ref={box} tabIndex={-1} className="fixed inset-x-0 top-0 z-50 h-[100dvh] bg-background text-foreground outline-none">
      {role === null ? (
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <p role="status">Laadin&hellip;</p>
          <Button className="min-h-11" onClick={() => { void refreshRole(); }}>Proovi uuesti</Button>
          <Button variant="ghost" className="min-h-11" onClick={back}>Tagasi</Button>
        </div>
      ) : !isAdmin && !hasPermission(PERMISSIONS.alertGroups) ? (
        <div className="mx-auto flex h-full max-w-md flex-col items-start justify-center gap-3 p-6">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 text-amber-700"><Lock className="h-5 w-5" aria-hidden="true" /></span>
          <h1 className="text-2xl font-bold">Harulduste leiud</h1>
          <p className="text-base text-foreground/80">Premiumiga n&auml;ed k&otilde;iki mega- ja superharuldusi ning Eestile uusi liike ja saad teiste vaatlejatega vestelda. Tellimine tuleb peagi.</p>
          <Button className="mt-2 min-h-11 w-full" onClick={back}>Tagasi</Button>
        </div>
      ) : route.view === 'list' ? <FindList onBack={back} /> : <FindPage key={route.id} id={route.id} onBack={back} />}
    </div>
  );
}
