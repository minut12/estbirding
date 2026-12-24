// src/features/finds/FindPage.tsx
// P219: one find on the whole screen: photo, place, four marks and the chat.
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bird, Car, CircleX, Eye, Heart, MapPin, Navigation, ShieldCheck, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FindChat } from './FindChat';
import { BackButton } from './BackButton';
import { errorText, factsText, levelClass, levelLabel, sourceText, whereText } from './findText';
import { getFind, largePhoto, setMark, type FindDetail, type MarkKind } from './findsApi';
import { useAvatars, useSpeciesPhotos } from './useBirdPictures';

const MARKS: readonly { readonly kind: MarkKind; readonly label: string; readonly icon: LucideIcon }[] = [
  { kind: 'like', label: 'Meeldib', icon: Heart },
  { kind: 'going', label: 'Olen teel', icon: Car },
  { kind: 'seen', label: 'N\u00e4gin', icon: Eye },
  { kind: 'missed', label: 'Ei leidnud', icon: CircleX },
];

const ACTION = 'flex h-[52px] items-center justify-center gap-2 rounded-2xl text-base focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary';

function Marks({ find }: { find: FindDetail }) {
  const client = useQueryClient();
  const mark = useMutation({
    mutationFn: ({ kind, on }: { kind: MarkKind; on: boolean }) => setMark(find.id, kind, on),
    onSuccess: (next) => {
      client.setQueryData<FindDetail>(['find', find.id], (old) => (old ? { ...old, ...next } : old));
      void client.invalidateQueries({ queryKey: ['finds'] });
    },
    onError: (e) => toast.error(errorText(e), { position: 'top-center' }),
  });
  const shown = find.protected ? MARKS.slice(0, 1) : MARKS;
  return (
    <div className="grid max-w-[460px] grid-cols-4">
      {shown.map(({ kind, label, icon: Icon }) => {
        const on = find.mine.includes(kind);
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            disabled={find.blocked || (kind !== 'like' && !find.open)}
            onClick={() => { if (!mark.isPending) mark.mutate({ kind, on: !on }); }}
            className="group flex flex-col items-center gap-1.5 rounded-2xl disabled:opacity-50 focus-visible:outline-none"
          >
            <span className={cn(
              'grid h-[58px] w-[58px] place-items-center rounded-full transition-[background-color,transform] duration-200 group-active:scale-95 group-focus-visible:ring-[3px] group-focus-visible:ring-foreground motion-reduce:transform-none motion-reduce:transition-none',
              on ? 'bg-primary text-primary-foreground' : 'bg-card',
            )}
            >
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="text-center text-[13px] leading-tight text-muted-foreground">
              <b className="block text-[15px] font-bold tabular-nums text-foreground">{find[kind]}</b>{label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function FindPage({ id, onBack }: { id: string; onBack: () => void }) {
  const navigate = useNavigate();
  const { data: find, error, isPending, refetch } = useQuery({
    queryKey: ['find', id],
    queryFn: () => getFind(id),
    refetchInterval: 30_000,
  });
  const photo = useSpeciesPhotos(find ? [find.species] : [])[find?.species ?? ''];
  const avatar = useAvatars()[find?.species ?? ''];

  if (!find) {
    return (
      <div className="flex h-full flex-col p-3 pt-[calc(12px+env(safe-area-inset-top))]">
        <span className="ml-2.5"><BackButton onClick={onBack} /></span>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          {isPending ? <p role="status">Laadin&hellip;</p> : error ? (
            <>
              <p role="alert">{errorText(error)}</p>
              <Button className="min-h-11" onClick={() => { void refetch(); }}>Proovi uuesti</Button>
            </>
          ) : (
            <>
              <p>Seda leidu enam ei ole.</p>
              <Button className="min-h-11" onClick={() => navigate('/leiud', { replace: true })}>Vaata k&otilde;iki leide</Button>
            </>
          )}
        </div>
      </div>
    );
  }

  const info = (
    <section className={cn('min-w-0', find.open && 'min-[901px]:row-span-2 min-[901px]:overflow-y-auto')}>
      <div className="relative h-[min(372px,52vh)] min-h-[250px] overflow-hidden bg-background min-[901px]:h-[min(520px,60vh)]">
        {photo ? <img src={largePhoto(photo.url)} alt={find.species} className="h-full w-full object-cover object-[50%_35%]" />
          : avatar ? <img src={avatar} alt={find.species} className="h-full w-full object-cover object-[50%_35%]" />
            : <Bird className="mx-auto mt-20 h-20 w-20 text-white/40" aria-hidden="true" />}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(15,27,21,.25)_0%,rgba(15,27,21,0)_26%,rgba(15,27,21,0)_42%,rgba(15,27,21,.88)_84%,hsl(var(--background))_100%)]" />
        <span className="absolute left-3.5 top-[calc(14px+env(safe-area-inset-top))]"><BackButton overPhoto onClick={onBack} /></span>
        <span className="absolute right-3.5 top-[calc(19px+env(safe-area-inset-top))] rounded-full bg-primary px-3.5 py-2 text-sm font-extrabold leading-none text-primary-foreground">{levelLabel(find)}</span>
        <div className="absolute inset-x-[18px] bottom-1.5 min-[901px]:inset-x-8">
          <h1 className="max-w-[12ch] text-[38px] font-extrabold leading-[1.02] tracking-[-.025em] [overflow-wrap:anywhere] min-[901px]:max-w-none min-[901px]:text-[56px]">{find.species}</h1>
          <p className="mt-2 text-[17px] font-semibold min-[901px]:text-xl">{whereText(find)}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4 px-[18px] pb-4 pt-1 min-[901px]:px-8 min-[901px]:pb-8">
        <div>
          <p className="text-[15px] leading-normal">{factsText(find)}</p>
          <p className="text-[13px] leading-normal text-muted-foreground">{sourceText(find)}.{photo && ` Foto: ${photo.credit}`}</p>
        </div>
        {!find.protected && (
          <div className="flex max-w-[460px] gap-2.5">
            {find.lat !== null && find.lon !== null && (
              <a className={cn(ACTION, 'flex-[1.5] bg-foreground font-extrabold text-background')} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${find.lat},${find.lon}`}>
                <Navigation className="h-5 w-5" aria-hidden="true" />Juhata kohale
              </a>
            )}
            <button
              type="button"
              aria-label="N&auml;ita kaardil"
              className={cn(ACTION, 'flex-1 bg-card font-bold')}
              onClick={() => navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'rariliin', focusSpecies: find.species } } })}
            >
              <MapPin className="h-5 w-5" aria-hidden="true" />Kaart
            </button>
          </div>
        )}
        <Marks find={find} />
        {find.protected ? (
          <div className="mt-2 flex max-w-[560px] gap-3 rounded-2xl bg-card p-4">
            <ShieldCheck className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold">Kaitsealune liik</h2>
              <p className="mt-1 text-[15px] leading-normal">N&auml;itame ainult maakonda. Vestlust ja pilte siin ei ole, sest need v&otilde;iksid koha avaldada.</p>
            </div>
          </div>
        ) : !find.open && (
          <p className="mt-2 text-[15px] text-muted-foreground">Vestlus on suletud ja s&otilde;numid kustutatud.</p>
        )}
      </div>
    </section>
  );

  return (
    <div className={cn('h-full', levelClass(find))}>
      {find.open ? <FindChat find={find} info={info} /> : (
        <div className="h-full overflow-y-auto overscroll-contain"><div className="mx-auto max-w-[900px]">{info}</div></div>
      )}
    </div>
  );
}
