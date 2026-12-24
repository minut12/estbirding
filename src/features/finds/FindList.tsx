// src/features/finds/FindList.tsx
// P219: mega, super and new species of the last 60 days, one row per species and county.
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bird } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FeatureVersionBadge } from '@/components/FeatureVersionBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { BackButton } from './BackButton';
import { datesText, errorText, levelLabel, statusText, whereText } from './findText';
import { listBlocked, listFinds, unblock, type Find } from './findsApi';
import { useAvatars } from './useBirdPictures';

function Row({ find, avatar }: { find: Find; avatar: string | undefined }) {
  return (
    <li className="border-t border-border">
      <Link to={`/leid/${find.id}`} className="flex gap-3 rounded-lg py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {avatar
          ? <img src={avatar} alt="" loading="lazy" className="h-[68px] w-[68px] shrink-0 rounded-xl object-cover" />
          : <span className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-xl bg-accent text-foreground/60"><Bird className="h-7 w-7" aria-hidden="true" /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold leading-snug">{find.species}</span>
          <span className="mt-0.5 block text-sm text-foreground/85">{whereText(find)}</span>
          <span className="block text-sm text-foreground/75">{levelLabel(find)}. {datesText(find)}</span>
          <span className={`mt-0.5 block text-sm font-semibold ${find.open ? 'text-primary' : 'text-foreground/75'}`}>
            {statusText(find)}
            {!!find.reports && <span className="ml-2 text-destructive">Teatatud: {find.reports}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

function BlockedNames() {
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: ['find-blocked'], queryFn: listBlocked });
  if (!data?.length) return null;
  const lift = async (name: string) => {
    try {
      if (!(await unblock(name))) throw new Error('nothing changed');
      await client.invalidateQueries({ queryKey: ['find-blocked'] });
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-base font-bold">Blokeeritud kasutajad</h2>
      <ul>
        {data.map((name) => (
          <li key={name} className="flex items-center justify-between gap-3 border-t border-border py-2">
            <span className="min-w-0 truncate">{name}</span>
            <Button variant="outline" className="min-h-11" onClick={() => { void lift(name); }}>Eemalda blokk</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FindList({ onBack }: { onBack: () => void }) {
  const { isAdmin } = useAuth();
  const avatars = useAvatars();
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['finds'], queryFn: listFinds, refetchInterval: 60_000 });
  const section = (title: string, finds: readonly Find[]) => finds.length > 0 && (
    <section className="mt-5">
      <h2 className="mb-2 text-base font-bold">{title}</h2>
      <ul>{finds.map((f) => <Row key={f.id} find={f} avatar={avatars[f.species]} />)}</ul>
    </section>
  );

  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-[720px] px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(12px+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2">
          <BackButton onClick={onBack} />
          <h1 className="text-[22px] font-bold">Harulduste leiud<FeatureVersionBadge id="harulduste-leiud" /></h1>
        </header>
        <p className="mt-1 text-sm leading-relaxed text-foreground/75">
          Mega- ja superharuldused ning Eestile uued liigid viimase 60 p&auml;eva jooksul. Allikad: Elurikkus ja eBird.
        </p>
        {data ? (
          <>
            {section('Vestlus avatud', data.filter((f) => f.open))}
            {section('Teised leiud', data.filter((f) => !f.open))}
            {data.length === 0 && <p className="py-10 text-center text-foreground/75">Viimase 60 p&auml;eva jooksul leide ei ole.</p>}
          </>
        ) : isPending ? (
          <p role="status" className="py-10 text-center text-foreground/75">Laadin&hellip;</p>
        ) : (
          <div className="flex flex-col items-center gap-3 py-10">
            <p role="alert">{errorText(error)}</p>
            <Button className="min-h-11" onClick={() => { void refetch(); }}>Proovi uuesti</Button>
          </div>
        )}
        {isAdmin && <BlockedNames />}
      </div>
    </div>
  );
}
