// src/features/finds/FindList.tsx
// P219: mega, super and new species of the last 60 days as photo tiles; finds with an open chat come first and big.
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bird, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FeatureVersionBadge } from '@/components/FeatureVersionBadge';
import { GuideButton } from '@/components/GuideButton';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/utils';
import { BackButton } from './BackButton';
import { datesText, errorText, levelClass, levelLabel, statusText, unreadBadge, unreadText, whereShort, whereText } from './findText';
import { largePhoto, listBlocked, listFinds, unblock, type Find } from './findsApi';
import { useAvatars, useSpeciesPhotos } from './useBirdPictures';

const TILE = 'relative block overflow-hidden bg-card text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background';

function Picture({ src }: { src: string | undefined }) {
  return src
    ? <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-[50%_35%]" />
    : <span className="absolute inset-0 grid place-items-center pb-12 text-white/45"><Bird className="h-12 w-12" aria-hidden="true" /></span>;
}

function Level({ find, big = false }: { find: Find; big?: boolean }) {
  return (
    <span className={cn('absolute rounded-full bg-primary font-extrabold text-primary-foreground', big ? 'left-3.5 top-3.5 px-3 py-1.5 text-[13px]' : 'left-2.5 top-2.5 px-2.5 py-1 text-xs')}>
      {big ? levelLabel(find) : { new: 'Uus liik', mega: 'Mega', super: 'Super' }[find.groups.includes('new') ? 'new' : find.groups.includes('mega') ? 'mega' : 'super']}
    </span>
  );
}

function OpenFind({ find, src }: { find: Find; src: string | undefined }) {
  const unread = unreadText(find);
  return (
    <li className={cn('min-[901px]:col-span-2 min-[901px]:row-span-2', levelClass(find))}>
      <Link to={`/leid/${find.id}`} className={cn(TILE, 'h-[292px] rounded-3xl min-[901px]:h-full min-[901px]:rounded-[28px]')}>
        <Picture src={src} />
        <span className="absolute inset-0 bg-[linear-gradient(rgba(15,27,21,0)_35%,rgba(15,27,21,.94)_86%)]" />
        <Level find={find} big />
        {unread && (
          <span aria-hidden="true" className="absolute right-3.5 top-3.5 flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-extrabold text-[#12201a]">
            <MessageCircle className="h-[15px] w-[15px]" />{unreadBadge(find)}
          </span>
        )}
        <span className="absolute inset-x-[18px] bottom-4">
          <b className="block text-balance text-[29px] font-extrabold leading-[1.05] tracking-[-.02em] min-[901px]:text-[42px] min-[1800px]:text-[52px]">{find.species}</b>
          <span className="mt-1.5 block text-[15px]">{whereText(find)}. {datesText(find)}</span>
          <span className="mt-2.5 flex items-center gap-2 text-sm font-bold text-primary">
            <MessageCircle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {unread || statusText(find)}{!!find.reports && `. Teatatud: ${find.reports}`}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ClosedFind({ find, src }: { find: Find; src: string | undefined }) {
  return (
    <li className={levelClass(find)}>
      <Link to={`/leid/${find.id}`} className={cn(TILE, 'h-[196px] rounded-[18px] min-[901px]:h-full min-[901px]:rounded-[20px]')}>
        <Picture src={src} />
        <span className="absolute inset-0 bg-[linear-gradient(rgba(15,27,21,0)_25%,rgba(15,27,21,.93)_78%)]" />
        <Level find={find} />
        <span className="absolute inset-x-3 bottom-[11px]">
          <b className="block text-balance text-[17px] font-extrabold leading-[1.15] [overflow-wrap:anywhere] min-[901px]:text-lg min-[1800px]:text-[21px]">{find.species}</b>
          <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-[#dbe5de]">{whereShort(find)}</span>
          <span className="block text-[13px] leading-snug text-[#dbe5de]">{datesText(find).split(',')[0]}{find.protected && ', kaitsealune'}</span>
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
    <section className="mt-7">
      <h2 className="mb-2 text-lg font-extrabold">Blokeeritud kasutajad</h2>
      <ul>
        {data.map((name) => (
          <li key={name} className="flex items-center justify-between gap-3 border-t border-border py-2">
            <span className="min-w-0 truncate">{name}</span>
            <Button variant="secondary" className="min-h-11 bg-card text-foreground hover:bg-accent" onClick={() => { void lift(name); }}>Eemalda blokk</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FindList({ onBack }: { onBack: () => void }) {
  const { isAdmin } = useAuth();
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['finds'], queryFn: listFinds, refetchInterval: 60_000 });
  const avatars = useAvatars();
  const photos = useSpeciesPhotos((data ?? []).map((f) => f.species));
  const open = (data ?? []).filter((f) => f.open);
  const closed = (data ?? []).filter((f) => !f.open);
  const credits = [...new Set(Object.values(photos).map((p) => p.credit.replace(/^iNaturalist \u00a9 /, '')))];

  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-[960px] px-3.5 min-[901px]:max-w-[1520px] min-[901px]:px-7 min-[1800px]:max-w-[2040px] pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(14px+env(safe-area-inset-top))]">
        <header className="flex items-center gap-1.5 pl-2">
          <BackButton onClick={onBack} />
          <h1 className="text-[27px] font-extrabold leading-tight tracking-[-.02em]">Harulduste leiud<FeatureVersionBadge id="harulduste-leiud" /><GuideButton topic="leiud" premium /></h1>
        </header>
        {data ? (
          <>
            {/* On a desktop both lists share one grid; an open find takes the room of four tiles. */}
            <div className="min-[901px]:mt-3 min-[901px]:grid min-[901px]:auto-rows-[220px] min-[901px]:grid-flow-dense min-[901px]:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] min-[901px]:gap-3 min-[1800px]:auto-rows-[300px] min-[1800px]:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] min-[1800px]:gap-4">
            {open.length > 0 && (
              <ul aria-label="Vestlus avatud" className="mt-3 grid min-[901px]:contents grid-cols-[repeat(auto-fit,minmax(min(100%,330px),1fr))] gap-2.5">
                {open.map((f) => <OpenFind key={f.id} find={f} src={photos[f.species] ? largePhoto(photos[f.species].url) : avatars[f.species]} />)}
              </ul>
            )}
            {closed.length > 0 && (
              <>
                {open.length > 0 && <h2 className="mx-1 mb-2.5 mt-5 text-lg font-extrabold min-[901px]:hidden">Teised leiud</h2>}
                <ul aria-label="Teised leiud" className="mt-3 grid min-[901px]:contents grid-cols-[repeat(auto-fill,minmax(min(46%,200px),1fr))] gap-2.5">
                  {closed.map((f) => <ClosedFind key={f.id} find={f} src={photos[f.species]?.url ?? avatars[f.species]} />)}
                </ul>
              </>
            )}
            </div>
            {data.length === 0 && <p className="py-10 text-center text-muted-foreground">Viimase 60 p&auml;eva jooksul leide ei ole.</p>}
            <p className="mx-1 mt-5 text-[13px] leading-normal text-muted-foreground">
              Mega- ja superharuldused ning Eestile uued liigid viimase 60 p&auml;eva jooksul. Allikad: Elurikkus ja eBird.
              {credits.length > 0 && <> Fotod: iNaturalist &copy; {credits.join('; ')}.</>}
            </p>
          </>
        ) : isPending ? (
          <p role="status" className="py-10 text-center text-muted-foreground">Laadin&hellip;</p>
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
